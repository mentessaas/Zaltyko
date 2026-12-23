/**
 * Moves a gymnast from one group to another in one step: she leaves the old
 * group and its classes today and joins the new one with its classes and its
 * fee, all or nothing.
 *
 * - Her fee is the one ADR-0033 gives to who leaves A and then joins B: with
 *   no other class that has a fee, the new group's. If she stays in a class
 *   with a fee (both groups share it, or it is of neither), that fee is hers
 *   and the new classes take it.
 * - The month of the move is invoiced as ADR-0034 says: with her usual fee.
 * - She stays in a class of the old group when the new one has it too, or
 *   when another group she is in has it.
 * - Only who is active in the old group moves: moving a paused or pending one
 *   would activate her. Both groups have to be of the same site.
 * - The preview moves her, reads her family's invoices and undoes it, so it
 *   says what will happen to them. Money is for owner and admin only.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { foreseeInvoices, monthsAround } from "@/modules/billing/application/monthly-invoice-service";
import { transitionEnrollmentInTransaction } from "@/modules/enrollments/application/enrollment-service";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

import type { GroupMovePreview, GroupMoveResult } from "../domain/group-move";
import { groupMoveSchema } from "../domain/group-move";
import type { JoinFee } from "../domain/join-fee";
import { derivedKey, joinAndEnroll, loadGroupClasses } from "./group-class-enrollment-service";
import { firstInvoicedMonth, resolveJoinFees } from "./group-fee-service";
import { addGroupMembership, assertGroupAccess, transitionGroupMembership } from "./group-membership-service";

const EVENT = "group.member_moved";

const guid = z.guid().transform((value) => value.toLowerCase());
const previewSchema = groupMoveSchema.extend({
  organizationId: guid,
  athleteId: guid,
  fromGroupId: guid,
  groupId: guid,
  actor: operationalActorSchema,
});
const commandSchema = previewSchema.extend({ idempotencyKey: z.string().trim().min(8).max(150) });
type Scope = z.infer<typeof previewSchema>;

function assertEnabled(): void {
  if (!isGroupClassEnrollmentEnabled()) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "Cambiar de grupo en un paso todavía no está disponible.", 503);
  }
}

type OldClassRow = {
  enrollmentId: string;
  classTemplateId: string;
  name: string;
  status: "pending" | "trial" | "active" | "paused";
  startsOn: string;
  version: number;
  stays: boolean;
  /** What she pays for it today, if anything. */
  amountCents: number | null;
};

type Planned = {
  /** With the fee always: `withoutMoney` takes it out of the answer. */
  preview: GroupMovePreview & { fee: JoinFee | null; feeFrom: string | null };
  locationId: string;
  membershipId: string;
  leaving: OldClassRow[];
};

/** Checks both groups and reads what the move would do. Writes nothing. */
async function planMove(tx: TransactionClient, input: Scope, intent: "read" | "write"): Promise<Planned> {
  const { organizationId, athleteId, fromGroupId, groupId, actor } = input;
  if (fromGroupId === groupId) {
    throw new OperationalError("INVALID_RELATION", "Elige un grupo distinto del que ya tiene.", 422);
  }
  const from = await assertGroupAccess(tx, { organizationId, groupId: fromGroupId, actor, requireActive: false, intent });
  const to = await assertGroupAccess(tx, { organizationId, groupId, actor, intent });
  if (from.locationId !== to.locationId) {
    throw new OperationalError("INVALID_RELATION", "Los dos grupos tienen que ser de la misma sede.", 409, {
      reason: "different_site",
    });
  }
  const org = sql`${organizationId}::uuid`;
  const athlete = sql`${athleteId}::uuid`;

  const found = (
    await tx.execute(sql`
      select btrim(concat_ws(' ', person.given_name, person.family_name)) as "athleteName",
             (select (current_timestamp at time zone timezone)::date::text from zaltyko.locations
              where organization_id = ${org} and id = ${to.locationId}::uuid) as "movesOn",
             current.id::text as "membershipId", current.starts_on::text as "inSince",
             exists (
               select 1 from zaltyko.group_memberships as membership
               where membership.organization_id = ${org} and membership.group_id = ${groupId}::uuid
                 and membership.athlete_id = ${athlete} and membership.status in ('pending', 'active', 'paused')
             ) as "alreadyThere",
             (select count(*)::int from zaltyko.group_memberships as membership
              where membership.organization_id = ${org} and membership.group_id = ${groupId}::uuid
                and membership.status in ('pending', 'active', 'paused')) as occupied
      from zaltyko.athletes as athlete
      join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
      join zaltyko.group_memberships as current
        on current.organization_id = athlete.organization_id and current.athlete_id = athlete.id
       and current.group_id = ${fromGroupId}::uuid and current.status = 'active'
      where athlete.organization_id = ${org} and athlete.id = ${athlete} and athlete.is_active
    `)
  ).rows[0] as
    | { athleteName: string; movesOn: string; membershipId: string; inSince: string; alreadyThere: boolean; occupied: number }
    | undefined;
  if (!found) {
    throw new OperationalError("NOT_FOUND", "Esta gimnasta no está activa en el grupo del que quieres sacarla.", 404);
  }
  if (found.alreadyThere) {
    throw new OperationalError("DUPLICATE_OPEN_GROUP_MEMBERSHIP", "La gimnasta ya pertenece a este grupo", 409);
  }

  if (found.inSince > found.movesOn) {
    throw new OperationalError("INVALID_DATE_RANGE", "Todavía no ha empezado en el grupo que deja. Podrás cambiarla desde ese día.", 409, {
      reason: "not_started",
    });
  }

  const old = await tx.execute(sql`
    select enrollment.id::text as "enrollmentId", class.id::text as "classTemplateId", class.name,
           enrollment.status::text as status, enrollment.starts_on::text as "startsOn", enrollment.version,
           (
             select fee.unit_amount_cents::float8 from zaltyko.enrollment_price_assignments as fee
             where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id
               and fee.starts_on <= ${found.movesOn}::date and (fee.ends_on is null or fee.ends_on >= ${found.movesOn}::date)
             limit 1
           ) as "amountCents",
           exists (
             select 1 from zaltyko.class_template_groups as other
             where other.organization_id = ${org} and other.class_template_id = class.id
               and (
                 other.group_id = ${groupId}::uuid
                 or (other.group_id <> ${fromGroupId}::uuid and exists (
                   select 1 from zaltyko.group_memberships as membership
                   where membership.organization_id = ${org} and membership.group_id = other.group_id
                     and membership.athlete_id = ${athlete} and membership.status in ('pending', 'active', 'paused')
                 ))
               )
           ) as stays
    from zaltyko.class_template_groups as link
    join zaltyko.class_templates as class
      on class.organization_id = link.organization_id and class.id = link.class_template_id
    join zaltyko.enrollments as enrollment
      on enrollment.organization_id = link.organization_id and enrollment.class_template_id = class.id
     and enrollment.athlete_id = ${athlete} and enrollment.status in ('pending', 'trial', 'active', 'paused')
    where link.organization_id = ${org} and link.group_id = ${fromGroupId}::uuid
    order by class.name, class.id
  `);
  const oldClasses = old.rows as unknown as OldClassRow[];
  const leaving = oldClasses.filter((item) => !item.stays);

  const here = await tx.execute(sql`
    select class_template_id::text as id from zaltyko.enrollments
    where organization_id = ${org} and athlete_id = ${athlete} and location_id = ${to.locationId}::uuid
      and status in ('pending', 'trial', 'active', 'paused')
      and id not in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(leaving.map((item) => item.enrollmentId))}::jsonb))
  `);
  const stillIn = new Set(here.rows.map((row) => String(row.id)));
  const classes = await loadGroupClasses(tx, { organizationId, groupId, locationId: to.locationId, linkedOnly: true });
  const joins = classes
    .map((item) => ({
      classTemplateId: item.classTemplateId,
      name: item.name,
      startsOn: found.movesOn > item.effectiveFrom ? found.movesOn : item.effectiveFrom,
      full: item.occupied >= item.capacity,
      effectiveTo: item.effectiveTo,
    }))
    .filter((item) => !stillIn.has(item.classTemplateId) && (item.effectiveTo === null || item.effectiveTo > item.startsOn))
    .map(({ effectiveTo: _effectiveTo, ...item }) => item);
  const fee =
    (
      await resolveJoinFees(tx, {
        organizationId,
        groupId,
        locationId: to.locationId,
        classes,
        joins: joins.map(({ startsOn }) => ({ athleteId, startsOn })),
        leaving: leaving.map((item) => item.enrollmentId),
      })
    ).get(athleteId)?.fee ?? null;
  const amounts = new Set(leaving.map((item) => item.amountCents));
  const groupFull = to.capacity !== null && found.occupied >= to.capacity;
  const named = ({ classTemplateId, name }: { classTemplateId: string; name: string }) => ({ classTemplateId, name });
  return {
    preview: {
      athleteId,
      athleteName: found.athleteName,
      fromGroupId,
      toGroupId: groupId,
      movesOn: found.movesOn,
      leaves: leaving.map(named),
      keeps: oldClasses.filter((item) => item.stays).map(named),
      joins,
      leftWithoutClass: joins.length === 0 && stillIn.size === 0,
      currentAmountCents: amounts.size === 1 ? [...amounts][0]! : null,
      fee,
      feeFrom: feeFrom(fee, joins),
      canMove: !groupFull && !joins.some((item) => item.full),
      groupFull,
    },
    locationId: to.locationId,
    membershipId: found.membershipId,
    leaving,
  };
}

function feeFrom(fee: JoinFee | null, joins: ReadonlyArray<{ startsOn: string }>): string | null {
  if (fee?.source !== "group") return null;
  const first = joins.map((item) => item.startsOn).sort()[0]!;
  return firstInvoicedMonth(first).startsOn.slice(0, 7);
}

export async function previewGroupMove(command: z.input<typeof previewSchema>): Promise<GroupMovePreview> {
  assertEnabled();
  const input = previewSchema.parse(command);
  return db.transaction(async (tx) => {
    // The academy first, as every command: the invoices are read with her moved and then undone.
    const attempt = { ...input, idempotencyKey: randomUUID() };
    await lockCommand(tx, input.organizationId, attempt.idempotencyKey);
    const planned = await planMove(tx, input, "read");
    const { preview, locationId } = planned;
    if (!(await seesMoney(tx, input, locationId))) return withoutMoney(preview);
    if (!preview.canMove) return preview;
    const invoices = await foreseeInvoices(
      tx,
      {
        organizationId: input.organizationId,
        locationId,
        actor: input.actor,
        months: monthsAround(preview.movesOn),
        athleteIds: [input.athleteId],
      },
      (savepoint) => runMove(attempt, savepoint)
    );
    return { ...preview, invoices: invoices.get(input.athleteId) };
  });
}

async function seesMoney(tx: TransactionClient, input: Scope, locationId: string): Promise<boolean> {
  const { role } = await assertOperationalAccess(tx, {
    organizationId: input.organizationId,
    locationId,
    actor: input.actor,
    allowedRoles: ["owner", "admin", "manager"],
  });
  return role === "owner" || role === "admin";
}

function withoutMoney<T extends { fee?: unknown; feeFrom?: unknown; currentAmountCents?: unknown }>(
  answer: T
): Omit<T, "fee" | "feeFrom" | "currentAmountCents"> {
  const { fee: _fee, feeFrom: _feeFrom, currentAmountCents: _current, ...rest } = answer;
  return rest;
}

/** Takes her out of the old group and of the classes only it gave her. */
async function leaveGroup(tx: TransactionClient, input: z.infer<typeof commandSchema>, planned: Planned): Promise<void> {
  const { organizationId, idempotencyKey, actor } = input;
  const { movesOn } = planned.preview;
  await transitionGroupMembership(
    {
      organizationId,
      membershipId: planned.membershipId,
      groupId: input.fromGroupId,
      expectedStatus: "active",
      toStatus: "ended",
      effectiveOn: movesOn,
      idempotencyKey: derivedKey("group-move", idempotencyKey, planned.membershipId),
      actor,
    },
    tx
  );
  for (const item of planned.leaving) {
    const notStarted = item.startsOn > movesOn;
    await transitionEnrollmentInTransaction(
      tx,
      {
        organizationId,
        enrollmentId: item.enrollmentId,
        expectedVersion: item.version,
        toStatus: item.status === "pending" || notStarted ? "cancelled" : "completed",
        effectiveOn: notStarted ? item.startsOn : movesOn,
        reasonCode: "group_move",
        idempotencyKey: derivedKey("group-move", idempotencyKey, item.enrollmentId),
        actor,
      },
      { beforeItStarts: true }
    );
  }
}

type Receipt = Pick<GroupMovePreview, "athleteId" | "fromGroupId" | "toGroupId" | "movesOn" | "leftWithoutClass"> & {
  leaves: string[];
  keeps: string[];
};

export async function moveToGroup(command: z.input<typeof commandSchema>): Promise<GroupMoveResult> {
  assertEnabled();
  return db.transaction((tx) => runMove(commandSchema.parse(command), tx));
}

async function runMove(input: z.infer<typeof commandSchema>, outerTx: TransactionClient): Promise<GroupMoveResult> {
  const { organizationId, athleteId, fromGroupId, groupId, idempotencyKey, actor } = input;
  let replayed = false;

  const { result, enrollments, fee } = await joinAndEnroll(
    { organizationId, groupId, idempotencyKey, actor },
    // joinAndEnroll already holds the academy lock.
    async (tx) => {
      const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
      const join = (startsOn: string) =>
        addGroupMembership({ organizationId, groupId, athleteId, startsOn, status: "active", idempotencyKey, actor }, tx);
      if (prior) {
        assertIdempotencyPayload(prior.payload, { athleteId, fromGroupId, toGroupId: groupId });
        const receipt = prior.payload as unknown as Receipt;
        replayed = true;
        await assertGroupAccess(tx, { organizationId, groupId: fromGroupId, actor, requireActive: false, intent: "read" });
        return { membership: await join(receipt.movesOn), receipt, names: await readNames(tx, input) };
      }
      if (await findOutboxEvent(tx, { organizationId, eventName: "group.membership_added", idempotencyKey })) {
        throw new OperationalError(
          "IDEMPOTENCY_CONFLICT",
          "Este envío ya se hizo con otros datos. Mira la lista antes de volver a intentarlo.",
          409
        );
      }
      const planned = await planMove(tx, input, "write");
      const { preview } = planned;
      // She joins first: with no group and no class she would belong to no site.
      const membership = await join(preview.movesOn);
      await leaveGroup(tx, input, planned);
      const ids = (items: ReadonlyArray<{ classTemplateId: string }>) => items.map((item) => item.classTemplateId);
      const receipt: Receipt = {
        athleteId,
        fromGroupId,
        toGroupId: groupId,
        movesOn: preview.movesOn,
        leaves: ids(preview.leaves),
        keeps: ids(preview.keeps),
        leftWithoutClass: preview.leftWithoutClass,
      };
      const record = { ...receipt, membershipId: membership.id, fromMembershipId: planned.membershipId };
      const { locationId } = await assertGroupAccess(tx, { organizationId, groupId, actor, intent: "read" });
      await appendOutboxEvent(tx, {
        organizationId,
        locationId,
        eventName: EVENT,
        aggregateType: "group_membership",
        aggregateId: membership.id,
        idempotencyKey,
        payload: record,
      });
      await appendAuditEntry(tx, {
        organizationId,
        locationId,
        actorUserId: actor.userId,
        action: EVENT,
        targetType: "group_membership",
        targetId: membership.id,
        // Audit keys are unique per academy whatever the action.
        idempotencyKey: `${idempotencyKey}:group-move`,
        before: { groupId: fromGroupId },
        after: record,
      });
      return { membership, receipt, names: await readNames(tx, input) };
    },
    ({ membership }) => ({
      membershipId: membership.id,
      athleteId: membership.athleteId,
      startsOn: membership.startsOn,
      status: replayed ? "active" : membership.status,
    }),
    outerTx
  );

  const { membership, receipt, names } = result;
  const named = (classTemplateId: string) => ({ classTemplateId, name: names.classes.get(classTemplateId) ?? "" });
  const joins = enrollments.map(({ classTemplateId, startsOn }) => ({ ...named(classTemplateId), startsOn, full: false }));
  const { locationId } = await assertGroupAccess(outerTx, { organizationId, groupId, actor, requireActive: false, intent: "read" });
  const answer = {
    athleteId,
    athleteName: names.athlete,
    fromGroupId,
    toGroupId: groupId,
    movesOn: receipt.movesOn,
    leaves: receipt.leaves.map(named),
    keeps: receipt.keeps.map(named),
    joins,
    leftWithoutClass: receipt.leftWithoutClass,
    fee,
    feeFrom: feeFrom(fee, joins),
    membershipId: membership.id,
    replayed,
  };
  return (await seesMoney(outerTx, input, locationId)) ? answer : withoutMoney(answer);
}

/** Names stay in the operational tables: receipts keep ids. */
async function readNames(tx: TransactionClient, { organizationId, athleteId, groupId }: Scope) {
  const athlete = await tx.execute(sql`
    select btrim(concat_ws(' ', person.given_name, person.family_name)) as name
    from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${organizationId}::uuid and athlete.id = ${athleteId}::uuid
  `);
  const classes = await tx.execute(sql`
    select class.id::text as id, class.name
    from zaltyko.class_templates as class
    where class.organization_id = ${organizationId}::uuid
      and (
        class.id in (
          select class_template_id from zaltyko.enrollments
          where organization_id = ${organizationId}::uuid and athlete_id = ${athleteId}::uuid
        )
        or class.id in (
          select class_template_id from zaltyko.class_template_groups
          where organization_id = ${organizationId}::uuid and group_id = ${groupId}::uuid
        )
      )
  `);
  return {
    athlete: String(athlete.rows[0]?.name ?? ""),
    classes: new Map(classes.rows.map((row) => [String(row.id), String(row.name)])),
  };
}
