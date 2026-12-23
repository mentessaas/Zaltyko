import { sql } from "drizzle-orm";

import { db } from "@/db";
import { resolveLeotards, type GroupLook, type Leotard } from "@/lib/club-ui/design";
import { readSessionRosters } from "@/modules/attendance/application/owner-today-attendance";
import { getSessionCoachSummaries } from "@/modules/coach-assignment/application/coach-assignment-service";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { leotard } from "@/modules/owner-directory/application/access";

/** More classes than any club gives in one day. */
const DAY_LIMIT = 200;

export type AttendanceMark = "present" | "absent" | "excused" | "late";

export interface ClubGymnast {
  /** The enrollment: what a mark is recorded on. */
  id: string;
  name: string;
  trial: boolean;
  mark: AttendanceMark | null;
  recordedAt: string | null;
}

export interface ClubClass {
  id: string;
  /** False for a class of another day, opened on its own. */
  today: boolean;
  cancelled: boolean;
  /** The group when the class has exactly one; otherwise the class. */
  name: string;
  look: Leotard;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationId: string;
  /** Where it is: the room, the site, or both when the club has several sites. */
  place: string;
  coachNames: string[];
  gymnasts: ClubGymnast[];
}

/**
 * The classes of today at every site the member may see, with who is in each
 * one and what is already marked. `sessionIds` adds classes of other days; one
 * outside the member's sites is left out, as if it did not exist.
 */
export async function getClubDay(input: { scope: OwnerScope; sessionIds?: readonly string[] }): Promise<ClubClass[]> {
  const { scope } = input;
  const organizationId = scope.organization.id;
  const locationIds = scope.locations.map((location) => location.id);
  if (locationIds.length === 0) return [];

  const result = await db.execute(sql`
    select * from (
      select
        s.id::text as id,
        (s.starts_at at time zone l.timezone)::date = (now() at time zone l.timezone)::date as today,
        s.status = 'cancelled' as cancelled,
        to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as starts_at,
        to_char(s.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ends_at,
        l.timezone, l.id::text as location_id, l.name as location_name,
        space.name as space_name,
        ct.id::text as class_id, ct.name as class_name,
        (
          select jsonb_agg(jsonb_build_object('id', academy_group.id, 'name', academy_group.name) order by academy_group.name, academy_group.id)
          from zaltyko.class_template_groups link
          join zaltyko.groups academy_group
            on academy_group.organization_id = link.organization_id
           and academy_group.id = link.group_id
           and academy_group.status = 'active'
          where link.organization_id = s.organization_id
            and link.class_template_id = s.class_template_id
        ) as groups
      from zaltyko.sessions s
      join zaltyko.locations l
        on l.organization_id = s.organization_id and l.id = s.location_id
      join zaltyko.class_templates ct
        on ct.organization_id = s.organization_id and ct.id = s.class_template_id
      left join zaltyko.spaces space
        on space.organization_id = s.organization_id and space.id = coalesce(s.space_id, ct.default_space_id)
      where s.organization_id = ${organizationId}::uuid
        and s.location_id = any(${sqlUuidArray(locationIds)})
        and (
          s.id = any(${sqlUuidArray([...(input.sessionIds ?? [])])})
          or s.starts_at between now() - interval '2 days' and now() + interval '2 days'
        )
    ) class
    where class.today or class.id::uuid = any(${sqlUuidArray([...(input.sessionIds ?? [])])})
    order by class.today asc, class.starts_at asc, class.id asc
    limit ${DAY_LIMIT}
  `);
  const rows = result.rows as unknown as Array<{
    id: string;
    today: boolean;
    cancelled: boolean;
    starts_at: string;
    ends_at: string;
    timezone: string;
    location_id: string;
    location_name: string;
    space_name: string | null;
    class_id: string;
    class_name: string;
    groups: Array<{ id: string; name: string }> | null;
  }>;
  if (rows.length === 0) return [];

  const sessionIds = rows.map((row) => row.id);
  const [roster, looks, coaches] = await Promise.all([
    readSessionRosters(organizationId, sessionIds),
    academyLooks(organizationId),
    getSessionCoachSummaries(db, { organizationId, viewerMemberId: scope.member.id, sessionIds }),
  ]);

  const gymnasts = new Map<string, ClubGymnast[]>(sessionIds.map((id) => [id, []]));
  for (const row of roster) {
    gymnasts.get(row.session_id)?.push({
      id: row.enrollment_id,
      name: `${row.given_name} ${row.family_name}`.trim(),
      trial: row.is_trial,
      mark: row.status as AttendanceMark | null,
      recordedAt: row.status && row.recorded_at ? new Date(row.recorded_at).toISOString() : null,
    });
  }

  // By the name on the rack, which starts with the first name.
  for (const names of gymnasts.values()) names.sort((one, other) => one.name.localeCompare(other.name, "es"));

  const severalSites = locationIds.length > 1;
  return rows.flatMap((row) => {
    const group = row.groups?.length === 1 ? row.groups[0]! : null;
    // The leotard of the first group when the class joins several.
    const look = looks.get(row.groups?.[0]?.id ?? row.class_id) ?? looks.get(row.class_id);
    if (!look) return [];
    return {
      id: row.id,
      today: row.today,
      cancelled: row.cancelled,
      name: group?.name ?? row.class_name,
      look,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      timezone: row.timezone,
      locationId: row.location_id,
      place: row.space_name
        ? severalSites
          ? `${row.location_name}, ${row.space_name}`
          : row.space_name
        : row.location_name,
      coachNames: coaches?.get(row.id.toLowerCase())?.coachNames ?? [],
      gymnasts: gymnasts.get(row.id) ?? [],
    };
  });
}

/**
 * The leotard of every group of the academy, and of every class, which is what
 * a club has until it joins its classes to groups. Always the whole academy, in
 * creation order, so that a coach and the owner see the same ones.
 */
async function academyLooks(organizationId: string): Promise<Map<string, Leotard>> {
  const result = await db.execute(sql`
    select look.id, look.leotard, look.variant from (
      select 0 as kind, academy_group.id::text as id, academy_group.created_at,
        ${leotard(sql.raw("academy_group"))} as leotard, profile.discipline_key as variant
      from zaltyko.groups academy_group
      left join zaltyko.programs program
        on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
      union all
      select 1, ct.id::text, ct.created_at, '{}'::jsonb, profile.discipline_key
      from zaltyko.class_templates ct
      left join zaltyko.programs program
        on program.organization_id = ct.organization_id and program.id = ct.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      where ct.organization_id = ${organizationId}::uuid
    ) look
    order by look.kind, look.created_at, look.id
  `);
  const rows = result.rows as unknown as Array<{
    id: string;
    leotard: { color?: string | null; cut?: string | null };
    variant: string | null;
  }>;
  return resolveLeotards(
    rows.map((row): GroupLook => ({ id: row.id, color: row.leotard.color, cut: row.leotard.cut, variant: row.variant }))
  );
}
