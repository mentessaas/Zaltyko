import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getMonthlyInvoiceOptions, issueMonthlyInvoice } from "@/modules/billing/application/monthly-invoice-service";
import { assignEnrollmentPrice } from "@/modules/enrollments/application/enrollment-price-service";

import { commandKey, type seedAcademy } from "./group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** Fees, families and monthly invoices of a synthetic academy. Everything starts on 2026-09-01 unless said. */
export function fees(academy: Academy, locationId = academy.locationIds[0]!) {
  const org = sql`${academy.organizationId}::uuid`;
  const since = "2026-09-01";

  const plan = async (name: string, cents: number, classIds: string[], from = since) => {
    const id = randomUUID();
    await db.execute(sql`
      insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence)
      values (${id}::uuid, ${org}, ${name}, ${cents}, 'EUR', 'monthly')
    `);
    for (const classId of classIds) {
      await db.execute(sql`
        insert into zaltyko.price_plan_class_template_coverage
          (organization_id, location_id, price_plan_id, class_template_id, starts_on)
        values (${org}, ${locationId}::uuid, ${id}::uuid, ${classId}::uuid, ${from})
      `);
    }
    return id;
  };

  const enroll = async (athleteId: string, classId: string, options: { from?: string; to?: string | null; status?: string } = {}) =>
    String(
      (
        await db.execute(sql`
          insert into zaltyko.enrollments
            (organization_id, location_id, athlete_id, class_template_id, status, starts_on, ends_on, source)
          values (${org}, ${locationId}::uuid, ${athleteId}::uuid, ${classId}::uuid, ${options.status ?? "active"},
            ${options.from ?? since}, ${options.to ?? null}, 'owner')
          returning id::text as id
        `)
      ).rows[0]!.id
    );

  const pay = (enrollmentId: string, pricePlanId: string, startsOn = since) =>
    assignEnrollmentPrice({
      organizationId: academy.organizationId,
      locationId,
      enrollmentId,
      pricePlanId,
      startsOn,
      actor: academy.owner,
      idempotencyKey: commandKey(),
    });

  /** One family with an adult who pays, and these gymnasts. */
  const family = async (athleteIds: string[], from = since) => {
    const [familyId, personId, guardianId, familyPayerId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${familyId}::uuid, ${org})`);
    await db.execute(sql`
      insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${personId}::uuid, ${org}, 'Marta', 'Paga')
    `);
    await db.execute(sql`
      insert into zaltyko.guardians (id, organization_id, person_id) values (${guardianId}::uuid, ${org}, ${personId}::uuid)
    `);
    await db.execute(sql`
      insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship)
      values (${org}, ${familyId}::uuid, ${guardianId}::uuid, 'parent')
    `);
    await db.execute(sql`
      insert into zaltyko.family_payers (id, organization_id, family_id, guardian_id, is_primary, starts_on)
      values (${familyPayerId}::uuid, ${org}, ${familyId}::uuid, ${guardianId}::uuid, true, ${since})
    `);
    for (const athleteId of athleteIds) await addToFamily(familyId, athleteId, from);
    return { familyId, familyPayerId };
  };
  const addToFamily = async (familyId: string, athleteId: string, from = since) => {
    await db.execute(sql`
      insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on)
      values (${org}, ${familyId}::uuid, ${athleteId}::uuid, 'parent', ${from})
    `);
  };

  const assignments = async (athleteId: string) =>
    (
      await db.execute(sql`
        select enrollment.class_template_id::text as "classTemplateId", fee.price_plan_id::text as "pricePlanId",
               fee.unit_amount_cents::int as "amountCents", fee.starts_on::text as "startsOn"
        from zaltyko.enrollment_price_assignments as fee
        join zaltyko.enrollments as enrollment
          on enrollment.organization_id = fee.organization_id and enrollment.id = fee.enrollment_id
        where fee.organization_id = ${org} and enrollment.athlete_id = ${athleteId}::uuid
        order by enrollment.created_at, enrollment.id
      `)
    ).rows as Array<{ classTemplateId: string; pricePlanId: string; amountCents: number; startsOn: string }>;

  const quote = async (familyId: string, servicePeriod: string) => {
    const options = await getMonthlyInvoiceOptions({
      actor: academy.owner,
      organizationId: academy.organizationId,
      locationId,
      servicePeriod,
    });
    return options.families.find((item) => item.familyId === familyId)!;
  };

  const issue = async (
    payer: { familyId: string; familyPayerId: string },
    servicePeriod: string,
    overrides: { quoteHash?: string; idempotencyKey?: string } = {}
  ) =>
    issueMonthlyInvoice({
      ...payer,
      actor: academy.owner,
      organizationId: academy.organizationId,
      locationId,
      servicePeriod,
      dueDate: `${servicePeriod}-28`,
      quoteHash: overrides.quoteHash ?? (await quote(payer.familyId, servicePeriod)).quoteHash!,
      idempotencyKey: overrides.idempotencyKey ?? commandKey(),
    });

  return { plan, enroll, pay, family, addToFamily, assignments, quote, issue };
}
