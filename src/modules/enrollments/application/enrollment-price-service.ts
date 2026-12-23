import { randomUUID } from "node:crypto";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  enrollmentPriceAssignments,
  enrollments,
  locations,
  pricePlans,
} from "@/db/zaltyko-schema";
import type { TransactionClient } from "@/lib/db-transactions";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

const priceAssignmentRoles = ["owner", "admin", "manager"] as const;

export type EnrollmentPriceAssignment = typeof enrollmentPriceAssignments.$inferSelect;

function previousDate(date: string): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() - 1);
  return value.toISOString().slice(0, 10);
}

async function syncCurrentPricePointer(
  tx: TransactionClient,
  input: { organizationId: string; locationId: string; enrollmentId: string }
): Promise<void> {
  const [location] = await tx
    .select({
      localDate: sql<string>`(current_timestamp at time zone ${locations.timezone})::date::text`,
    })
    .from(locations)
    .where(
      and(
        eq(locations.organizationId, input.organizationId),
        eq(locations.id, input.locationId)
      )
    )
    .limit(1);
  if (!location) {
    throw new OperationalError("NOT_FOUND", "Sede no encontrada", 404);
  }

  const [currentAssignment] = await tx
    .select({ pricePlanId: enrollmentPriceAssignments.pricePlanId })
    .from(enrollmentPriceAssignments)
    .where(
      and(
        eq(enrollmentPriceAssignments.organizationId, input.organizationId),
        eq(enrollmentPriceAssignments.enrollmentId, input.enrollmentId),
        sql`${enrollmentPriceAssignments.startsOn} <= ${location.localDate}::date`,
        sql`(${enrollmentPriceAssignments.endsOn} is null or ${enrollmentPriceAssignments.endsOn} >= ${location.localDate}::date)`
      )
    )
    .limit(1);

  await tx
    .update(enrollments)
    .set({ pricePlanId: currentAssignment?.pricePlanId ?? null, updatedAt: new Date() })
    .where(
      and(
        eq(enrollments.organizationId, input.organizationId),
        eq(enrollments.id, input.enrollmentId)
      )
    );
}

type AssignedPrice = { id: string; amountCents: number; currency: string };

/**
 * The fee the same gymnast already has at this site, with the amount she pays
 * and not today's price of the plan. The plan may have been archived since.
 */
async function loadOwnFee(
  tx: TransactionClient,
  input: {
    organizationId: string;
    locationId: string;
    athleteId: string;
    pricePlanId: string;
    assignmentId: string;
  }
): Promise<AssignedPrice | undefined> {
  const [own] = await tx
    .select({
      id: enrollmentPriceAssignments.pricePlanId,
      amountCents: enrollmentPriceAssignments.unitAmountCents,
      currency: enrollmentPriceAssignments.currency,
    })
    .from(enrollmentPriceAssignments)
    .innerJoin(
      enrollments,
      and(
        eq(enrollments.organizationId, enrollmentPriceAssignments.organizationId),
        eq(enrollments.id, enrollmentPriceAssignments.enrollmentId)
      )
    )
    .where(
      and(
        eq(enrollmentPriceAssignments.organizationId, input.organizationId),
        eq(enrollmentPriceAssignments.locationId, input.locationId),
        eq(enrollmentPriceAssignments.id, input.assignmentId),
        eq(enrollmentPriceAssignments.pricePlanId, input.pricePlanId),
        eq(enrollments.athleteId, input.athleteId)
      )
    )
    .limit(1);
  return own;
}

/**
 * Gives an enrollment a monthly plan at today's price or, with
 * `copyFromAssignmentId`, the fee the gymnast already has in another class.
 */
export async function assignEnrollmentPriceInTransaction(
  tx: TransactionClient,
  input: {
    organizationId: string;
    locationId: string;
    enrollmentId: string;
    pricePlanId: string;
    startsOn: string;
    copyFromAssignmentId?: string;
    actor: OperationalActor;
    idempotencyKey: string;
  }
): Promise<EnrollmentPriceAssignment> {
  await lockCommand(
    tx,
    input.organizationId,
    `enrollment-price:${input.idempotencyKey}`
  );

  const priorEvent = await findOutboxEvent(tx, {
    organizationId: input.organizationId,
    eventName: "enrollment.price_assigned",
    idempotencyKey: input.idempotencyKey,
  });
  if (priorEvent) {
    assertIdempotencyPayload(priorEvent.payload, {
      enrollmentId: input.enrollmentId,
      pricePlanId: input.pricePlanId,
      startsOn: input.startsOn,
    });
    const assignmentId = priorEvent.payload.assignmentId;
    if (typeof assignmentId !== "string") {
      throw new OperationalError(
        "IDEMPOTENCY_CONFLICT",
        "Asignación de tarifa previa inválida",
        409
      );
    }
    const [prior] = await tx
      .select()
      .from(enrollmentPriceAssignments)
      .where(
        and(
          eq(enrollmentPriceAssignments.organizationId, input.organizationId),
          eq(enrollmentPriceAssignments.id, assignmentId)
        )
      )
      .limit(1);
    if (!prior) {
      throw new OperationalError(
        "IDEMPOTENCY_CONFLICT",
        "Asignación de tarifa previa no encontrada",
        409
      );
    }
    await assertOperationalAccess(tx, {
      organizationId: input.organizationId,
      locationId: prior.locationId,
      actor: input.actor,
      allowedRoles: priceAssignmentRoles,
    });
    return prior;
  }

  await tx.execute(sql`
    select id from zaltyko.enrollments
    where organization_id = ${input.organizationId}::uuid
      and location_id = ${input.locationId}::uuid
      and id = ${input.enrollmentId}::uuid
    for update
  `);

  const [enrollment] = await tx
    .select()
    .from(enrollments)
    .where(
      and(
        eq(enrollments.organizationId, input.organizationId),
        eq(enrollments.locationId, input.locationId),
        eq(enrollments.id, input.enrollmentId)
      )
    )
    .limit(1);
  if (!enrollment) {
    throw new OperationalError("NOT_FOUND", "Inscripción no encontrada", 404);
  }
  if (input.startsOn < enrollment.startsOn) {
    throw new OperationalError(
      "INVALID_DATE_RANGE",
      "La tarifa no puede empezar antes de la inscripción.",
      422
    );
  }

  await assertOperationalAccess(tx, {
    organizationId: input.organizationId,
    locationId: enrollment.locationId,
    actor: input.actor,
    intent: "write",
    allowedRoles: priceAssignmentRoles,
  });

  const plan: AssignedPrice | undefined = input.copyFromAssignmentId
    ? await loadOwnFee(tx, {
        organizationId: input.organizationId,
        locationId: input.locationId,
        athleteId: enrollment.athleteId,
        pricePlanId: input.pricePlanId,
        assignmentId: input.copyFromAssignmentId,
      })
    : (
        await tx
          .select()
          .from(pricePlans)
          .where(
            and(
              eq(pricePlans.organizationId, input.organizationId),
              eq(pricePlans.id, input.pricePlanId),
              eq(pricePlans.isActive, true),
              eq(pricePlans.cadence, "monthly")
            )
          )
          .limit(1)
      )[0];
  if (!plan) {
    throw new OperationalError(
      "PRICE_PLAN_NOT_AVAILABLE",
      "Elige una tarifa mensual activa de esta academia.",
      422
    );
  }

  const [openAssignment] = await tx
    .select()
    .from(enrollmentPriceAssignments)
    .where(
      and(
        eq(enrollmentPriceAssignments.organizationId, input.organizationId),
        eq(enrollmentPriceAssignments.enrollmentId, input.enrollmentId),
        isNull(enrollmentPriceAssignments.endsOn)
      )
    )
    .limit(1);

  if (openAssignment?.startsOn === input.startsOn) {
    if (
      openAssignment.pricePlanId === plan.id &&
      openAssignment.unitAmountCents === plan.amountCents &&
      openAssignment.currency === plan.currency
    ) {
      throw new OperationalError(
        "PRICE_ASSIGNMENT_EXISTS",
        "Esta tarifa ya está asignada desde esa fecha.",
        409
      );
    }
    throw new OperationalError(
      "PRICE_ASSIGNMENT_DATE_CONFLICT",
      "La fecha coincide con otra asignación. Elige una fecha posterior.",
      409
    );
  }

  if (openAssignment && input.startsOn <= openAssignment.startsOn) {
    throw new OperationalError(
      "PRICE_ASSIGNMENT_DATE_CONFLICT",
      "La nueva tarifa debe empezar después de la asignación vigente.",
      409
    );
  }

  const [futureAssignment] = await tx
    .select({ id: enrollmentPriceAssignments.id })
    .from(enrollmentPriceAssignments)
    .where(
      and(
        eq(enrollmentPriceAssignments.organizationId, input.organizationId),
        eq(enrollmentPriceAssignments.enrollmentId, input.enrollmentId),
        sql`${enrollmentPriceAssignments.startsOn} >= ${input.startsOn}`
      )
    )
    .limit(1);
  if (futureAssignment) {
    throw new OperationalError(
      "PRICE_ASSIGNMENT_DATE_CONFLICT",
      "Ya existe una tarifa efectiva en esa fecha o después.",
      409
    );
  }

  if (openAssignment) {
    await tx
      .update(enrollmentPriceAssignments)
      .set({ endsOn: previousDate(input.startsOn), updatedAt: new Date() })
      .where(
        and(
          eq(enrollmentPriceAssignments.organizationId, input.organizationId),
          eq(enrollmentPriceAssignments.id, openAssignment.id)
        )
      );
  }

  const [assignment] = await tx
    .insert(enrollmentPriceAssignments)
    .values({
      organizationId: input.organizationId,
      locationId: input.locationId,
      enrollmentId: input.enrollmentId,
      pricePlanId: plan.id,
      unitAmountCents: plan.amountCents,
      currency: plan.currency,
      startsOn: input.startsOn,
    })
    .returning();

  await syncCurrentPricePointer(tx, input);

  await appendOutboxEvent(tx, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    eventName: "enrollment.price_assigned",
    aggregateType: "enrollment",
    aggregateId: input.enrollmentId,
    idempotencyKey: input.idempotencyKey,
    payload: {
      enrollmentId: input.enrollmentId,
      assignmentId: assignment.id,
      pricePlanId: plan.id,
      startsOn: input.startsOn,
      unitAmountCents: plan.amountCents,
      currency: plan.currency,
      ...(input.copyFromAssignmentId ? { copiedFromAssignmentId: input.copyFromAssignmentId } : {}),
    },
  });
  await appendAuditEntry(tx, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    actorUserId: input.actor.userId,
    action: "enrollment.price_assigned",
    targetType: "enrollment",
    targetId: input.enrollmentId,
    idempotencyKey: input.idempotencyKey,
    after: {
      assignmentId: assignment.id,
      pricePlanId: plan.id,
      startsOn: input.startsOn,
      unitAmountCents: plan.amountCents,
      currency: plan.currency,
      ...(input.copyFromAssignmentId ? { copiedFromAssignmentId: input.copyFromAssignmentId } : {}),
    },
  });
  return assignment;
}

export async function assignEnrollmentPrice(input: {
  organizationId: string;
  locationId: string;
  enrollmentId: string;
  pricePlanId: string;
  startsOn: string;
  actor: OperationalActor;
  idempotencyKey: string;
}): Promise<EnrollmentPriceAssignment> {
  return db.transaction((tx) => assignEnrollmentPriceInTransaction(tx, input));
}

export type BulkPrice = {
  enrollmentId: string;
  locationId: string;
  startsOn: string;
  pricePlanId: string;
  amountCents: number;
  currency: string;
  /** Her assignment of that same first day, which no invoice has used: this one takes its place. */
  replaces?: string;
  idempotencyKey: string;
};

/**
 * `assignEnrollmentPriceInTransaction` for many enrollments at once. It leaves
 * the same rows (compared in tests/group-fee-pg.test.ts).
 *
 * The caller holds the organization lock, has authorized the member and checked
 * that each plan is active and monthly, that no price starts before its
 * enrollment, and that no enrollment has another one starting that day or
 * later, save the one it `replaces`. Replacing one an invoice points to fails:
 * its line keeps it (invoice_line_enrollments_price_assignment_fk).
 */
export async function assignPricesInBulk(
  tx: TransactionClient,
  input: { organizationId: string; actor: OperationalActor; prices: readonly BulkPrice[] }
): Promise<void> {
  if (input.prices.length === 0) return;
  const org = sql`${input.organizationId}::uuid`;
  const rows = input.prices.map((item) => ({
    id: randomUUID(),
    enrollment_id: item.enrollmentId,
    location_id: item.locationId,
    starts_on: item.startsOn,
    price_plan_id: item.pricePlanId,
    amount: item.amountCents,
    currency: item.currency,
    replaces: item.replaces ?? null,
    key: item.idempotencyKey,
  }));
  const source = sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as item(
    id uuid, enrollment_id uuid, location_id uuid, starts_on date, price_plan_id uuid, amount bigint, currency text, replaces uuid, key text
  )`;
  const recorded = sql`jsonb_build_object(
    'assignmentId', item.id, 'pricePlanId', item.price_plan_id, 'startsOn', item.starts_on,
    'unitAmountCents', item.amount, 'currency', item.currency
  ) || case when item.replaces is null then '{}'::jsonb else jsonb_build_object('replacedAssignmentId', item.replaces) end`;
  if (rows.some((row) => row.replaces)) {
    await tx.execute(sql`
      delete from zaltyko.enrollment_price_assignments as wrong
      using ${source}
      where wrong.organization_id = ${org} and wrong.enrollment_id = item.enrollment_id and wrong.id = item.replaces
        and wrong.starts_on = item.starts_on and wrong.ends_on is null
    `);
  }
  await tx.execute(sql`
    update zaltyko.enrollment_price_assignments as open
    set ends_on = item.starts_on - 1, updated_at = now()
    from ${source}
    where open.organization_id = ${org} and open.enrollment_id = item.enrollment_id
      and open.ends_on is null and open.starts_on < item.starts_on
  `);
  await tx.execute(sql`
    insert into zaltyko.enrollment_price_assignments
      (id, organization_id, location_id, enrollment_id, price_plan_id, unit_amount_cents, currency, starts_on)
    select item.id, ${org}, item.location_id, item.enrollment_id, item.price_plan_id, item.amount, item.currency, item.starts_on
    from ${source}
  `);
  // The plan in force today at her site: one that starts later is not yet.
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
