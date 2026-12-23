import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard as ClubLeotard } from "@/lib/club-ui/design";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import {
  type AttendanceStatus,
  directoryAccess,
  type DirectoryAccess,
  displayName,
  folded,
  inSites,
  type Leotard,
  leotard,
  matchesAll,
  searchableName,
  searchTerms,
  visibleAthlete,
} from "./access";
import { getAcademyLooks } from "./looks";
import { pendingFeesByFamily } from "./pending-fees";

/** Marks shown next to each gymnast. */
const RECENT_MARKS = 8;

export type AthleteListInput = {
  q?: string;
  /** A group, or `none` for gymnasts with no open group. */
  groupId?: string;
  status: "active" | "archived";
  page: number;
  pageSize: number;
};

export type AthleteListItem = {
  athleteId: string;
  name: string;
  givenName: string;
  familyName: string;
  /** Absent for a coach. */
  dateOfBirth?: string | null;
  isActive: boolean;
  groups: Array<{
    groupId: string;
    name: string;
    locationId: string;
    status: "pending" | "active" | "paused";
    leotard: Leotard;
  }>;
  /** Who answers for her. Absent when the member may not see families; null when nobody does yet. */
  adults?: string | null;
  /** Her own fees past their date; the record has the whole family. Absent when the member may not see money; null when it is nothing. */
  overdue?: Array<{ currency: string; cents: number }> | null;
  /** Attendance lists she appears in. 0 means nobody can take her attendance. */
  classCount: number;
  /** Her last eight marks, newest first. Empty when nobody has taken her attendance. */
  recentAttendance: Array<{ startsAt: string; status: AttendanceStatus }>;
};

export type AthleteList = {
  items: AthleteListItem[];
  total: number;
  page: number;
  pageSize: number;
  /** For the group filter. */
  groups: Array<{
    groupId: string;
    name: string;
    locationId: string;
    memberCount: number;
    leotard: Leotard;
    /** What to paint: the stored leotard or the proposed one. */
    look: ClubLeotard | null;
  }>;
  /** Active gymnasts with no open group. Zero for who works at one site: they would not see them. */
  withoutGroup: number;
};

const PERSON = sql.raw("person");

/** Every gymnast the member may see, by the name shown. */
export async function listAthletes(scope: OwnerScope, input: AthleteListInput): Promise<AthleteList> {
  const access = directoryAccess(scope);
  const org = sql`${access.organizationId}::uuid`;
  const openMembership = sql`
    select 1 from zaltyko.group_memberships as member
    where member.organization_id = athlete.organization_id
      and member.athlete_id = athlete.id
      and member.status in ('pending', 'active', 'paused')`;
  const terms = searchTerms(input.q ?? "");
  // Also by the name of an adult of her family, for who may see families.
  const byFamily =
    access.canSeeFamily && terms.length > 0
      ? sql`or exists (
        select 1 from zaltyko.family_members as relative
        join zaltyko.family_guardians as link
          on link.organization_id = relative.organization_id and link.family_id = relative.family_id and link.is_active
        join zaltyko.guardians as guardian
          on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
        join zaltyko.people as adult
          on adult.organization_id = guardian.organization_id and adult.id = guardian.person_id
        where relative.organization_id = athlete.organization_id and relative.athlete_id = athlete.id
          and (relative.ends_on is null or relative.ends_on >= current_date)
          and ${matchesAll(searchableName(sql.raw("adult")), terms)}
      )`
      : sql``;
  const groupFilter =
    input.groupId === undefined
      ? sql``
      : input.groupId === "none"
        ? sql`and not exists (${openMembership})`
        : sql`and exists (${openMembership} and member.group_id in (
            select chosen.id from zaltyko.groups as chosen
            where chosen.organization_id = ${org} and chosen.id = ${input.groupId}::uuid
              and ${inSites(access, sql`chosen.location_id`)}
          ))`;

  const [page, groups, looks] = await Promise.all([
    db.execute(sql`
      with matching as (
        select athlete.id, athlete.organization_id, athlete.is_active, person.given_name, person.family_name,
               person.date_of_birth, ${displayName(PERSON)} as display_name,
               ${folded(displayName(PERSON))} as sort_name
        from zaltyko.athletes as athlete
        join zaltyko.people as person
          on person.organization_id = athlete.organization_id and person.id = athlete.person_id
        where athlete.organization_id = ${org}
          and athlete.is_active = ${input.status === "active"}
          and ${visibleAthlete(access, true)}
          and (${matchesAll(searchableName(PERSON), terms)} ${byFamily})
          ${groupFilter}
      ), page as (
        select * from matching
        order by sort_name, id
        limit ${input.pageSize} offset ${(input.page - 1) * input.pageSize}
      )
      select (select count(*)::int from matching) as total,
        (
          select count(*)::int from zaltyko.athletes as athlete
          where athlete.organization_id = ${org} and athlete.is_active and not exists (${openMembership})
        ) as without_group,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'athleteId', page.id, 'name', page.display_name, 'givenName', page.given_name,
            'familyName', page.family_name, 'isActive', page.is_active,
            'groups', coalesce((
              select jsonb_agg(jsonb_build_object(
                'groupId', academy_group.id, 'name', academy_group.name,
                'locationId', academy_group.location_id, 'status', member.status,
                'leotard', ${leotard(sql.raw("academy_group"))}
              ) order by academy_group.name, academy_group.id)
              from zaltyko.group_memberships as member
              join zaltyko.groups as academy_group
                on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
              where member.organization_id = page.organization_id and member.athlete_id = page.id
                and member.status in ('pending', 'active', 'paused')
                and ${inSites(access, sql`academy_group.location_id`)}
            ), '[]'::jsonb),
            'classCount', (
              select count(*)::int from zaltyko.enrollments as enrollment
              where enrollment.organization_id = page.organization_id and enrollment.athlete_id = page.id
                and enrollment.status in ('active', 'trial')
                and ${inSites(access, sql`enrollment.location_id`)}
            ),
            'recentAttendance', coalesce((
              select jsonb_agg(jsonb_build_object('startsAt', mark.starts_at, 'status', mark.status) order by mark.starts_at desc)
              from (
                select session.starts_at, attendance.status
                from zaltyko.attendance_records as attendance
                join zaltyko.sessions as session
                  on session.organization_id = attendance.organization_id and session.id = attendance.session_id
                where attendance.organization_id = page.organization_id and attendance.athlete_id = page.id
                  and ${inSites(access, sql`attendance.location_id`)}
                order by session.starts_at desc
                limit ${RECENT_MARKS}
              ) as mark
            ), '[]'::jsonb)
          ) ${access.isCoach ? sql`` : sql`|| jsonb_build_object('dateOfBirth', page.date_of_birth)`}
          order by page.sort_name, page.id)
          from page
        ), '[]'::jsonb) as items
    `),
    db.execute(sql`
      select academy_group.id::text as "groupId", academy_group.name, academy_group.location_id::text as "locationId",
        (
          select count(*)::int from zaltyko.group_memberships as member
          join zaltyko.athletes as athlete
            on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
          where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
            and member.status in ('pending', 'active', 'paused')
        ) as "memberCount",
        ${leotard(sql.raw("academy_group"))} as leotard
      from zaltyko.groups as academy_group
      where academy_group.organization_id = ${org}
        and academy_group.status = 'active'
        and ${inSites(access, sql`academy_group.location_id`)}
      order by academy_group.name, academy_group.id
      limit 500
    `),
    getAcademyLooks(access.organizationId),
  ]);
  const row = page.rows[0] as { total: number; without_group: number; items: AthleteListItem[] };
  return {
    items: await withFamilies(access, row.items),
    total: row.total,
    page: input.page,
    pageSize: input.pageSize,
    groups: (groups.rows as unknown as Array<Omit<AthleteList["groups"][number], "look">>).map((group) => ({
      ...group,
      look: looks.get(group.groupId) ?? null,
    })),
    withoutGroup: access.wholeAcademy ? row.without_group : 0,
  };
}

/** Adds the adults and what is overdue, each only for who may see it. */
async function withFamilies(access: DirectoryAccess, items: AthleteListItem[]): Promise<AthleteListItem[]> {
  if ((!access.canSeeFamily && !access.canSeeMoney) || items.length === 0) return items;
  const result = await db.execute(sql`
    select relative.athlete_id::text as "athleteId", relative.family_id::text as "familyId",
      (
        select jsonb_agg(${displayName(sql.raw("adult"))} order by adult.given_name, adult.family_name)
        from zaltyko.family_guardians as link
        join zaltyko.families as family
          on family.organization_id = link.organization_id and family.id = link.family_id and family.is_active
        join zaltyko.guardians as guardian
          on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
        join zaltyko.people as adult
          on adult.organization_id = guardian.organization_id and adult.id = guardian.person_id
        where link.organization_id = relative.organization_id and link.family_id = relative.family_id and link.is_active
      ) as adults
    from zaltyko.family_members as relative
    where relative.organization_id = ${access.organizationId}::uuid
      and relative.athlete_id in (
        select value::uuid from jsonb_array_elements_text(${JSON.stringify(items.map((item) => item.athleteId))}::jsonb)
      )
      and (relative.ends_on is null or relative.ends_on >= current_date)
    order by relative.family_id
  `);
  const families = result.rows as unknown as Array<{ athleteId: string; familyId: string; adults: string[] | null }>;
  const familyIds = [...new Set(families.map(({ familyId }) => familyId))];
  // One entry per family and currency: room for a family that owes in several.
  const fees =
    access.canSeeMoney && familyIds.length
      ? (await pendingFeesByFamily(access, { page: 1, pageSize: familyIds.length * 10, familyIds })).items
      : [];
  const charges = fees.flatMap((fee) => fee.charges.map((charge) => ({ ...charge, currency: fee.currency })));
  return items.map((item) => {
    // Hers alone: with the whole family's in every row, two sisters would read as twice the debt.
    const owed = new Map<string, number>();
    for (const charge of charges) {
      if (charge.overdue && charge.athleteId === item.athleteId) {
        owed.set(charge.currency, (owed.get(charge.currency) ?? 0) + Number(charge.outstandingCents));
      }
    }
    const adults = new Set(
      families.flatMap((family) => (family.athleteId === item.athleteId ? (family.adults ?? []) : []))
    );
    return {
      ...item,
      ...(access.canSeeFamily ? { adults: adults.size ? [...adults].join(" y ") : null } : {}),
      ...(access.canSeeMoney
        ? { overdue: owed.size ? [...owed].map(([currency, cents]) => ({ currency, cents })) : null }
        : {}),
    };
  });
}
