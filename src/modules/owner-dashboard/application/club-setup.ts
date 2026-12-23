/**
 * The way from a new account to the first list, read from what the club
 * already has: there is no separate progress to keep, so leaving in the middle
 * and coming back another day goes on from the right step.
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard } from "@/lib/club-ui/design";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { readClubGroups } from "./club-home";
import type { OwnerScope } from "./owner-scope";

export type SetupStep = "lista" | "horario" | "listo";

export interface SetupGroup {
  groupId: string;
  name: string;
  locationId: string;
  memberCount: number;
  look: Leotard;
  /** Today where it trains: its classes start today. */
  today: string;
  /** Its classes. With one already, nothing is asked. */
  classIds: string[];
  /** Gymnasts of the group who are in none of its classes yet: something was left halfway. */
  waiting: number;
}

/** Setting the club up is for who may bring gymnasts in: the owner or the administration, with every site. */
export const canSetUp = ({ member }: OwnerScope) =>
  ["owner", "admin"].includes(member.role) && member.locationScopeMode === "all";

export async function getSetupGroups(scope: OwnerScope) {
  const [{ groups, programs, sites, canDress }, more] = await Promise.all([
    readClubGroups(scope),
    db.execute(sql`
      select academy_group.id::text as "groupId",
             (current_timestamp at time zone site.timezone)::date::text as today,
             coalesce((
               select jsonb_agg(class.id) from zaltyko.class_template_groups as link
               join zaltyko.class_templates as class
                 on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
               where link.organization_id = academy_group.organization_id and link.group_id = academy_group.id
             ), '[]'::jsonb) as "classIds",
             (
               select count(*)::int from zaltyko.group_memberships as member
               join zaltyko.athletes as athlete
                 on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
               where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
                 and member.status = 'active'
                 and not exists (
                   select 1 from zaltyko.enrollments as enrollment
                   join zaltyko.class_template_groups as link
                     on link.organization_id = enrollment.organization_id and link.class_template_id = enrollment.class_template_id
                   where enrollment.organization_id = member.organization_id and enrollment.athlete_id = member.athlete_id
                     and link.group_id = academy_group.id and enrollment.status in ('trial', 'active', 'paused')
                 )
             ) as waiting
      from zaltyko.groups as academy_group
      join zaltyko.locations as site
        on site.organization_id = academy_group.organization_id and site.id = academy_group.location_id
      where academy_group.organization_id = ${scope.organization.id}::uuid and academy_group.status = 'active'
    `),
  ]);
  const facts = new Map(
    (more.rows as Array<Pick<SetupGroup, "groupId" | "today" | "classIds" | "waiting">>).map((row) => [
      row.groupId,
      row,
    ])
  );
  return {
    programs,
    sites,
    canDress,
    groups: groups.flatMap(({ groupId, name, locationId, memberCount, look }): SetupGroup[] => {
      const fact = facts.get(groupId);
      return fact ? [{ ...fact, name, locationId, memberCount, look }] : [];
    }),
  };
}

/** The timetable is made by groups, which has a switch of its own (docs/producto/grupos-y-clases.md). */
export const canSetTimetable = isGroupClassEnrollmentEnabled;

/**
 * What is missing before there can be a first list; null when nothing is, or
 * it is not hers to do. A club that has ever put somebody in a class is
 * running: what it leaves without a timetable is its own choice.
 */
export async function missingSetupStep(scope: OwnerScope): Promise<Exclude<SetupStep, "listo"> | null> {
  if (!canSetUp(scope)) return null;
  const result = await db.execute(sql`
    select exists (select 1 from zaltyko.athletes where organization_id = ${scope.organization.id}::uuid) as people,
           exists (select 1 from zaltyko.group_memberships as member
                   where member.organization_id = ${scope.organization.id}::uuid and member.status = 'active') as groups,
           exists (select 1 from zaltyko.enrollments where organization_id = ${scope.organization.id}::uuid) as running
  `);
  const { people, groups, running } = result.rows[0] as { people: boolean; groups: boolean; running: boolean };
  if (running) return null;
  if (!people) return "lista";
  return groups && canSetTimetable() ? "horario" : null;
}

export interface SetupResult {
  gymnasts: number;
  groups: number;
  /** Groups without a timetable yet. */
  without: string[];
  /** The first class still to come, with the clock of its site. */
  first: { groupName: string; look: Leotard | null; day: string; hour: string; today: boolean } | null;
}

export async function getSetupResult(scope: OwnerScope): Promise<SetupResult> {
  const organizationId = scope.organization.id;
  const [counts, first, looks] = await Promise.all([
    db.execute(sql`
      select (select count(*)::int from zaltyko.athletes where organization_id = ${organizationId}::uuid and is_active) as gymnasts,
             (select count(*)::int from zaltyko.groups where organization_id = ${organizationId}::uuid and status = 'active') as groups,
             coalesce((
               select jsonb_agg(academy_group.name order by lower(academy_group.name)) from zaltyko.groups as academy_group
               where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
                 and not exists (
                   select 1 from zaltyko.class_template_groups as link
                   join zaltyko.class_templates as class
                     on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
                   where link.organization_id = academy_group.organization_id and link.group_id = academy_group.id
                 )
             ), '[]'::jsonb) as without
    `),
    db.execute(sql`
      select coalesce(academy_group.name, class.name) as "groupName", academy_group.id::text as "groupId",
             (session.starts_at at time zone site.timezone)::date::text as day,
             to_char(session.starts_at at time zone site.timezone, 'HH24:MI') as hour,
             (session.starts_at at time zone site.timezone)::date = (current_timestamp at time zone site.timezone)::date as today
      from zaltyko.sessions as session
      join zaltyko.class_templates as class
        on class.organization_id = session.organization_id and class.id = session.class_template_id
      join zaltyko.locations as site on site.organization_id = session.organization_id and site.id = session.location_id
      left join zaltyko.class_template_groups as link
        on link.organization_id = class.organization_id and link.class_template_id = class.id
      left join zaltyko.groups as academy_group
        on academy_group.organization_id = link.organization_id and academy_group.id = link.group_id
      where session.organization_id = ${organizationId}::uuid and session.status = 'scheduled' and session.ends_at > now()
      order by session.starts_at, session.id limit 1
    `),
    getAcademyLooks(organizationId),
  ]);
  const row = first.rows[0] as unknown as
    (Omit<NonNullable<SetupResult["first"]>, "look"> & { groupId: string | null }) | undefined;
  const { gymnasts, groups, without } = counts.rows[0] as Pick<SetupResult, "gymnasts" | "groups" | "without">;
  return {
    gymnasts,
    groups,
    without,
    first: row
      ? {
          groupName: row.groupName,
          look: (row.groupId && looks.get(row.groupId)) || null,
          day: row.day,
          hour: row.hour,
          today: row.today,
        }
      : null,
  };
}
