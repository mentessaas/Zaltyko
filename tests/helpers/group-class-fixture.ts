import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";

import { assertDisposablePostgres } from "./disposable-postgres";

export type Actor = { userId: string; memberId: string };

/** Synthetic academy for the group-and-class suites. Every row belongs to a new organization. */
export async function seedAcademy(label: string, sites = 1) {
  assertDisposablePostgres();
  const organizationId = randomUUID();
  await db.execute(sql`
    insert into zaltyko.organizations (id, name, status)
    values (${organizationId}::uuid, ${`CI group classes ${label}`}, 'active')
  `);
  const locationIds: string[] = [];
  for (let index = 0; index < sites; index += 1) {
    const id = randomUUID();
    locationIds.push(id);
    await db.execute(sql`
      insert into zaltyko.locations (id, organization_id, code, name, timezone, is_active)
      values (${id}::uuid, ${organizationId}::uuid, ${`ci-gc-${index}-${id.slice(0, 8)}`},
        ${`Sede ${index + 1}`}, 'Europe/Madrid', true)
    `);
  }
  const today = String(
    (await db.execute(sql`select (current_timestamp at time zone 'Europe/Madrid')::date::text as today`)).rows[0]!.today
  );

  const member = async (role: string, scopeLocationId?: string): Promise<Actor> => {
    const userId = randomUUID();
    const memberId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`ci-gc-${userId}@example.invalid`})`);
    await db.execute(sql`
      insert into zaltyko.organization_members (id, organization_id, user_id, role, status, location_scope_mode)
      values (${memberId}::uuid, ${organizationId}::uuid, ${userId}::uuid, ${role}, 'active',
        ${scopeLocationId ? "selected" : "all"})
    `);
    if (scopeLocationId) {
      await db.execute(sql`
        insert into zaltyko.member_location_scopes (organization_id, member_id, location_id)
        values (${organizationId}::uuid, ${memberId}::uuid, ${scopeLocationId}::uuid)
      `);
    }
    return { userId, memberId };
  };

  const group = async (name: string, options: { locationId?: string; capacity?: number | null } = {}) => {
    const id = randomUUID();
    await db.execute(sql`
      insert into zaltyko.groups (id, organization_id, location_id, name, capacity, status)
      values (${id}::uuid, ${organizationId}::uuid, ${options.locationId ?? locationIds[0]}::uuid, ${name},
        ${options.capacity ?? null}, 'active')
    `);
    return id;
  };

  const classTemplate = async (
    name: string,
    options: { locationId?: string; capacity?: number; from?: string; to?: string | null; status?: string } = {}
  ) => {
    const id = randomUUID();
    await db.execute(sql`
      insert into zaltyko.class_templates
        (id, organization_id, location_id, name, capacity, status, effective_from, effective_to)
      values (${id}::uuid, ${organizationId}::uuid, ${options.locationId ?? locationIds[0]}::uuid, ${name},
        ${options.capacity ?? 12}, ${options.status ?? "active"}, ${options.from ?? "2026-09-01"}, ${options.to ?? null})
    `);
    return id;
  };

  const athlete = async (givenName: string, familyName = "Prueba") => {
    const personId = randomUUID();
    const id = randomUUID();
    await db.execute(sql`
      insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${personId}::uuid, ${organizationId}::uuid, ${givenName}, ${familyName})
    `);
    await db.execute(sql`
      insert into zaltyko.athletes (id, organization_id, person_id)
      values (${id}::uuid, ${organizationId}::uuid, ${personId}::uuid)
    `);
    return id;
  };

  /** Member of a group from before the group had classes. */
  const existingMembership = async (groupId: string, athleteId: string, startsOn = "2026-09-01", status = "active") => {
    const id = randomUUID();
    await db.execute(sql`
      insert into zaltyko.group_memberships (id, organization_id, group_id, athlete_id, status, starts_on)
      values (${id}::uuid, ${organizationId}::uuid, ${groupId}::uuid, ${athleteId}::uuid, ${status}, ${startsOn})
    `);
    return id;
  };

  const link = async (groupId: string, classTemplateId: string) => {
    await db.execute(sql`
      insert into zaltyko.class_template_groups (organization_id, group_id, class_template_id)
      values (${organizationId}::uuid, ${groupId}::uuid, ${classTemplateId}::uuid)
    `);
  };

  /** Open enrollment that already has a monthly fee. */
  const pricedEnrollment = async (athleteId: string, classTemplateId: string, locationId = locationIds[0]) => {
    const planId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence)
      values (${planId}::uuid, ${organizationId}::uuid, 'Cuota', 4500, 'EUR', 'monthly')
    `);
    await db.execute(sql`
      insert into zaltyko.enrollments
        (organization_id, location_id, athlete_id, class_template_id, price_plan_id, status, starts_on, source)
      values (${organizationId}::uuid, ${locationId}::uuid, ${athleteId}::uuid, ${classTemplateId}::uuid,
        ${planId}::uuid, 'active', '2026-09-01', 'owner')
    `);
  };

  const enrollments = async () =>
    (
      await db.execute(sql`
        select id::text, athlete_id::text as "athleteId", class_template_id::text as "classTemplateId",
               status::text, starts_on::text as "startsOn", source, price_plan_id::text as "pricePlanId"
        from zaltyko.enrollments where organization_id = ${organizationId}::uuid order by created_at, id
      `)
    ).rows as Array<{
      id: string;
      athleteId: string;
      classTemplateId: string;
      status: string;
      startsOn: string;
      source: string;
      pricePlanId: string | null;
    }>;

  /** Rows of every table a join may write: equal counts mean nothing was written. */
  const counts = async () =>
    (
      await db.execute(sql`
        select
          (select count(*)::int from zaltyko.athletes where organization_id = ${organizationId}::uuid) as athletes,
          (select count(*)::int from zaltyko.group_memberships where organization_id = ${organizationId}::uuid) as memberships,
          (select count(*)::int from zaltyko.enrollments where organization_id = ${organizationId}::uuid) as enrollments,
          (select count(*)::int from zaltyko.enrollment_status_history where organization_id = ${organizationId}::uuid) as history,
          (select count(*)::int from zaltyko.class_template_groups where organization_id = ${organizationId}::uuid) as links,
          (select count(*)::int from zaltyko.outbox_events where organization_id = ${organizationId}::uuid) as events,
          (select count(*)::int from zaltyko.audit_log where organization_id = ${organizationId}::uuid) as audit
      `)
    ).rows[0] as Record<string, number>;

  return {
    organizationId,
    locationIds,
    today,
    owner: await member("owner"),
    member,
    group,
    classTemplate,
    athlete,
    existingMembership,
    link,
    pricedEnrollment,
    enrollments,
    counts,
  };
}

export const commandKey = () => `ci-group-class-${randomUUID()}`;

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
