import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard as ClubLeotard } from "@/lib/club-ui/design";
import type { GymnastLook } from "@/lib/gymnast-avatar/look";
import { logger } from "@/lib/logger";
import { type GuardianAccess, readGuardiansAccess } from "@/modules/family-access/application/guardian-invitations";
import { isFamilyAccessFlagOn } from "@/modules/family-access/domain/family-access-contract";
import { getClubAvatar } from "@/modules/gymnast-avatar/application/gymnast-avatar-service";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { getAthleteSkills } from "@/modules/skill-levels/application/skill-level-service";

import {
  type AttendanceStatus,
  directoryAccess,
  type DirectoryAccess,
  displayName,
  inSites,
  type Leotard,
  leotard,
  visibleAthlete,
} from "./access";
import { getAcademyLooks } from "./looks";
import { type PendingFees, pendingFeesByFamily } from "./pending-fees";

const ATTENDANCE_DAYS = 90;

export type AthleteRecord = {
  athlete: {
    athleteId: string;
    name: string;
    givenName: string;
    familyName: string;
    isActive: boolean;
    /** Absent for a coach. */
    dateOfBirth?: string | null;
  };
  groups: Array<{
    membershipId: string;
    groupId: string;
    name: string;
    locationId: string;
    status: "pending" | "active" | "paused";
    startsOn: string;
    leotard: Leotard;
    look: ClubLeotard | null;
  }>;
  classes: Array<{
    enrollmentId: string;
    classTemplateId: string;
    name: string;
    locationId: string;
    status: "pending" | "trial" | "active" | "paused";
    startsOn: string;
    /** Days and hours of the class, Monday first (ISO 1 to 7). Empty while it has none. */
    schedule: Array<{ weekday: number; startsAt: string; endsAt: string }>;
    /** Absent for a coach: with it her place in the class is changed. */
    version?: number;
    /** Only for owner and admin; null when the class has no fee yet. */
    fee?: { name: string; amountCents: number; currency: string } | null;
  }>;
  /** The gymnast she made, only while her family shows it to the club. */
  avatar?: GymnastLook;
  /** Last 90 days. */
  attendance: {
    days: number;
    counts: Record<AttendanceStatus, number>;
    recent: Array<{ sessionId: string; className: string; startsAt: string; status: AttendanceStatus }>;
  };
  /** Absent when the member may not see families. */
  family?: Array<{
    familyId: string;
    /** Who else is in it. The demo says nothing. */
    sisters?: Array<{ athleteId: string; name: string }>;
    guardians: Array<{
      guardianId: string;
      name: string;
      relationship: string;
      isPayer: boolean;
      email: string | null;
      phone: string | null;
      /** Absent while families cannot sign in to the club. */
      access?: GuardianAccess;
    }>;
  }>;
  /** What her families owe. Absent when the member may not see money. */
  fees?: Pick<PendingFees, "items" | "totals">;
  /** Null while levels are not available. */
  levels: Array<{
    templateId: string;
    name: string;
    discipline: string;
    currentLevel: string | null;
    overallPercent: number;
    readyToPass: boolean;
    finished: boolean;
  }> | null;
};

async function readFamily(access: DirectoryAccess, athleteId: string): Promise<NonNullable<AthleteRecord["family"]>> {
  const contact = (kind: "email" | "phone") => sql`(
    select contact.value from zaltyko.guardian_contacts as contact
    where contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id
      and contact.kind = ${kind} and contact.is_primary
    limit 1
  )`;
  const result = await db.execute(sql`
    select family.id::text as "familyId",
      coalesce((select jsonb_agg(jsonb_build_object('athleteId', other.athlete_id, 'name', ${displayName(sql.raw("girl"))}) order by girl.given_name, girl.family_name, other.athlete_id)
        from zaltyko.family_members as other
        join zaltyko.athletes as sister on sister.organization_id = other.organization_id and sister.id = other.athlete_id
        join zaltyko.people as girl on girl.organization_id = sister.organization_id and girl.id = sister.person_id
        where other.organization_id = family.organization_id and other.family_id = family.id and other.ends_on is null
          and other.athlete_id <> ${athleteId}::uuid), '[]'::jsonb) as sisters,
      coalesce(jsonb_agg(jsonb_build_object(
        'guardianId', guardian.id, 'name', ${displayName(sql.raw("person"))}, 'relationship', link.relationship,
        'isPayer', exists (
          select 1 from zaltyko.family_payers as payer
          where payer.organization_id = family.organization_id and payer.family_id = family.id
            and payer.guardian_id = guardian.id and payer.is_primary
            and payer.starts_on <= current_date and (payer.ends_on is null or payer.ends_on >= current_date)
        ),
        'email', ${contact("email")}, 'phone', ${contact("phone")}
      ) order by person.family_name, person.given_name, guardian.id) filter (where guardian.id is not null), '[]'::jsonb) as guardians
    from zaltyko.family_members as member
    join zaltyko.families as family
      on family.organization_id = member.organization_id and family.id = member.family_id and family.is_active
    left join zaltyko.family_guardians as link
      on link.organization_id = family.organization_id and link.family_id = family.id and link.is_active
    left join zaltyko.guardians as guardian
      on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
    left join zaltyko.people as person
      on person.organization_id = guardian.organization_id and person.id = guardian.person_id
    where member.organization_id = ${access.organizationId}::uuid
      and member.athlete_id = ${athleteId}::uuid
      and (member.ends_on is null or member.ends_on >= current_date)
    group by family.organization_id, family.id
    order by family.id
    limit 20
  `);
  return result.rows as unknown as NonNullable<AthleteRecord["family"]>;
}

/** Families she belongs to now, only to find what they owe. */
async function familyIdsOf(access: DirectoryAccess, athleteId: string): Promise<string[]> {
  const result = await db.execute(sql`
    select distinct family_id::text as id from zaltyko.family_members
    where organization_id = ${access.organizationId}::uuid and athlete_id = ${athleteId}::uuid
      and (ends_on is null or ends_on >= current_date)
    limit 20
  `);
  return result.rows.map((row) => String(row.id));
}

type Families = NonNullable<AthleteRecord["family"]>;

/** Who of them signs in. Without it the rest of the record still opens. */
async function withAccess(families: Families, at: { organizationId: string; locationId?: string; actor: { userId: string; memberId: string } }): Promise<Families> {
  const { locationId } = at;
  if (!locationId || !isFamilyAccessFlagOn()) return families;
  try {
    const guardianIds = [...new Set(families.flatMap(({ guardians }) => guardians.map(({ guardianId }) => guardianId)))];
    const found = await readGuardiansAccess({ ...at, locationId, guardianIds });
    return families.map((family) => ({ ...family, guardians: family.guardians.map((adult) => ({ ...adult, access: found[adult.guardianId] })) }));
  } catch (error) {
    logger.warn("club.record_family_access_failed", { errorName: error instanceof Error ? error.name : "unknown" });
    return families;
  }
}

async function readLevels(
  access: DirectoryAccess,
  input: { athleteId: string; locationIds: string[]; actor: { userId: string; memberId: string } }
): Promise<AthleteRecord["levels"]> {
  // The levels service works from a site where she trains.
  const locationId = input.locationIds[0];
  if (!locationId) return null;
  try {
    const skills = await getAthleteSkills({
      actor: input.actor,
      athleteId: input.athleteId,
      query: { organizationId: access.organizationId, locationId },
    });
    return skills.templates.map((track) => ({
      templateId: track.template.id,
      name: track.template.name,
      discipline: track.template.discipline,
      currentLevel: track.levels.find((level) => level.id === track.currentLevelId)?.name ?? null,
      overallPercent: track.overallPercent,
      readyToPass: track.readyToPass,
      finished: track.finished,
    }));
  } catch (error) {
    // Levels are off or not installed: the rest of the record still opens.
    if (error instanceof OperationalError && error.code === "FEATURE_NOT_AVAILABLE") return null;
    throw error;
  }
}

/** Everything about one gymnast that this member may see. */
export async function getAthleteRecord(
  scope: OwnerScope,
  input: { athleteId: string; userId: string }
): Promise<AthleteRecord> {
  const access = directoryAccess(scope);
  const org = sql`${access.organizationId}::uuid`;
  const id = sql`${input.athleteId}::uuid`;

  const result = await db.execute(sql`
    select athlete.id::text as "athleteId", ${displayName(sql.raw("person"))} as name,
           person.given_name as "givenName", person.family_name as "familyName",
           person.date_of_birth::text as "dateOfBirth", athlete.is_active as "isActive",
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'membershipId', member.id, 'groupId', academy_group.id, 'name', academy_group.name,
          'locationId', academy_group.location_id, 'status', member.status, 'startsOn', member.starts_on,
          'leotard', ${leotard(sql.raw("academy_group"))}
        ) order by academy_group.name, academy_group.id)
        from zaltyko.group_memberships as member
        join zaltyko.groups as academy_group
          on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
        where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id
          and member.status in ('pending', 'active', 'paused')
          and ${inSites(access, sql`academy_group.location_id`)}
      ), '[]'::jsonb) as groups,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'enrollmentId', enrollment.id, 'classTemplateId', class.id, 'name', class.name,
          'locationId', enrollment.location_id, 'status', enrollment.status, 'startsOn', enrollment.starts_on,
          'schedule', coalesce((
            select jsonb_agg(jsonb_build_object(
              'weekday', slot.iso_weekday,
              'startsAt', to_char(slot.starts_at_local, 'HH24:MI'), 'endsAt', to_char(slot.ends_at_local, 'HH24:MI')
            ) order by slot.iso_weekday, slot.starts_at_local)
            from zaltyko.class_template_weekdays as slot
            where slot.organization_id = class.organization_id and slot.class_template_id = class.id
          ), '[]'::jsonb)
        ) ${access.isCoach ? sql`` : sql`|| jsonb_build_object('version', enrollment.version)`} ${
          access.canSeeMoney
            ? sql`|| jsonb_build_object('fee', case when plan.id is null then null else jsonb_build_object(
                'name', plan.name, 'amountCents', plan.amount_cents, 'currency', plan.currency) end)`
            : sql``
        } order by class.name, class.id)
        from zaltyko.enrollments as enrollment
        join zaltyko.class_templates as class
          on class.organization_id = enrollment.organization_id and class.id = enrollment.class_template_id
        left join zaltyko.price_plans as plan
          on plan.organization_id = enrollment.organization_id and plan.id = enrollment.price_plan_id
        where enrollment.organization_id = athlete.organization_id and enrollment.athlete_id = athlete.id
          and enrollment.status in ('pending', 'trial', 'active', 'paused')
          and ${inSites(access, sql`enrollment.location_id`)}
      ), '[]'::jsonb) as classes,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'sessionId', session.id, 'className', class.name, 'startsAt', session.starts_at, 'status', attendance.status
        ) order by session.starts_at desc, session.id)
        from zaltyko.attendance_records as attendance
        join zaltyko.sessions as session
          on session.organization_id = attendance.organization_id and session.id = attendance.session_id
        join zaltyko.class_templates as class
          on class.organization_id = session.organization_id and class.id = session.class_template_id
        where attendance.organization_id = athlete.organization_id and attendance.athlete_id = athlete.id
          and session.starts_at >= now() - make_interval(days => ${ATTENDANCE_DAYS})
          and ${inSites(access, sql`attendance.location_id`)}
      ), '[]'::jsonb) as attendance
    from zaltyko.athletes as athlete
    join zaltyko.people as person
      on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${org} and athlete.id = ${id} and ${visibleAthlete(access, false)}
    limit 1
  `);
  const row = result.rows[0] as unknown as
    | (AthleteRecord["athlete"] &
        Pick<AthleteRecord, "groups" | "classes"> & { attendance: AthleteRecord["attendance"]["recent"] })
    | undefined;
  // Another academy, another site and a missing gymnast all look the same.
  if (!row) throw new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404);

  const { groups, classes, attendance, dateOfBirth, ...athlete } = row;
  const counts: Record<AttendanceStatus, number> = { present: 0, late: 0, absent: 0, excused: 0 };
  for (const mark of attendance) counts[mark.status] += 1;
  const trainsAt = [...new Set([...groups, ...classes].map((item) => item.locationId))];
  const [family, fees, levels, looks, avatar] = await Promise.all([
    access.canSeeFamily
      ? readFamily(access, input.athleteId).then((families) =>
          withAccess(families, {
            organizationId: access.organizationId,
            locationId: trainsAt[0] ?? scope.selectedLocationId ?? scope.locations[0]?.id,
            actor: { userId: input.userId, memberId: scope.member.id },
          })
        )
      : null,
    access.canSeeMoney
      ? familyIdsOf(access, input.athleteId).then((familyIds) =>
          pendingFeesByFamily(access, { page: 1, pageSize: 20, familyIds })
        )
      : null,
    readLevels(access, {
      athleteId: input.athleteId,
      locationIds: trainsAt,
      actor: { userId: input.userId, memberId: scope.member.id },
    }),
    getAcademyLooks(access.organizationId),
    getClubAvatar({ organizationId: access.organizationId, athleteId: input.athleteId }),
  ]);
  return {
    athlete: access.isCoach ? athlete : { ...athlete, dateOfBirth },
    groups: groups.map((group) => ({ ...group, look: looks.get(group.groupId) ?? null })),
    classes,
    attendance: { days: ATTENDANCE_DAYS, counts, recent: attendance.slice(0, 20) },
    ...(avatar ? { avatar } : {}),
    ...(family ? { family } : {}),
    ...(fees ? { fees: { items: fees.items, totals: fees.totals } } : {}),
    levels,
  };
}
