import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";

import type { seedAcademy } from "./group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

export async function family(academy: Academy, athleteIds: string[], tutor: { name: string; email: string; phone: string }) {
  const org = academy.organizationId;
  const [familyId, personId, guardianId, payerId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${familyId}::uuid, ${org}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.people (id, organization_id, given_name, family_name)
    values (${personId}::uuid, ${org}::uuid, ${tutor.name}, 'Tutora')`);
  await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardianId}::uuid, ${org}::uuid, ${personId}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship)
    values (${org}::uuid, ${familyId}::uuid, ${guardianId}::uuid, 'parent')`);
  await db.execute(sql`
    insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
    values (${org}::uuid, ${guardianId}::uuid, 'email', ${tutor.email}, ${tutor.email}, true),
           (${org}::uuid, ${guardianId}::uuid, 'phone', ${tutor.phone}, ${tutor.phone}, true)`);
  await db.execute(sql`
    insert into zaltyko.family_payers (id, organization_id, family_id, guardian_id, is_primary, starts_on)
    values (${payerId}::uuid, ${org}::uuid, ${familyId}::uuid, ${guardianId}::uuid, true, '2026-09-01')`);
  for (const athleteId of athleteIds) {
    await db.execute(sql`
      insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on)
      values (${org}::uuid, ${familyId}::uuid, ${athleteId}::uuid, 'parent', '2026-09-01')`);
  }
  return { familyId, payerId };
}

/** One invoice with one charge, partly paid when `paidCents` is given. */
export async function charge(
  academy: Academy,
  input: {
    family: { familyId: string; payerId: string };
    athleteId: string;
    reference: string;
    cents: number;
    dueOn: string;
    paidCents?: number;
    currency?: string;
    locationId?: string;
    invoiceStatus?: string;
    /** First day of the month it is for. */
    period?: string;
  }
) {
  const org = academy.organizationId;
  const [invoiceId, lineId, chargeId, planId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const site = input.locationId ?? academy.locationIds[0]!;
  const currency = input.currency ?? "EUR";
  const period = input.period ?? "2026-12-01";
  const due = `${input.dueOn}T10:00:00Z`;
  await db.execute(sql`
    insert into zaltyko.invoices (id, organization_id, location_id, family_id, family_payer_id, reference, status, currency,
      total_amount_cents, issued_at, due_at, idempotency_key)
    values (${invoiceId}::uuid, ${org}::uuid, ${site}::uuid, ${input.family.familyId}::uuid, ${input.family.payerId}::uuid,
      ${input.reference}, ${input.invoiceStatus ?? "issued"}, ${currency}, ${input.cents}, now(), ${due}::timestamptz, ${`ci-${invoiceId}`})`);
  await db.execute(sql`
    insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence)
    values (${planId}::uuid, ${org}::uuid, 'Mensual', ${input.cents}, ${currency}, 'monthly')`);
  await db.execute(sql`
    insert into zaltyko.invoice_lines (id, organization_id, invoice_id, price_plan_id, line_type, quantity, unit_amount_cents, amount_cents,
      currency, service_period_start, service_period_end, location_id, athlete_id)
    values (${lineId}::uuid, ${org}::uuid, ${invoiceId}::uuid, ${planId}::uuid, 'monthly_fee', 1, ${input.cents}, ${input.cents},
      ${currency}, ${period}, (${period}::date + interval '1 month - 1 day')::date, ${site}::uuid, ${input.athleteId}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.charges (id, organization_id, location_id, invoice_id, invoice_line_id, family_id, family_payer_id,
      status, amount_cents, currency, due_at, service_period_start, service_period_end, idempotency_key)
    values (${chargeId}::uuid, ${org}::uuid, ${site}::uuid, ${invoiceId}::uuid, ${lineId}::uuid, ${input.family.familyId}::uuid,
      ${input.family.payerId}::uuid, ${input.paidCents ? (input.paidCents === input.cents ? "paid" : "partially_paid") : "due"}, ${input.cents}, ${currency},
      ${due}::timestamptz, ${period}, (${period}::date + interval '1 month - 1 day')::date, ${`ci-${chargeId}`})`);
  if (input.paidCents) {
    const paymentId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.payments (id, organization_id, location_id, family_id, status, amount_cents, currency, received_at,
        idempotency_key, source, manual_method, recorded_by_user_id)
      values (${paymentId}::uuid, ${org}::uuid, ${site}::uuid, ${input.family.familyId}::uuid, 'succeeded', ${input.paidCents},
        ${currency}, now(), ${`ci-${paymentId}`}, 'manual', 'cash', ${academy.owner.userId}::uuid)`);
    await db.execute(sql`
      insert into zaltyko.payment_allocations (organization_id, payment_id, charge_id, amount_cents, currency, allocated_at, idempotency_key)
      values (${org}::uuid, ${paymentId}::uuid, ${chargeId}::uuid, ${input.paidCents}, ${currency}, now(), ${`ci-alloc-${paymentId}`})`);
  }
  return chargeId;
}
