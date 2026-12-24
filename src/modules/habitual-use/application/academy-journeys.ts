import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";

import { USAGE_TIMEZONE } from "./usage-events";

/** Newest clubs first; the view is read by a person, not a warehouse. */
export const JOURNEY_LIMIT = 200;

export interface AcademyJourney {
  organizationId: string;
  name: string;
  countryCode: string;
  createdAt: Date;
  athletes: number;
  classes: number;
  /** Classes whose list was taken: ever, and in the last seven days. */
  lists: number;
  listsLast7Days: number;
  /** Different weeks with at least one list: two or more is a habit starting. */
  weeksWithLists: number;
  coaches: number;
  families: number;
}

/**
 * How far each club has got, read from the club's own records: no trackers and
 * no personal data. Suspended and closed clubs are left out.
 */
export async function loadAcademyJourneys(
  client: DatabaseClient = db,
  since: Date | null = null
): Promise<AcademyJourney[]> {
  const result = await client.execute(sql`
    select o.id::text as organization_id, o.name, o.country_code, o.created_at,
      (select count(*) from zaltyko.athletes a where a.organization_id = o.id and a.is_active)::int as athletes,
      (select count(*) from zaltyko.class_templates c where c.organization_id = o.id and c.status = 'active')::int as classes,
      lists.total::int as lists, lists.last_7_days::int as lists_last_7_days, lists.weeks::int as weeks_with_lists,
      (select count(*) from zaltyko.organization_members m
        where m.organization_id = o.id and m.status = 'active' and m.role = 'coach')::int as coaches,
      (select count(*) from zaltyko.guardians g
        where g.organization_id = o.id and g.is_active and g.auth_user_id is not null)::int as families
    from zaltyko.organizations o
    cross join lateral (
      select count(*) as total,
        count(*) filter (where s.starts_at > now() - interval '7 days') as last_7_days,
        count(distinct date_trunc('week', s.starts_at at time zone ${USAGE_TIMEZONE}::text)) as weeks
      from zaltyko.sessions s
      where s.organization_id = o.id
        and exists (select 1 from zaltyko.attendance_records r
          where r.organization_id = s.organization_id and r.session_id = s.id and r.recorded_by_member_id is not null)
    ) lists
    where o.status in ('trial', 'active')
      and (${since?.toISOString() ?? null}::timestamptz is null or o.created_at >= ${since?.toISOString() ?? null}::timestamptz)
    order by o.created_at desc, o.id
    limit ${JOURNEY_LIMIT}::int
  `);
  return (result.rows as unknown as Array<Record<string, string | number | Date>>).map((row) => ({
    organizationId: String(row.organization_id),
    name: String(row.name),
    countryCode: String(row.country_code),
    createdAt: new Date(row.created_at),
    athletes: Number(row.athletes),
    classes: Number(row.classes),
    lists: Number(row.lists),
    listsLast7Days: Number(row.lists_last_7_days),
    weeksWithLists: Number(row.weeks_with_lists),
    coaches: Number(row.coaches),
    families: Number(row.families),
  }));
}

/** Accounts that belong to no club, old or new: they signed up and stopped there. */
export async function countAccountsWithoutClub(client: DatabaseClient, since: Date): Promise<number> {
  const result = await client.execute(sql`
    select count(*)::int as total
    from auth.users u
    where u.created_at >= ${since.toISOString()}::timestamptz
      and not exists (select 1 from zaltyko.organization_members m where m.user_id = u.id)
      and not exists (select 1 from zaltyko.guardians g where g.auth_user_id = u.id)
      and not exists (select 1 from public.memberships m where m.user_id = u.id)
  `);
  return Number((result.rows[0] as { total: number } | undefined)?.total ?? 0);
}

/** The step where a club is, in the words of `/super-admin/uso`. */
export function journeyStep(journey: AcademyJourney): string {
  if (journey.weeksWithLists >= 2) return journey.listsLast7Days > 0 ? "Pasa lista cada semana" : "Ha dejado de pasar lista";
  if (journey.lists > 0) return "Primera lista hecha";
  if (journey.athletes === 0) return "Sin gimnastas";
  if (journey.classes === 0) return "Sin horario";
  return "Le falta la primera lista";
}
