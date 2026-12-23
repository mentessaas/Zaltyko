/**
 * Group and class united (ADR-0002): a group is linked to its classes through
 * `class_template_groups`, and joining the group enrolls the gymnast in them,
 * so she shows up in the attendance list.
 *
 * - Joining and enrolling is one transaction. If one class has no free place
 *   nothing is written and the error names the class.
 * - Only an active membership enrolls. A class that has not started yet
 *   enrolls from its first day; one that has ended or ends that day is ignored; a class where she
 *   already has an open enrollment is left alone.
 * - A retry with the same key returns the first result. It never enrolls in
 *   classes linked to the group after that.
 * - Linking a class to a group enrolls nobody. For gymnasts already in the
 *   group there is a proposal, and only the pairs the director confirms are
 *   enrolled, from today on: past attendance lists never change.
 * - Who already pays keeps her fee in the new classes, and who pays nothing yet
 *   takes the group's (group-fee-service.ts, ADR-0033). In doubt the enrollment
 *   has no fee and the answer says why.
 * - Leaving the group, or unlinking a class, does not end enrollments.
 *
 * Organization row lock first (lockCommand), as every operational command, so
 * capacity, plan limits and links cannot change while this runs.
 */
import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { assignOwnerAthleteToFirstGroup } from "@/modules/athletes/application/owner-athlete-intake";
import { assignPricesInBulk } from "@/modules/enrollments/application/enrollment-price-service";
import { createEnrollmentInTransaction } from "@/modules/enrollments/application/enrollment-service";
import {
  isGroupClassEnrollmentEnabled,
  MAX_CLASSES_PER_GROUP,
  MAX_GROUP_CLASS_CONFIRMATION,
  MAX_GROUP_CLASS_PROPOSAL,
} from "@/modules/groups/domain/group-class-enrollment";
import { type JoinFee, joinFeeSchema } from "@/modules/groups/domain/join-fee";
import { type OperationalActor, operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

import { assignJoinFee, type ResolvedJoinFee, resolveJoinFees } from "./group-fee-service";
import { addGroupMembership, assertGroupAccess, createAthleteForGroup } from "./group-membership-service";

const MEMBERSHIP_EVENT = "group.membership_added";
const ENROLLED_EVENT = "group.classes_enrolled";
const LINKED_EVENT = "group.classes_linked";
const CONFIRMED_EVENT = "group.class_enrollments_confirmed";

const guid = z.guid().transform((value) => value.toLowerCase());
const commandKey = z.string().trim().min(8).max(180);
const civilDate = z.string().date();

const groupScopeSchema = z.object({
  organizationId: guid,
  groupId: guid,
  actor: operationalActorSchema,
});
const setClassesSchema = groupScopeSchema.extend({
  classTemplateIds: z.array(guid).max(MAX_CLASSES_PER_GROUP),
  idempotencyKey: commandKey,
});
const confirmSchema = groupScopeSchema.extend({
  enrollments: z
    .array(z.object({ athleteId: guid, classTemplateId: guid }).strict())
    .min(1)
    .max(MAX_GROUP_CLASS_CONFIRMATION),
  idempotencyKey: commandKey,
});

const enrolledSchema = z.object({
  enrollmentId: guid,
  athleteId: guid,
  classTemplateId: guid,
  startsOn: civilDate,
});
export type GroupClassEnrollment = z.infer<typeof enrolledSchema>;
/** One fee per gymnast enrolled. Receipts from before fees existed have none. */
const receiptSchema = z.object({ enrollments: z.array(enrolledSchema), fees: z.array(joinFeeSchema).default([]) });
type Receipt = z.infer<typeof receiptSchema>;

const groupClassSchema = z.object({
  classTemplateId: guid,
  name: z.string(),
  linked: z.boolean(),
  /** The smaller of the class and its room. */
  capacity: z.number().int().positive(),
  occupied: z.number().int().nonnegative(),
  effectiveFrom: civilDate,
  effectiveTo: civilDate.nullable(),
  schedule: z.array(
    z.object({ isoWeekday: z.number().int(), startsAtLocal: z.string(), endsAtLocal: z.string() })
  ),
});
export type GroupClass = z.infer<typeof groupClassSchema>;

const proposedSchema = z.object({
  athleteId: guid,
  athleteName: z.string(),
  classTemplateId: guid,
  startsOn: civilDate,
  /**
   * She or a sister already pays, and joining would leave this class without a
   * fee. Monthly invoicing asks every active enrollment of the family for one,
   * so the family's next invoice waits until the director sets it.
   */
  needsFee: z.boolean(),
});
export type ProposedGroupClassEnrollment = z.infer<typeof proposedSchema>;

export type GroupClassProposal = {
  groupId: string;
  classes: Array<Pick<GroupClass, "classTemplateId" | "name" | "capacity" | "occupied"> & { proposed: number; fits: boolean }>;
  enrollments: ProposedGroupClassEnrollment[];
  /** The fee each proposed gymnast would get. */
  fees: JoinFee[];
  truncated: boolean;
};

function assertEnabled(): void {
  if (!isGroupClassEnrollmentEnabled()) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "Unir grupos y clases todavía no está disponible", 503, {
      reason: "group_class_enrollment_unavailable",
    });
  }
}

/** Fixed-length key derived from the command's, so it never exceeds the column checks. */
export function derivedKey(prefix: string, ...parts: string[]): string {
  return `${prefix}:${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}`;
}

function parseRows<T>(schema: z.ZodType<T>, rows: unknown[]): T[] {
  const parsed = z.array(schema).safeParse(rows);
  if (!parsed.success) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "No se pudieron leer las clases del grupo", 503);
  }
  return parsed.data;
}

/** Active classes of the group's site, each saying whether it is linked to the group. */
export async function loadGroupClasses(
  tx: TransactionClient,
  input: { organizationId: string; groupId: string; locationId: string; linkedOnly: boolean }
): Promise<GroupClass[]> {
  const result = await tx.execute(sql`
    select class.id::text as "classTemplateId",
           class.name,
           link.id is not null as linked,
           least(class.capacity, coalesce(space.capacity, class.capacity))::int as capacity,
           (
             select count(*)::int from zaltyko.enrollments as enrollment
             where enrollment.organization_id = class.organization_id
               and enrollment.class_template_id = class.id
               and enrollment.status in ('pending', 'trial', 'active', 'paused')
           ) as occupied,
           class.effective_from::text as "effectiveFrom",
           class.effective_to::text as "effectiveTo",
           coalesce((
             select jsonb_agg(jsonb_build_object(
               'isoWeekday', slot.iso_weekday,
               'startsAtLocal', to_char(slot.starts_at_local, 'HH24:MI'),
               'endsAtLocal', to_char(slot.ends_at_local, 'HH24:MI')
             ) order by slot.iso_weekday, slot.starts_at_local)
             from zaltyko.class_template_weekdays as slot
             where slot.organization_id = class.organization_id
               and slot.class_template_id = class.id
           ), '[]'::jsonb) as schedule
    from zaltyko.class_templates as class
    left join zaltyko.class_template_groups as link
      on link.organization_id = class.organization_id
     and link.class_template_id = class.id
     and link.group_id = ${input.groupId}::uuid
    left join zaltyko.spaces as space
      on space.organization_id = class.organization_id
     and space.id = class.default_space_id
     and space.location_id = class.location_id
    where class.organization_id = ${input.organizationId}::uuid
      and class.location_id = ${input.locationId}::uuid
      and class.status = 'active'
      ${input.linkedOnly ? sql`and link.id is not null` : sql``}
    order by class.name, class.id
    limit 500
  `);
  return parseRows(groupClassSchema, result.rows);
}

/** Creates one enrollment with its fee, if any; a full class is reported by its name. */
async function enroll(
  tx: TransactionClient,
  input: {
    organizationId: string;
    locationId: string;
    athleteId: string;
    classTemplate: { classTemplateId: string; name: string };
    startsOn: string;
    fee: ResolvedJoinFee | undefined;
    commandKey: string;
    actor: OperationalActor;
  }
): Promise<GroupClassEnrollment> {
  const { classTemplateId, name } = input.classTemplate;
  try {
    const enrollment = await createEnrollmentInTransaction(tx, {
      organizationId: input.organizationId,
      locationId: input.locationId,
      athleteId: input.athleteId,
      classTemplateId,
      status: "active",
      startsOn: input.startsOn,
      source: "owner",
      idempotencyKey: derivedKey("group-class", input.commandKey, input.athleteId, classTemplateId),
      actor: input.actor,
    });
    const enrolled = { enrollmentId: enrollment.id, athleteId: input.athleteId, classTemplateId, startsOn: enrollment.startsOn };
    await assignJoinFee(tx, {
      organizationId: input.organizationId,
      locationId: input.locationId,
      enrollment: enrolled,
      resolved: input.fee,
      idempotencyKey: derivedKey("group-fee", input.commandKey, input.athleteId, classTemplateId),
      actor: input.actor,
    });
    return enrolled;
  } catch (error) {
    if (error instanceof OperationalError && error.code === "CAPACITY_FULL") {
      throw new OperationalError(
        "CAPACITY_FULL",
        `La clase «${name}» no tiene plazas libres. No se ha hecho ningún cambio.`,
        409,
        { resource: "class", classTemplateId }
      );
    }
    throw error;
  }
}

type Joined = { membershipId: string; athleteId: string; startsOn: string; status: string };

/**
 * One way of joining a group, and then its classes with their fee, in one
 * transaction. `join` runs first and again on a replay.
 */
export async function joinAndEnroll<T>(
  command: { organizationId: string; groupId: string; idempotencyKey: string; actor: OperationalActor },
  join: (tx: TransactionClient) => Promise<T>,
  describe: (result: T) => Joined,
  outerTx?: TransactionClient
): Promise<{ result: T; enrollments: GroupClassEnrollment[]; fee: JoinFee | null }> {
  assertEnabled();
  const { organizationId, groupId, idempotencyKey, actor } = command;
  const receiptKey = derivedKey("group-classes", idempotencyKey);

  const run = async (tx: TransactionClient) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    // The three join commands leave this event under the caller's key.
    const isReplay = Boolean(
      await findOutboxEvent(tx, { organizationId, eventName: MEMBERSHIP_EVENT, idempotencyKey })
    );
    const result = await join(tx);
    const joined = describe(result);

    if (isReplay) {
      const event = await findOutboxEvent(tx, { organizationId, eventName: ENROLLED_EVENT, idempotencyKey: receiptKey });
      const receipt: Receipt = event ? receiptSchema.parse(event.payload) : { enrollments: [], fees: [] };
      return { result, enrollments: receipt.enrollments, fee: receipt.fees[0] ?? null };
    }
    if (joined.status !== "active") return { result, enrollments: [], fee: null };

    const group = await assertGroupAccess(tx, { organizationId, groupId, actor });
    const classes = await loadGroupClasses(tx, { organizationId, groupId, locationId: group.locationId, linkedOnly: true });
    const open = await tx.execute(sql`
      select class_template_id::text as id from zaltyko.enrollments
      where organization_id = ${organizationId}::uuid
        and athlete_id = ${joined.athleteId}::uuid
        and status in ('pending', 'trial', 'active', 'paused')
      limit 500
    `);
    const enrolled = new Set(open.rows.map((row) => String(row.id)));
    const pending = classes
      .map((classTemplate) => ({
        classTemplate,
        startsOn: joined.startsOn > classTemplate.effectiveFrom ? joined.startsOn : classTemplate.effectiveFrom,
      }))
      .filter(
        ({ classTemplate, startsOn }) =>
          (classTemplate.effectiveTo === null || classTemplate.effectiveTo > startsOn) &&
          !enrolled.has(classTemplate.classTemplateId)
      );
    const resolved = (
      await resolveJoinFees(tx, {
        organizationId,
        groupId,
        locationId: group.locationId,
        classes,
        joins: pending.map(({ startsOn }) => ({ athleteId: joined.athleteId, startsOn })),
      })
    ).get(joined.athleteId);

    const enrollments: GroupClassEnrollment[] = [];
    for (const { classTemplate, startsOn } of pending) {
      enrollments.push(
        await enroll(tx, {
          organizationId,
          locationId: group.locationId,
          athleteId: joined.athleteId,
          classTemplate,
          startsOn,
          fee: resolved,
          commandKey: idempotencyKey,
          actor,
        })
      );
    }
    const fee = resolved?.fee ?? null;
    if (enrollments.length > 0) {
      await appendOutboxEvent(tx, {
        organizationId,
        locationId: group.locationId,
        eventName: ENROLLED_EVENT,
        aggregateType: "group_membership",
        aggregateId: joined.membershipId,
        idempotencyKey: receiptKey,
        payload: { groupId, membershipId: joined.membershipId, enrollments, fees: fee ? [fee] : [] },
      });
    }
    return { result, enrollments, fee };
  };
  return outerTx ? run(outerTx) : db.transaction(run);
}

/** `addGroupMembership`, plus the group's classes, in one transaction. */
export function addGroupMembershipWithClasses(command: Parameters<typeof addGroupMembership>[0]) {
  return joinAndEnroll(
    command,
    (tx) => addGroupMembership(command, tx),
    (membership) => ({ ...membership, membershipId: membership.id })
  );
}

/** `createAthleteForGroup`, plus the group's classes, in one transaction. */
export function createAthleteForGroupWithClasses(command: Parameters<typeof createAthleteForGroup>[0]) {
  return joinAndEnroll(
    command,
    (tx) => createAthleteForGroup(command, tx),
    (membership) => ({ ...membership, membershipId: membership.id })
  );
}

/** `assignOwnerAthleteToFirstGroup`, plus the group's classes, in one transaction. */
export function assignOwnerAthleteToFirstGroupWithClasses(
  command: Parameters<typeof assignOwnerAthleteToFirstGroup>[0]
) {
  return joinAndEnroll(
    command,
    (tx) => assignOwnerAthleteToFirstGroup(command, tx),
    (assigned) => ({ ...assigned, status: "active" })
  );
}

/** Classes of the group's site and which ones belong to the group. */
export async function getGroupClasses(command: z.input<typeof groupScopeSchema>): Promise<GroupClass[]> {
  assertEnabled();
  const input = groupScopeSchema.parse(command);
  return db.transaction(async (tx) => {
    const group = await assertGroupAccess(tx, { ...input, intent: "read" });
    return loadGroupClasses(tx, { ...input, locationId: group.locationId, linkedOnly: false });
  });
}

/**
 * Replaces the group's classes. Enrolls and unenrolls nobody. Links to classes
 * that are no longer active stay: they name the group in past sessions.
 */
export async function setGroupClasses(command: z.input<typeof setClassesSchema>): Promise<GroupClass[]> {
  assertEnabled();
  const input = setClassesSchema.parse(command);
  const { organizationId, groupId, actor, idempotencyKey } = input;
  const wanted = [...new Set(input.classTemplateIds)].sort();
  const selectionHash = derivedKey("selection", ...wanted);

  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: LINKED_EVENT, idempotencyKey });
    const group = await assertGroupAccess(tx, {
      organizationId,
      groupId,
      actor,
      ...(prior ? { requireActive: false, intent: "read" as const } : {}),
    });
    const scope = { organizationId, groupId, locationId: group.locationId };
    if (prior) {
      assertIdempotencyPayload(prior.payload, { groupId, selectionHash });
      return loadGroupClasses(tx, { ...scope, linkedOnly: false });
    }

    const available = await loadGroupClasses(tx, { ...scope, linkedOnly: false });
    const availableIds = new Set(available.map((item) => item.classTemplateId));
    if (wanted.some((id) => !availableIds.has(id))) {
      throw new OperationalError("INVALID_RELATION", "Elige clases activas de la misma sede que el grupo", 422);
    }
    const before = available.filter((item) => item.linked).map((item) => item.classTemplateId).sort();
    const removed = before.filter((id) => !wanted.includes(id));
    const added = wanted.filter((id) => !before.includes(id));
    if (removed.length > 0) {
      await tx.execute(sql`
        delete from zaltyko.class_template_groups
        where organization_id = ${organizationId}::uuid
          and group_id = ${groupId}::uuid
          and class_template_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(removed)}::jsonb))
      `);
    }
    if (added.length > 0) {
      await tx.execute(sql`
        insert into zaltyko.class_template_groups (organization_id, group_id, class_template_id)
        select ${organizationId}::uuid, ${groupId}::uuid, value::uuid
        from jsonb_array_elements_text(${JSON.stringify(added)}::jsonb)
      `);
    }
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: group.locationId,
      eventName: LINKED_EVENT,
      aggregateType: "group",
      aggregateId: groupId,
      idempotencyKey,
      payload: { groupId, selectionHash, classTemplateIds: wanted },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId: group.locationId,
      actorUserId: actor.userId,
      action: LINKED_EVENT,
      targetType: "group",
      targetId: groupId,
      idempotencyKey,
      before: { classTemplateIds: before },
      after: { classTemplateIds: wanted },
    });
    return loadGroupClasses(tx, { ...scope, linkedOnly: false });
  });
}

/** Active members of the group with no open enrollment in one of its classes. */
async function loadProposal(
  tx: TransactionClient,
  input: { organizationId: string; groupId: string; locationId: string; athleteIds?: string[]; limit: number }
): Promise<ProposedGroupClassEnrollment[]> {
  const result = await tx.execute(sql`
    select athlete.id::text as "athleteId",
           concat_ws(' ', coalesce(nullif(btrim(person.preferred_name), ''), person.given_name), person.family_name) as "athleteName",
           class.id::text as "classTemplateId",
           start.starts_on::text as "startsOn",
           exists (
             select 1 from zaltyko.enrollments as priced
             where priced.organization_id = athlete.organization_id
               and priced.status in ('pending', 'trial', 'active', 'paused')
               and (
                 priced.price_plan_id is not null
                 -- The pointer stays empty when the fee was dated for later.
                 or exists (
                   select 1 from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = priced.organization_id
                     and fee.enrollment_id = priced.id
                     and (fee.ends_on is null or fee.ends_on >= current_date)
                 )
               )
               and (
                 priced.athlete_id = athlete.id
                 or exists (
                   select 1 from zaltyko.family_members as mine
                   join zaltyko.family_members as sister
                     on sister.organization_id = mine.organization_id and sister.family_id = mine.family_id
                    and (sister.ends_on is null or sister.ends_on >= current_date)
                   where mine.organization_id = athlete.organization_id and mine.athlete_id = athlete.id
                     and (mine.ends_on is null or mine.ends_on >= current_date)
                     and sister.athlete_id = priced.athlete_id
                 )
               )
           ) as "needsFee"
    from zaltyko.group_memberships as membership
    join zaltyko.athletes as athlete
      on athlete.organization_id = membership.organization_id
     and athlete.id = membership.athlete_id
     and athlete.is_active
    join zaltyko.people as person
      on person.organization_id = athlete.organization_id
     and person.id = athlete.person_id
    join zaltyko.class_template_groups as link
      on link.organization_id = membership.organization_id
     and link.group_id = membership.group_id
    join zaltyko.class_templates as class
      on class.organization_id = link.organization_id
     and class.id = link.class_template_id
     and class.location_id = ${input.locationId}::uuid
     and class.status = 'active'
    join zaltyko.locations as location
      on location.organization_id = class.organization_id
     and location.id = class.location_id
     and location.is_active
    cross join lateral (
      select greatest(
        (current_timestamp at time zone location.timezone)::date,
        membership.starts_on,
        class.effective_from
      ) as starts_on
    ) as start
    where membership.organization_id = ${input.organizationId}::uuid
      and membership.group_id = ${input.groupId}::uuid
      and membership.status = 'active'
      and (class.effective_to is null or class.effective_to > start.starts_on)
      ${
        input.athleteIds
          ? sql`and athlete.id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(input.athleteIds)}::jsonb))`
          : sql``
      }
      and not exists (
        select 1 from zaltyko.enrollments as enrollment
        where enrollment.organization_id = athlete.organization_id
          and enrollment.athlete_id = athlete.id
          and enrollment.class_template_id = class.id
          and enrollment.status in ('pending', 'trial', 'active', 'paused')
      )
    order by class.name, class.id, person.family_name, person.given_name, athlete.id
    limit ${input.limit}
  `);
  return parseRows(proposedSchema, result.rows);
}

/** What the director reviews before enrolling gymnasts already in the group. Writes nothing. */
export async function previewGroupClassEnrollments(
  command: z.input<typeof groupScopeSchema>
): Promise<GroupClassProposal> {
  assertEnabled();
  const input = groupScopeSchema.parse(command);
  return db.transaction(async (tx) => {
    const group = await assertGroupAccess(tx, { ...input, intent: "read" });
    const scope = { ...input, locationId: group.locationId };
    const classes = await loadGroupClasses(tx, { ...scope, linkedOnly: true });
    const rows = await loadProposal(tx, { ...scope, limit: MAX_GROUP_CLASS_PROPOSAL + 1 });
    const proposed = rows.slice(0, MAX_GROUP_CLASS_PROPOSAL);
    const fees = await resolveJoinFees(tx, { ...scope, classes, joins: proposed });
    const enrollments = proposed.map((item) => ({
      ...item,
      needsFee: item.needsFee && fees.get(item.athleteId)?.fee.source === null,
    }));
    return {
      groupId: input.groupId,
      classes: classes.map(({ classTemplateId, name, capacity, occupied }) => {
        const wanted = enrollments.filter((item) => item.classTemplateId === classTemplateId).length;
        return { classTemplateId, name, capacity, occupied, proposed: wanted, fits: occupied + wanted <= capacity };
      }),
      enrollments,
      fees: [...fees.values()].map(({ fee }) => fee),
      truncated: rows.length > MAX_GROUP_CLASS_PROPOSAL,
    };
  });
}

/**
 * Enrolls exactly the pairs the director confirmed, all or none. A pair that
 * is no longer proposed (she left the group, the class was unlinked, she is
 * already enrolled) stops the whole confirmation.
 */
export async function confirmGroupClassEnrollments(
  command: z.input<typeof confirmSchema>
): Promise<Receipt & { replayed: boolean }> {
  assertEnabled();
  const input = confirmSchema.parse(command);
  const { organizationId, groupId, actor, idempotencyKey } = input;
  const pairKey = (pair: { athleteId: string; classTemplateId: string }) => `${pair.classTemplateId}:${pair.athleteId}`;
  const wanted = [...new Set(input.enrollments.map(pairKey))].sort();
  const selectionHash = derivedKey("selection", ...wanted);

  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: CONFIRMED_EVENT, idempotencyKey });
    const group = await assertGroupAccess(tx, {
      organizationId,
      groupId,
      actor,
      ...(prior ? { requireActive: false, intent: "read" as const } : {}),
    });
    if (prior) {
      assertIdempotencyPayload(prior.payload, { groupId, selectionHash });
      return { ...receiptSchema.parse(prior.payload), replayed: true };
    }

    const scope = { organizationId, groupId, locationId: group.locationId };
    const classes = new Map(
      (await loadGroupClasses(tx, { ...scope, linkedOnly: true })).map((item) => [item.classTemplateId, item])
    );
    const athleteIds = [...new Set(input.enrollments.map((item) => item.athleteId))];
    const proposal = new Map(
      (await loadProposal(tx, { ...scope, athleteIds, limit: athleteIds.length * MAX_CLASSES_PER_GROUP })).map(
        (item) => [pairKey(item), item]
      )
    );

    const confirmed = wanted.map((key) => {
      const pair = proposal.get(key);
      const classTemplate = pair && classes.get(pair.classTemplateId);
      if (!pair || !classTemplate) {
        throw new OperationalError(
          "VERSION_CONFLICT",
          "La propuesta ha cambiado. Vuelve a revisarla antes de confirmar.",
          409
        );
      }
      return { pair, classTemplate };
    });
    const resolved = await resolveJoinFees(tx, {
      ...scope,
      classes: [...classes.values()],
      joins: confirmed.map(({ pair }) => pair),
    });

    const enrollments: GroupClassEnrollment[] = [];
    for (const { pair, classTemplate } of confirmed) {
      enrollments.push(
        await enroll(tx, {
          organizationId,
          locationId: group.locationId,
          athleteId: pair.athleteId,
          classTemplate,
          startsOn: pair.startsOn,
          fee: resolved.get(pair.athleteId),
          commandKey: idempotencyKey,
          actor,
        })
      );
    }
    const fees = [...resolved.values()].map(({ fee }) => fee);
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: group.locationId,
      eventName: CONFIRMED_EVENT,
      aggregateType: "group",
      aggregateId: groupId,
      idempotencyKey,
      payload: { groupId, selectionHash, enrollments, fees },
    });
    return { enrollments, fees, replayed: false };
  });
}

export type LinkedClass = Pick<
  GroupClass,
  "classTemplateId" | "name" | "capacity" | "occupied" | "effectiveFrom" | "effectiveTo"
>;

/**
 * Classes each active group enrolls into, for the import, which decides many
 * rows at once. Empty while the feature is off.
 */
export async function loadClassesOfGroups(
  tx: TransactionClient,
  organizationId: string
): Promise<Map<string, LinkedClass[]>> {
  if (!isGroupClassEnrollmentEnabled()) return new Map();
  const result = await tx.execute(sql`
    select academy_group.id::text as "groupId",
           class.id::text as "classTemplateId",
           class.name,
           least(class.capacity, coalesce(space.capacity, class.capacity))::int as capacity,
           (
             select count(*)::int from zaltyko.enrollments as enrollment
             where enrollment.organization_id = class.organization_id
               and enrollment.class_template_id = class.id
               and enrollment.status in ('pending', 'trial', 'active', 'paused')
           ) as occupied,
           class.effective_from::text as "effectiveFrom",
           class.effective_to::text as "effectiveTo"
    from zaltyko.class_template_groups as link
    join zaltyko.groups as academy_group
      on academy_group.organization_id = link.organization_id
     and academy_group.id = link.group_id
     and academy_group.status = 'active'
    join zaltyko.class_templates as class
      on class.organization_id = link.organization_id
     and class.id = link.class_template_id
     and class.location_id = academy_group.location_id
     and class.status = 'active'
    left join zaltyko.spaces as space
      on space.organization_id = class.organization_id
     and space.id = class.default_space_id
     and space.location_id = class.location_id
    where link.organization_id = ${organizationId}::uuid
    order by class.name, class.id
  `);
  const byGroup = new Map<string, LinkedClass[]>();
  const schema = groupClassSchema.omit({ linked: true, schedule: true }).extend({ groupId: guid });
  for (const { groupId, ...linked } of parseRows(schema, result.rows)) {
    byGroup.set(groupId, [...(byGroup.get(groupId) ?? []), linked]);
  }
  return byGroup;
}

/** Group of an imported gymnast, with every class it enrolls into. */
type ImportedGroup = { groupId: string; locationId: string; classes?: readonly LinkedClass[] };

/**
 * Enrollments of an import, in bulk: up to 1,000 gymnasts would be thousands
 * of round trips one by one. It leaves exactly the rows
 * `createEnrollmentInTransaction` leaves for each one (compared in
 * tests/athlete-import-classes-pg.test.ts), and gives the group's fee as
 * joining by hand does. Answers the fee of each gymnast enrolled.
 *
 * The caller holds the organization lock since before counting places, has
 * authorized the member and created these gymnasts and their membership in
 * this same transaction, so none of them can be enrolled already.
 */
export async function insertImportedGroupClassEnrollments(
  tx: TransactionClient,
  input: {
    organizationId: string;
    actor: OperationalActor;
    commandKey: string;
    enrollments: Array<{ id: string; athleteId: string; group: ImportedGroup; classTemplateId: string; startsOn: string }>;
  }
): Promise<JoinFee[]> {
  if (input.enrollments.length === 0) return [];
  assertEnabled();
  // Before enrolling: the classes created here are not classes she already had.
  const fees: JoinFee[] = [];
  for (const group of new Set(input.enrollments.map((item) => item.group))) {
    const resolved = await resolveJoinFees(tx, {
      organizationId: input.organizationId,
      groupId: group.groupId,
      locationId: group.locationId,
      classes: group.classes ?? [],
      joins: input.enrollments.filter((item) => item.group === group),
    });
    for (const { fee } of resolved.values()) fees.push(fee);
  }
  const rows = JSON.stringify(
    input.enrollments.map((item) => ({
      id: item.id,
      athlete_id: item.athleteId,
      location_id: item.group.locationId,
      class_template_id: item.classTemplateId,
      starts_on: item.startsOn,
      key: derivedKey("group-class", input.commandKey, item.athleteId, item.classTemplateId),
    }))
  );
  const source = sql`jsonb_to_recordset(${rows}::jsonb) as item(
    id uuid, athlete_id uuid, location_id uuid, class_template_id uuid, starts_on date, key text
  )`;
  const org = sql`${input.organizationId}::uuid`;
  await tx.execute(sql`
    insert into zaltyko.enrollments
      (id, organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
    select item.id, ${org}, item.location_id, item.athlete_id, item.class_template_id, 'active', item.starts_on, 'import'
    from ${source}
  `);
  await tx.execute(sql`
    insert into zaltyko.enrollment_status_history
      (organization_id, enrollment_id, from_status, to_status, changed_by_member_id, idempotency_key, effective_on)
    select ${org}, item.id, null, 'active', ${input.actor.memberId}::uuid, item.key, item.starts_on
    from ${source}
  `);
  await tx.execute(sql`
    insert into zaltyko.outbox_events
      (organization_id, location_id, event_name, event_version, aggregate_type, aggregate_id, idempotency_key, payload, occurred_at)
    select ${org}, item.location_id, 'enrollment.activated', 1, 'enrollment', item.id, item.key,
           jsonb_build_object(
             'enrollmentId', item.id, 'athleteId', item.athlete_id, 'classTemplateId', item.class_template_id,
             'status', 'active', 'startsOn', item.starts_on, 'source', 'import', 'pricePlanId', null
           ), now()
    from ${source}
  `);
  await tx.execute(sql`
    insert into zaltyko.audit_log
      (organization_id, location_id, actor_user_id, action, target_type, target_id, idempotency_key, after, metadata)
    select ${org}, item.location_id, ${input.actor.userId}::uuid, 'enrollment.activated', 'enrollment', item.id, item.key,
           jsonb_build_object(
             'status', 'active', 'classTemplateId', item.class_template_id, 'startsOn', item.starts_on,
             'pricePlanId', null, 'version', 1
           ), '{}'::jsonb
    from ${source}
  `);
  const feeOf = new Map(fees.map((fee) => [fee.athleteId, fee]));
  await assignPricesInBulk(tx, {
    organizationId: input.organizationId,
    actor: input.actor,
    prices: input.enrollments.flatMap((item) => {
      const fee = feeOf.get(item.athleteId);
      // Who the import creates pays nothing yet: her group's fee is the only one she can have.
      if (fee?.source !== "group") return [];
      return [
        {
          enrollmentId: item.id,
          locationId: item.group.locationId,
          startsOn: item.startsOn,
          pricePlanId: fee.pricePlanId,
          amountCents: fee.amountCents,
          currency: fee.currency,
          idempotencyKey: derivedKey("group-fee", input.commandKey, item.athleteId, item.classTemplateId),
        },
      ];
    }),
  });
  return fees;
}
