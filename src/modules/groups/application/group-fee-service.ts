/**
 * The fee of a group and the fee a gymnast gets when she joins one (ADR-0033):
 *
 * - She already pays: her new classes take the same plan and the same amount,
 *   copied from what she pays and not from today's price of the plan.
 * - She pays nothing yet: they take the group's plan at today's price.
 * - Any doubt: they get no fee and the caller is told why. Joining never stops
 *   for a fee and a fee she has is never replaced.
 *
 * `groups.monthly_price_plan_id` is a candidate column
 * (docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql)
 * that no environment has yet. Until it exists every group reads as "no fee"
 * and choosing one answers 503. Drizzle does not declare it: it would name it
 * in every read of `groups`.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { loadPricePlanCoverage } from "@/modules/billing/application/monthly-price-plan-service";
import { coversPeriod } from "@/modules/billing/domain/monthly-athlete-tariff";
import { assignEnrollmentPriceInTransaction } from "@/modules/enrollments/application/enrollment-price-service";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import type { JoinFee } from "@/modules/groups/domain/join-fee";
import { type OperationalActor, operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

import { assertGroupAccess } from "./group-membership-service";

const EVENT = "group.monthly_fee_changed";

type GroupClassDates = { classTemplateId: string; effectiveFrom: string; effectiveTo: string | null };
type GroupPlan = { pricePlanId: string; name: string; amountCents: number; currency: string; usable: boolean };
export type GroupFee = Omit<GroupPlan, "usable"> & {
  /** False: joining gives no fee until the director looks at it. */
  ready: boolean;
  uncoveredClassTemplateIds: string[];
};

/** First and last day of the first month that is invoiced for a class that starts on `startsOn`. */
function firstInvoicedMonth(startsOn: string): { startsOn: string; endsOn: string } {
  const [year, month, day] = startsOn.split("-").map(Number) as [number, number, number];
  const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
  const first = day === 1 ? month - 1 : month;
  return { startsOn: iso(Date.UTC(year, first, 1)), endsOn: iso(Date.UTC(year, first + 1, 0)) };
}

async function loadGroupPlan(
  tx: TransactionClient,
  input: { organizationId: string; groupId: string }
): Promise<GroupPlan | null> {
  const result = await tx.execute(sql`
    select plan.id::text as "pricePlanId", plan.name, plan.amount_cents as "amountCents", plan.currency,
           (plan.is_active and plan.cadence = 'monthly' and plan.amount_cents > 0) as usable
    from zaltyko.groups as chosen
    join zaltyko.price_plans as plan
      on plan.organization_id = chosen.organization_id
     and plan.id = (to_jsonb(chosen)->>'monthly_price_plan_id')::uuid
    where chosen.organization_id = ${input.organizationId}::uuid and chosen.id = ${input.groupId}::uuid
  `);
  return (result.rows[0] as GroupPlan | undefined) ?? null;
}

type Coverage = Awaited<ReturnType<typeof loadPricePlanCoverage>>;

/** Classes the plan does not cover in the first month they would be invoiced, for who joins on `from`. */
function uncoveredClasses(coverage: Coverage, classes: readonly GroupClassDates[], from: string): string[] {
  return classes
    .filter((item) => item.effectiveTo === null || item.effectiveTo >= from)
    .filter((item) => {
      const month = firstInvoicedMonth(item.effectiveFrom > from ? item.effectiveFrom : from);
      return !coverage.some((row) => row.classTemplateId === item.classTemplateId && coversPeriod(row, month));
    })
    .map((item) => item.classTemplateId);
}

/** One open class of hers and one of its fees from her first day on, if it has any. */
type OwnClassRow = {
  athleteId: string;
  /** Active and at the group's site. */
  counts: boolean;
  /** It points to a plan or comes from a transfer, which carries at most the plan and never the dated amount. */
  hasPlan: boolean;
} & (
  | { assignmentId: string; pricePlanId: string; amountCents: number; currency: string; startsOn: string; endsOn: string | null }
  | { assignmentId: null }
);
type OwnFeeRow = Extract<OwnClassRow, { assignmentId: string }>;

export type ResolvedJoinFee = {
  fee: JoinFee;
  /** Her own assignment to copy, and the day it starts. */
  own?: { assignmentId: string; startsOn: string };
};

/**
 * The fee of each gymnast's new classes, before they are created. `startsOn`
 * is her first new day: fees that ended before it do not count.
 */
export async function resolveJoinFees(
  tx: TransactionClient,
  input: {
    organizationId: string;
    groupId: string;
    locationId: string;
    classes: readonly GroupClassDates[];
    joins: ReadonlyArray<{ athleteId: string; startsOn: string }>;
  }
): Promise<Map<string, ResolvedJoinFee>> {
  const firstDay = new Map<string, string>();
  for (const { athleteId, startsOn } of input.joins) {
    const current = firstDay.get(athleteId);
    if (!current || startsOn < current) firstDay.set(athleteId, startsOn);
  }
  const resolved = new Map<string, ResolvedJoinFee>();
  if (firstDay.size === 0) return resolved;

  const result = await tx.execute(sql`
    select enrollment.athlete_id::text as "athleteId",
           (enrollment.location_id = ${input.locationId}::uuid and enrollment.status = 'active') as counts,
           (enrollment.price_plan_id is not null or enrollment.source = 'transfer') as "hasPlan",
           fee.id::text as "assignmentId",
           fee.price_plan_id::text as "pricePlanId",
           fee.unit_amount_cents::float8 as "amountCents",
           fee.currency,
           fee.starts_on::text as "startsOn",
           fee.ends_on::text as "endsOn"
    from jsonb_to_recordset(${JSON.stringify([...firstDay].map(([id, day]) => ({ id, day })))}::jsonb) as joining(id uuid, day date)
    join zaltyko.enrollments as enrollment
      on enrollment.organization_id = ${input.organizationId}::uuid
     and enrollment.athlete_id = joining.id
     and enrollment.status in ('pending', 'trial', 'active', 'paused')
     and (enrollment.ends_on is null or enrollment.ends_on >= joining.day)
    left join zaltyko.enrollment_price_assignments as fee
      on fee.organization_id = enrollment.organization_id
     and fee.enrollment_id = enrollment.id
     and (fee.ends_on is null or fee.ends_on >= joining.day)
    order by fee.starts_on, fee.id
  `);
  const classesByAthlete = new Map<string, OwnClassRow[]>();
  for (const row of result.rows as unknown as OwnClassRow[]) {
    classesByAthlete.set(row.athleteId, [...(classesByAthlete.get(row.athleteId) ?? []), row]);
  }
  const hasFee = (row: OwnClassRow) => row.assignmentId !== null || row.hasPlan;

  const plan = [...firstDay.keys()].some((id) => !classesByAthlete.get(id)?.some(hasFee))
    ? await loadGroupPlan(tx, input)
    : null;
  const coverage = plan?.usable
    ? await loadPricePlanCoverage(tx, input.organizationId, input.locationId, plan.pricePlanId)
    : [];

  for (const [athleteId, startsOn] of firstDay) {
    const doubt = (reason: Extract<JoinFee, { source: null }>["reason"]) =>
      resolved.set(athleteId, { fee: { athleteId, source: null, reason } });
    const hers = classesByAthlete.get(athleteId) ?? [];
    const classesWithoutFee = hers.filter((row) => row.counts && !hasFee(row)).length;
    if (!hers.some(hasFee)) {
      if (!plan) doubt("group_without_fee");
      else if (!plan.usable) doubt("group_fee_unavailable");
      else if (uncoveredClasses(coverage, input.classes, startsOn).length > 0) doubt("group_fee_incomplete");
      else {
        const { pricePlanId, amountCents, currency } = plan;
        resolved.set(athleteId, {
          fee: { athleteId, source: "group", pricePlanId, amountCents, currency, classesWithoutFee },
        });
      }
      continue;
    }
    const withFee = hers.filter((row) => row.counts && hasFee(row));
    const paying = withFee.filter((row): row is OwnFeeRow => row.assignmentId !== null);
    const [own] = paying;
    if (withFee.length === 0) {
      doubt("fee_not_active_here");
    } else if (!own || paying.length < withFee.length || paying.some((row) => row.endsOn !== null)) {
      doubt("fee_unclear");
    } else if (
      paying.some(
        (row) =>
          row.pricePlanId !== own.pricePlanId || row.amountCents !== own.amountCents || row.currency !== own.currency
      )
    ) {
      doubt("different_fees");
    } else {
      const { pricePlanId, amountCents, currency } = own;
      resolved.set(athleteId, {
        fee: { athleteId, source: "hers", pricePlanId, amountCents, currency, classesWithoutFee },
        own: { assignmentId: own.assignmentId, startsOn: own.startsOn },
      });
    }
  }
  return resolved;
}

/** Gives a new enrollment the resolved fee, with the audit and outbox records of any other assignment. */
export async function assignJoinFee(
  tx: TransactionClient,
  input: {
    organizationId: string;
    locationId: string;
    enrollment: { enrollmentId: string; startsOn: string };
    resolved: ResolvedJoinFee | undefined;
    idempotencyKey: string;
    actor: OperationalActor;
  }
): Promise<void> {
  const { enrollment, resolved } = input;
  if (!resolved || resolved.fee.source === null) return;
  const { fee, own } = resolved;
  await assignEnrollmentPriceInTransaction(tx, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    enrollmentId: enrollment.enrollmentId,
    pricePlanId: fee.pricePlanId,
    startsOn: own && own.startsOn > enrollment.startsOn ? own.startsOn : enrollment.startsOn,
    ...(own ? { copyFromAssignmentId: own.assignmentId } : {}),
    idempotencyKey: input.idempotencyKey,
    actor: input.actor,
  });
}

/**
 * `assignJoinFee` for the enrollments an import has just created, in bulk. It
 * leaves the same rows (compared in tests/group-fee-pg.test.ts).
 * A gymnast created by the import pays nothing yet, so the only fee she can
 * have here is her group's.
 */
export async function assignImportedJoinFees(
  tx: TransactionClient,
  input: {
    organizationId: string;
    actor: OperationalActor;
    enrollments: ReadonlyArray<{
      enrollmentId: string;
      locationId: string;
      startsOn: string;
      fee: JoinFee | undefined;
      idempotencyKey: string;
    }>;
  }
): Promise<void> {
  const rows = input.enrollments.flatMap(({ fee, ...item }) =>
    fee?.source === "group"
      ? [
          {
            id: randomUUID(),
            enrollment_id: item.enrollmentId,
            location_id: item.locationId,
            starts_on: item.startsOn,
            price_plan_id: fee.pricePlanId,
            amount: fee.amountCents,
            currency: fee.currency,
            key: item.idempotencyKey,
          },
        ]
      : []
  );
  if (rows.length === 0) return;
  const org = sql`${input.organizationId}::uuid`;
  const source = sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as item(
    id uuid, enrollment_id uuid, location_id uuid, starts_on date, price_plan_id uuid, amount bigint, currency text, key text
  )`;
  const recorded = sql`jsonb_build_object(
    'assignmentId', item.id, 'pricePlanId', item.price_plan_id, 'startsOn', item.starts_on,
    'unitAmountCents', item.amount, 'currency', item.currency
  )`;
  await tx.execute(sql`
    insert into zaltyko.enrollment_price_assignments
      (id, organization_id, location_id, enrollment_id, price_plan_id, unit_amount_cents, currency, starts_on)
    select item.id, ${org}, item.location_id, item.enrollment_id, item.price_plan_id, item.amount, item.currency, item.starts_on
    from ${source}
  `);
  // The plan in force today at her site; a class that starts later has none yet.
  await tx.execute(sql`
    update zaltyko.enrollments as enrollment
    set price_plan_id = item.price_plan_id, updated_at = now()
    from ${source}
    join zaltyko.locations as location on location.organization_id = ${org} and location.id = item.location_id
    where enrollment.organization_id = ${org}
      and enrollment.id = item.enrollment_id
      and item.starts_on <= (current_timestamp at time zone location.timezone)::date
  `);
  await tx.execute(sql`
    insert into zaltyko.outbox_events
      (organization_id, location_id, event_name, event_version, aggregate_type, aggregate_id, idempotency_key, payload, occurred_at)
    select ${org}, item.location_id, 'enrollment.price_assigned', 1, 'enrollment', item.enrollment_id, item.key,
           ${recorded} || jsonb_build_object('enrollmentId', item.enrollment_id), now()
    from ${source}
  `);
  await tx.execute(sql`
    insert into zaltyko.audit_log
      (organization_id, location_id, actor_user_id, action, target_type, target_id, idempotency_key, after, metadata)
    select ${org}, item.location_id, ${input.actor.userId}::uuid, 'enrollment.price_assigned', 'enrollment',
           item.enrollment_id, item.key, ${recorded}, '{}'::jsonb
    from ${source}
  `);
}

export async function isGroupFeeAvailable(client: DatabaseClient = db): Promise<boolean> {
  const result = await client.execute(sql`
    select 1 from information_schema.columns
    where table_schema = 'zaltyko' and table_name = 'groups' and column_name = 'monthly_price_plan_id'
  `);
  return result.rows.length === 1;
}

const scopeSchema = z.object({ organizationId: z.guid(), groupId: z.guid(), actor: operationalActorSchema });
const setSchema = scopeSchema.extend({
  pricePlanId: z
    .guid()
    .transform((value) => value.toLowerCase())
    .nullable(),
  idempotencyKey: z.string().trim().min(8).max(180),
});

function assertEnabled(): void {
  if (!isGroupClassEnrollmentEnabled()) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "La cuota del grupo todavía no está disponible", 503, {
      reason: "group_fee_unavailable",
    });
  }
}

async function loadGroupFee(
  tx: TransactionClient,
  input: { organizationId: string; groupId: string; locationId: string }
): Promise<GroupFee | null> {
  const plan = await loadGroupPlan(tx, input);
  if (!plan) return null;
  const { usable, ...fee } = plan;
  // Active classes linked to the group, and today at its site.
  const linked = await tx.execute(sql`
    select class.id::text as "classTemplateId", class.effective_from::text as "effectiveFrom",
           class.effective_to::text as "effectiveTo",
           (current_timestamp at time zone location.timezone)::date::text as today
    from zaltyko.class_template_groups as link
    join zaltyko.class_templates as class
      on class.organization_id = link.organization_id
     and class.id = link.class_template_id
     and class.location_id = ${input.locationId}::uuid
     and class.status = 'active'
    join zaltyko.locations as location
      on location.organization_id = class.organization_id and location.id = class.location_id
    where link.organization_id = ${input.organizationId}::uuid and link.group_id = ${input.groupId}::uuid
    order by class.id
    limit 500
  `);
  const classes = linked.rows as unknown as Array<GroupClassDates & { today: string }>;
  const coverage = await loadPricePlanCoverage(tx, input.organizationId, input.locationId, plan.pricePlanId);
  const uncoveredClassTemplateIds = classes[0] ? uncoveredClasses(coverage, classes, classes[0].today) : [];
  return { ...fee, ready: usable && uncoveredClassTemplateIds.length === 0, uncoveredClassTemplateIds };
}

/** The group's fee. `available` is false until the candidate column exists. */
export async function getGroupFee(
  command: z.input<typeof scopeSchema>
): Promise<{ available: boolean; fee: GroupFee | null }> {
  assertEnabled();
  const input = scopeSchema.parse(command);
  return db.transaction(async (tx) => {
    const group = await assertGroupAccess(tx, { ...input, intent: "read" });
    return {
      available: await isGroupFeeAvailable(tx),
      fee: await loadGroupFee(tx, { ...input, locationId: group.locationId }),
    };
  });
}

/**
 * Chooses the plan of a group, or none with `null`. Only the owner or an
 * administrator, as creating a plan. It changes the fee of nobody: only who
 * joins later and pays nothing yet takes it.
 */
export async function setGroupFee(command: z.input<typeof setSchema>): Promise<{ fee: GroupFee | null }> {
  assertEnabled();
  const input = setSchema.parse(command);
  const { organizationId, groupId, pricePlanId, idempotencyKey, actor } = input;
  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    const group = await assertGroupAccess(tx, {
      organizationId,
      groupId,
      actor,
      ...(prior ? { requireActive: false, intent: "read" as const } : {}),
    });
    await assertOperationalAccess(tx, {
      organizationId,
      locationId: group.locationId,
      actor,
      allowedRoles: ["owner", "admin"],
    });
    const scope = { organizationId, groupId, locationId: group.locationId };
    if (prior) {
      assertIdempotencyPayload(prior.payload, { groupId, pricePlanId });
      return { fee: await loadGroupFee(tx, scope) };
    }
    if (!(await isGroupFeeAvailable(tx))) {
      throw new OperationalError("FEATURE_NOT_AVAILABLE", "Elegir la cuota del grupo todavía no está disponible", 503, {
        reason: "group_fee_unavailable",
      });
    }

    const before = await loadGroupPlan(tx, scope);
    if (pricePlanId) {
      const plan = await tx.execute(sql`
        select 1 from zaltyko.price_plans
        where organization_id = ${organizationId}::uuid and id = ${pricePlanId}::uuid
          and is_active and cadence = 'monthly' and amount_cents > 0
      `);
      if (plan.rows.length === 0) {
        throw new OperationalError("PRICE_PLAN_NOT_AVAILABLE", "Elige una tarifa mensual activa de esta academia.", 422);
      }
    }
    await tx.execute(sql`
      update zaltyko.groups set monthly_price_plan_id = ${pricePlanId}::uuid, updated_at = now()
      where organization_id = ${organizationId}::uuid and id = ${groupId}::uuid
    `);
    const fee = await loadGroupFee(tx, scope);
    if (fee && !fee.ready) {
      throw new OperationalError("INVALID_RELATION", "Esa tarifa no incluye todas las clases del grupo.", 422, {
        reason: "group_fee_incomplete",
        classTemplateIds: fee.uncoveredClassTemplateIds,
      });
    }
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: group.locationId,
      eventName: EVENT,
      aggregateType: "group",
      aggregateId: groupId,
      idempotencyKey,
      payload: { groupId, pricePlanId },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId: group.locationId,
      actorUserId: actor.userId,
      action: EVENT,
      targetType: "group",
      targetId: groupId,
      // Audit keys are unique per academy whatever the action.
      idempotencyKey: `${idempotencyKey}:group-fee`,
      before: { pricePlanId: before?.pricePlanId ?? null },
      after: { pricePlanId },
    });
    return { fee };
  });
}
