/**
 * The monthly fee of a group, typed as an amount. One step for what takes
 * several by hand: a plan with the group's name over its classes, chosen as the
 * group's (group-fee-service.ts), and given to who is in the group today.
 *
 * - Who pays nothing gets it from day 1 of this month, or from her first day
 *   in the class if it is later.
 * - Who has the group's fee with no invoice out yet: it was typed wrong and the
 *   new one takes its place, from this month on (Elvis, 2026-12-23). Also for
 *   who left the group or its classes this month: she is invoiced by them. Once an
 *   invoice has used it, she keeps it this month and pays the new one from day
 *   1 of the next; if hers is already set to start later, from the month after.
 * - Who pays anything else, or it cannot be told what, keeps hers. If it is
 *   one clear fee, her classes of this group take it too, as if she joined now
 *   (ADR-0033): without it her family's invoice could never go out.
 * - The preview sets it, reads the invoices and undoes it, so it says what
 *   will happen to each one.
 *
 * The plan the group had stays active: archiving it would stop the invoices of
 * whoever still has it.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { foreseeInvoices, monthsAround } from "@/modules/billing/application/monthly-invoice-service";
import { createMonthlyPricePlan } from "@/modules/billing/application/monthly-price-plan-service";
import { assignPricesInBulk } from "@/modules/enrollments/application/enrollment-price-service";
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
import { assertAmounts } from "@/modules/shared/application/assert-amounts";

import type { MonthlyFeeMember, MonthlyFeePreview, MonthlyFeeRefusal, MonthlyFeeResult } from "../domain/group-monthly-fee";
import { MAX_MONTHLY_FEE_CENTS, monthlyFeeRequestSchema } from "../domain/group-monthly-fee";
import { derivedKey, loadGroupClasses } from "./group-class-enrollment-service";
import { isGroupFeeAvailable, loadGroupFee, setGroupFee } from "./group-fee-service";
import { assertGroupAccess } from "./group-membership-service";

const EVENT = "group.monthly_fee_set";

const guid = z.guid().transform((value) => value.toLowerCase());
const previewSchema = monthlyFeeRequestSchema.extend({
  organizationId: guid,
  groupId: guid,
  actor: operationalActorSchema,
});
const commandSchema = previewSchema.extend({ idempotencyKey: z.string().trim().min(8).max(150) });
type Scope = z.infer<typeof previewSchema>;

const refuse = (reason: MonthlyFeeRefusal, message: string, status: number) =>
  new OperationalError(status === 503 ? "FEATURE_NOT_AVAILABLE" : "INVALID_RELATION", message, status, { reason });

function assertEnabled(): void {
  if (!isGroupClassEnrollmentEnabled()) {
    throw refuse("group_fee_unavailable", "Poner la cuota de un grupo todavía no está disponible.", 503);
  }
}

/** Day 1 of the month `offset` months after the one of `day`. */
function monthStart(day: string, offset = 0): string {
  const [year, month] = day.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}
const latest = (...days: Array<string | null>) => days.filter((day): day is string => day !== null).sort().at(-1)!;

type MemberRow = {
  athleteId: string;
  athleteName: string;
  /** False: she is here because she has the group's fee from when she was in it. */
  isMember: boolean;
  /** An invoice of hers, voided or not, has a line with the group's plan. */
  invoiced: boolean;
  /** First day no invoice of hers with that plan reaches, voided ones aside. */
  invoicedUntil: string | null;
  /** Her open enrollments, at any site, and the ones with the group's fee that ended this month. */
  enrollments: Array<{
    enrollmentId: string;
    startsOn: string;
    /** Already ended: only what she still owes this month depends on it. */
    left: boolean;
    /** In one of the group's classes, whatever its status. */
    ofGroup: boolean;
    /** Active and with no end, in one of them. */
    inGroup: boolean;
    /** At the group's site, whatever its status. */
    here: boolean;
    /** Active and at the group's site. */
    counts: boolean;
    /** It points to a plan or comes from a transfer, which carries no dated amount. */
    hasPlan: boolean;
    /** Day before which every fee of this enrollment has ended. */
    freeFrom: string | null;
    /** The fee with no end, and what she pays today. */
    open: { assignmentId: string; pricePlanId: string; amountCents: number; currency: string; startsOn: string } | null;
    todayAmountCents: number | null;
    /** A fee in force or to come that has an end and nothing after it. */
    ending: boolean;
  }>;
};

type Planned = {
  preview: MonthlyFeePreview;
  locationId: string;
  classTemplateIds: string[];
  coverageFrom: string;
  /** The group's plan when it already has this amount and covers every class. */
  samePlanId: string | null;
  /** `own`: the fee she already pays, instead of the group's new one. */
  prices: Array<{ enrollmentId: string; startsOn: string; replaces?: string; own?: { pricePlanId: string; amountCents: number; currency: string } }>;
  today: string;
};

async function planFee(tx: TransactionClient, input: Scope, intent: "read" | "write"): Promise<Planned> {
  const { organizationId, groupId, amountCents, actor } = input;
  const group = await assertGroupAccess(tx, { organizationId, groupId, actor, intent });
  await assertOperationalAccess(tx, {
    organizationId,
    locationId: group.locationId,
    actor,
    allowedRoles: ["owner", "admin"],
  });
  if (!(await isGroupFeeAvailable(tx))) {
    throw refuse("group_fee_unavailable", "Poner la cuota de un grupo todavía no está disponible.", 503);
  }
  const org = sql`${organizationId}::uuid`;
  const site = (
    await tx.execute(sql`
      select (current_timestamp at time zone location.timezone)::date::text as today, organization.default_currency as currency
      from zaltyko.locations as location
      join zaltyko.organizations as organization on organization.id = location.organization_id
      where location.organization_id = ${org} and location.id = ${group.locationId}::uuid
    `)
  ).rows[0] as { today: string; currency: string };
  assertAmounts(site.currency, MAX_MONTHLY_FEE_CENTS, amountCents);
  const { today } = site;
  const thisMonth = monthStart(today);

  const classes = (
    await loadGroupClasses(tx, { organizationId, groupId, locationId: group.locationId, linkedOnly: true })
  ).filter((item) => item.effectiveTo === null || item.effectiveTo > today);
  if (classes.length === 0) {
    throw refuse("group_without_classes", "Este grupo todavía no tiene clases. Pon primero sus días y horas.", 422);
  }
  const classTemplateIds = classes.map((item) => item.classTemplateId);
  const current = await loadGroupFee(tx, { organizationId, groupId, locationId: group.locationId });

  const groupsClasses = sql`select value::uuid from jsonb_array_elements_text(${JSON.stringify(classTemplateIds)}::jsonb)`;
  /** Enrollments whose fee with no end is the group's. */
  const groupsFee = sql`
    select fee.enrollment_id from zaltyko.enrollment_price_assignments as fee
    where fee.organization_id = ${org} and fee.location_id = ${group.locationId}::uuid and fee.ends_on is null
      and fee.price_plan_id = ${current?.pricePlanId ?? null}::uuid and fee.unit_amount_cents = ${current?.amountCents ?? null}::bigint
  `;
  const members = (
    await tx.execute(sql`
      select member.athlete_id::text as "athleteId",
             btrim(concat_ws(' ', person.given_name, person.family_name)) as "athleteName",
             member.is_member as "isMember",
             billed.invoiced, billed.until as "invoicedUntil",
             coalesce((
               select jsonb_agg(jsonb_build_object(
                 'enrollmentId', enrollment.id, 'startsOn', enrollment.starts_on,
                 'left', enrollment.status in ('completed', 'cancelled'),
                 'ofGroup', enrollment.class_template_id in (${groupsClasses}),
                 'inGroup', enrollment.status = 'active' and enrollment.ends_on is null
                   and enrollment.class_template_id in (${groupsClasses}),
                 'here', enrollment.location_id = ${group.locationId}::uuid,
                 'counts', enrollment.status = 'active' and enrollment.location_id = ${group.locationId}::uuid,
                 'hasPlan', enrollment.price_plan_id is not null or enrollment.source = 'transfer',
                 'freeFrom', (
                   select max(fee.ends_on) + 1 from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id and fee.ends_on is not null
                 ),
                 'open', (
                   select jsonb_build_object('assignmentId', fee.id, 'pricePlanId', fee.price_plan_id, 'amountCents', fee.unit_amount_cents,
                            'currency', fee.currency, 'startsOn', fee.starts_on)
                   from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id and fee.ends_on is null
                   limit 1
                 ),
                 'todayAmountCents', (
                   select fee.unit_amount_cents from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id
                     and fee.starts_on <= ${today}::date and (fee.ends_on is null or fee.ends_on >= ${today}::date)
                   limit 1
                 ),
                 'ending', exists (
                   select 1 from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id
                     and fee.ends_on >= ${today}::date
                 ) and not exists (
                   select 1 from zaltyko.enrollment_price_assignments as fee
                   where fee.organization_id = ${org} and fee.enrollment_id = enrollment.id and fee.ends_on is null
                 )
               ))
               from zaltyko.enrollments as enrollment
               where enrollment.organization_id = ${org} and enrollment.athlete_id = member.athlete_id
                 and (
                   (enrollment.status in ('pending', 'trial', 'active', 'paused')
                     and (enrollment.ends_on is null or enrollment.ends_on >= ${today}::date))
                   or (enrollment.status in ('completed', 'cancelled') and enrollment.ends_on >= ${thisMonth}::date
                     and enrollment.location_id = ${group.locationId}::uuid
                     and exists (select 1 from (${groupsFee}) as wrong where wrong.enrollment_id = enrollment.id))
                 )
             ), '[]'::jsonb) as enrollments
      from (
        select athlete_id, bool_or(is_member) as is_member
        from (
          select athlete_id, true as is_member from zaltyko.group_memberships
          where organization_id = ${org} and group_id = ${groupId}::uuid and status = 'active'
          union all
          select enrollment.athlete_id, false
          from (${groupsFee}) as wrong
          join zaltyko.enrollments as enrollment on enrollment.organization_id = ${org} and enrollment.id = wrong.enrollment_id
          where enrollment.location_id = ${group.locationId}::uuid
            and (enrollment.status in ('pending', 'trial', 'active', 'paused') or enrollment.ends_on >= ${thisMonth}::date)
        ) as either
        group by athlete_id
      ) as member
      cross join lateral (
        select count(*) > 0 as invoiced,
               (max(line.service_period_end) filter (where invoice.voided_at is null and invoice.status <> 'void') + 1)::text as until
        from zaltyko.invoice_lines as line
        join zaltyko.invoices as invoice
          on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
        left join zaltyko.enrollments as enrollment
          on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
        where line.organization_id = ${org} and line.price_plan_id = ${current?.pricePlanId ?? null}::uuid
          and coalesce(line.athlete_id, enrollment.athlete_id) = member.athlete_id
      ) as billed
      join zaltyko.athletes as athlete
        on athlete.organization_id = ${org} and athlete.id = member.athlete_id and athlete.is_active
      join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
      order by person.family_name, person.given_name, member.athlete_id
    `)
  ).rows as unknown as MemberRow[];

  const prices: Planned["prices"] = [];
  type Enrollment = MemberRow["enrollments"][number];
  /** The new amount in the place of a fee no invoice has used: from this month, or from the day it was going to start. */
  const correct = (item: Enrollment & { open: NonNullable<Enrollment["open"]> }): string => {
    const startsOn = latest(thisMonth, item.open.startsOn);
    prices.push({
      enrollmentId: item.enrollmentId,
      startsOn,
      ...(item.open.startsOn === startsOn ? { replaces: item.open.assignmentId } : {}),
    });
    return startsOn;
  };
  const hasGroupsFee = (item: Enrollment): item is Enrollment & { open: NonNullable<Enrollment["open"]> } =>
    current !== null && item.open?.pricePlanId === current.pricePlanId && item.open.amountCents === current.amountCents;

  /**
   * The ended classes this month is still invoiced by: none if she goes on in a class she was already in on day 1
   * (monthly-invoice/class-change.ts).
   */
  const stillInvoiced = (enrollments: Enrollment[]) =>
    enrollments.some((item) => !item.left && item.counts && item.startsOn <= thisMonth) ? [] : enrollments.filter((item) => item.left);

  /** Who is not in the group any more but has its fee. Null: nothing to say, because it was not typed wrong for her. */
  const planFormerMember = ({ athleteId, athleteName, invoiced, enrollments }: MemberRow): MonthlyFeeMember | null => {
    if (invoiced || current === null || current.amountCents === amountCents) return null;
    const her = { athleteId, athleteName, classesWithoutFee: 0 };
    const wrong = [...enrollments.filter((item) => !item.left), ...stillInvoiced(enrollments)].filter(hasGroupsFee);
    if (wrong.length === 0) return null;
    // The new plan is for the group's classes: one of hers has to be among them.
    if (!wrong.some((item) => item.ofGroup)) {
      return { ...her, change: "none", reason: "not_in_classes", currentAmountCents: current.amountCents };
    }
    return { ...her, change: "corrected", from: wrong.map(correct).sort()[0]!, currentAmountCents: current.amountCents };
  };

  const planMember = ({ athleteId, athleteName, invoiced, invoicedUntil, enrollments: all }: MemberRow): MonthlyFeeMember => {
    const enrollments = all.filter((item) => !item.left);
    const left = stillInvoiced(all).filter(hasGroupsFee);
    if (left.length > 0 && !invoiced && current !== null && current.amountCents !== amountCents) {
      const from = left.map(correct).sort()[0]!;
      const now = planCurrent({ athleteId, athleteName, invoiced, invoicedUntil, enrollments });
      return now.change === "none"
        ? { ...now, change: "corrected", from, currentAmountCents: current.amountCents }
        : now;
    }
    return planCurrent({ athleteId, athleteName, invoiced, invoicedUntil, enrollments });
  };

  const planCurrent = ({
    athleteId,
    athleteName,
    invoiced,
    invoicedUntil,
    enrollments,
  }: Omit<MemberRow, "isMember">): MonthlyFeeMember => {
    const inGroup = enrollments.filter((item) => item.inGroup);
    const paid = enrollments.filter((item) => item.open !== null || item.ending || item.hasPlan);
    const unpaid = inGroup.filter((item) => !paid.includes(item));
    const elsewhere = enrollments.filter((item) => item.counts && !item.inGroup && !paid.includes(item)).length;
    const her = { athleteId, athleteName, classesWithoutFee: elsewhere };
    if (paid.length === 0) {
      if (inGroup.length === 0) return { ...her, change: "none", reason: "not_in_classes", currentAmountCents: null };
      const starts = inGroup.map((item) => ({
        enrollmentId: item.enrollmentId,
        startsOn: latest(thisMonth, item.startsOn, item.freeFrom),
      }));
      prices.push(...starts);
      return { ...her, change: "starts", from: starts.map((item) => item.startsOn).sort()[0]! };
    }
    // What she pays at another site is not told here.
    const now_ = paid.filter((item) => item.todayAmountCents !== null);
    const amounts = new Set(
      paid.some((item) => !item.here)
        ? [null]
        : now_.length > 0
          ? now_.map((item) => item.todayAmountCents)
          : paid.map((item) => item.open?.amountCents ?? null)
    );
    const currentAmountCents = amounts.size === 1 ? [...amounts][0]! : null;
    const [own] = paid.map((item) => item.open);
    const oneClearFee =
      own &&
      paid.every(
        ({ counts, open }) =>
          counts &&
          open?.pricePlanId === own.pricePlanId &&
          open.amountCents === own.amountCents &&
          open.currency === own.currency
      );
    // One typed wrong is wrong in a paused class too, and that one must not hide it.
    const paysTheGroups =
      own && current !== null && paid.every((item) => hasGroupsFee(item) && (item.counts || (item.here && !invoiced)));
    if (paysTheGroups && ![...paid, ...inGroup].some((item) => item.ofGroup)) {
      // The new plan is for the group's classes: hers would be left out of it.
      return { ...her, change: "none", reason: "not_in_classes", currentAmountCents };
    }
    if (!paysTheGroups || (current.amountCents === amountCents && current.ready)) {
      if (oneClearFee) {
        for (const item of unpaid) {
          prices.push({
            enrollmentId: item.enrollmentId,
            startsOn: latest(thisMonth, item.startsOn, item.freeFrom, own.startsOn),
            own: { pricePlanId: own.pricePlanId, amountCents: own.amountCents, currency: own.currency },
          });
        }
      }
      return {
        ...her,
        classesWithoutFee: elsewhere + (oneClearFee ? 0 : unpaid.length),
        change: "none",
        reason: paysTheGroups ? "same_fee" : "other_fee",
        currentAmountCents,
      };
    }
    if (!invoiced) {
      const corrected = [
        ...paid.filter(hasGroupsFee).map(correct),
        ...unpaid.map((item) => {
          const startsOn = latest(thisMonth, item.startsOn, item.freeFrom, own.startsOn);
          prices.push({ enrollmentId: item.enrollmentId, startsOn });
          return startsOn;
        }),
      ];
      if (current.amountCents === amountCents) return { ...her, change: "none", reason: "same_fee", currentAmountCents };
      const from = corrected.sort()[0]!;
      const before = currentAmountCents ?? own.amountCents;
      // What was going to start later is corrected on its day: until then she goes on with what she pays now.
      const later = now_.length > 0 && now_.every((item) => item.open!.startsOn > today);
      return later
        ? { ...her, change: "changes", from, currentAmountCents: before, alreadySet: null }
        : { ...her, change: "corrected", from, currentAmountCents: before };
    }
    // Not in a month she has already been invoiced for.
    const from = latest(monthStart(today, 1), invoicedUntil, ...paid.map((item) => monthStart(item.open!.startsOn, 1)));
    for (const item of [...paid, ...unpaid]) {
      prices.push({ enrollmentId: item.enrollmentId, startsOn: latest(from, item.startsOn) });
    }
    if (current.amountCents === amountCents) return { ...her, change: "none", reason: "same_fee", currentAmountCents };
    const set = paid.map((item) => item.open!.startsOn).sort().at(-1)!;
    return {
      ...her,
      change: "changes",
      from,
      currentAmountCents: currentAmountCents ?? current.amountCents,
      alreadySet: set > today ? { from: set, amountCents: own.amountCents } : null,
    };
  };

  return {
    preview: {
      groupId,
      amountCents,
      currency: site.currency,
      currentAmountCents: current?.amountCents ?? null,
      members: members.flatMap((item) => {
        const planned = item.isMember ? planMember(item) : planFormerMember(item);
        return planned ? [planned] : [];
      }),
    },
    locationId: group.locationId,
    classTemplateIds,
    coverageFrom: thisMonth,
    samePlanId:
      current?.ready && current.amountCents === amountCents && current.currency === site.currency ? current.pricePlanId : null,
    prices,
    today,
  };
}

/** What setting this amount would do to each gymnast of the group. Writes nothing. */
export async function previewGroupMonthlyFee(command: z.input<typeof previewSchema>): Promise<MonthlyFeePreview> {
  assertEnabled();
  const input = previewSchema.parse(command);
  return db.transaction(async (tx) => {
    const attempt = { ...input, idempotencyKey: randomUUID() };
    const planned = await planFee(tx, input, "read");
    const { preview } = planned;
    const latestChange = preview.members.flatMap((item) => ("from" in item ? [item.from] : [])).sort().at(-1);
    const invoices = await foreseeInvoices(
      tx,
      {
        organizationId: input.organizationId,
        locationId: planned.locationId,
        actor: input.actor,
        months: monthsAround(planned.today, { to: latestChange }),
        athleteIds: preview.members.map((item) => item.athleteId),
      },
      async (savepoint) => {
        // The academy first, as every command.
        await lockCommand(savepoint, input.organizationId, attempt.idempotencyKey);
        // Planned again under the lock: an invoice may have gone out since.
        await applyFee(savepoint, attempt, await planFee(savepoint, input, "read"));
      }
    );
    return { ...preview, members: preview.members.map((item) => ({ ...item, invoices: invoices.get(item.athleteId) })) };
  });
}

/** Makes the plan if it is a new amount, chooses it for the group and gives each price. Answers the group's plan. */
async function applyFee(tx: TransactionClient, input: z.infer<typeof commandSchema>, planned: Planned): Promise<string> {
  const { organizationId, groupId, amountCents, idempotencyKey, actor } = input;
  const { preview, locationId } = planned;
  let pricePlanId = planned.samePlanId;
  if (!pricePlanId) {
    const { rows } = await tx.execute(sql`
      select name from zaltyko.groups where organization_id = ${organizationId}::uuid and id = ${groupId}::uuid
    `);
    const { pricePlan } = await createMonthlyPricePlan(
      {
        organizationId,
        locationId,
        name: String(rows[0]!.name).slice(0, 100),
        amountCents,
        currency: preview.currency,
        coverage: { classTemplateIds: planned.classTemplateIds, startsOn: planned.coverageFrom, endsOn: null },
        idempotencyKey: derivedKey("group-monthly-plan", idempotencyKey),
        actor,
      },
      tx
    );
    pricePlanId = pricePlan.id;
    await setGroupFee(
      { organizationId, groupId, pricePlanId, idempotencyKey: derivedKey("group-monthly-choice", idempotencyKey), actor },
      tx
    );
  }
  await assignPricesInBulk(tx, {
    organizationId,
    actor,
    prices: planned.prices.map(({ enrollmentId, startsOn, own, replaces }) => ({
      enrollmentId,
      startsOn,
      replaces,
      locationId,
      ...(own ?? { pricePlanId: pricePlanId!, amountCents, currency: preview.currency }),
      idempotencyKey: derivedKey("group-monthly-fee", idempotencyKey, enrollmentId),
    })),
  });
  return pricePlanId;
}

export async function setGroupMonthlyFee(command: z.input<typeof commandSchema>): Promise<MonthlyFeeResult> {
  assertEnabled();
  const input = commandSchema.parse(command);
  const { organizationId, groupId, amountCents, idempotencyKey, actor } = input;

  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    if (prior) {
      const group = await assertGroupAccess(tx, { organizationId, groupId, actor, requireActive: false, intent: "read" });
      await assertOperationalAccess(tx, {
        organizationId,
        locationId: group.locationId,
        actor,
        allowedRoles: ["owner", "admin"],
      });
      assertIdempotencyPayload(prior.payload, { groupId, amountCents });
      const receipt = prior.payload as unknown as Omit<MonthlyFeeResult, "members" | "replayed"> & {
        members: Array<{ athleteId: string }>;
      };
      return { ...receipt, members: await restoreNames(tx, organizationId, receipt.members), replayed: true };
    }

    const planned = await planFee(tx, input, "write");
    const { preview, locationId } = planned;
    const pricePlanId = await applyFee(tx, input, planned);

    const members = preview.members.map(({ athleteName: _athleteName, ...item }) => item);
    await appendOutboxEvent(tx, {
      organizationId,
      locationId,
      eventName: EVENT,
      aggregateType: "group",
      aggregateId: groupId,
      idempotencyKey,
      payload: { ...preview, members, pricePlanId },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId,
      actorUserId: actor.userId,
      action: EVENT,
      targetType: "group",
      targetId: groupId,
      // Audit keys are unique per academy whatever the action.
      idempotencyKey: `${idempotencyKey}:group-monthly-fee`,
      before: { amountCents: preview.currentAmountCents },
      after: { amountCents, currency: preview.currency, pricePlanId, prices: planned.prices.length },
    });
    return { ...preview, pricePlanId, replayed: false };
  });
}

/** Names stay in the operational tables: the receipt keeps ids. */
async function restoreNames(
  tx: TransactionClient,
  organizationId: string,
  members: ReadonlyArray<{ athleteId: string }>
): Promise<MonthlyFeeMember[]> {
  const { rows } = await tx.execute(sql`
    select athlete.id::text as id, btrim(concat_ws(' ', person.given_name, person.family_name)) as name
    from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${organizationId}::uuid
      and athlete.id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(members.map((item) => item.athleteId))}::jsonb))
  `);
  const names = new Map(rows.map((row) => [String(row.id), String(row.name)]));
  return members.map((item) => ({ ...item, athleteName: names.get(item.athleteId) ?? "" }) as MonthlyFeeMember);
}
