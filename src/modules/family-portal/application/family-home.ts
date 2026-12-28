/**
 * Everything the family's screen shows of one gymnast, in one read. The
 * schedule decides whether the account may see her at all (404 otherwise); the
 * rest are parts that can fail on their own without hiding it.
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { resolveLeotards, type Leotard } from "@/lib/club-ui/design";
import { logger } from "@/lib/logger";
import { extraJoin, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { isFamilyAbsenceOn } from "@/modules/attendance/application/family-absence";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { listFamilyNotices, type FamilyNoticeItem } from "@/modules/family-access/application/family-notice-reads";
import { getFamilyAvatar } from "@/modules/gymnast-avatar/application/gymnast-avatar-service";
import type { FamilyAvatar } from "@/modules/gymnast-avatar/domain/gymnast-avatar";
import type { FamilyPortalAccess } from "@/modules/family-portal/domain/family-portal-access";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { getFamilySkills } from "@/modules/skill-levels/application/skill-level-service";
import type { FamilySkillsView } from "@/modules/skill-levels/domain/skill-levels";

import {
  getFamilyAthleteOverview,
  getFamilyFees,
  type FamilyAcademyFees,
  type FamilyAthleteOverview,
} from "./family-portal-reads";
import { familyCanViewAthlete } from "./family-portal-sql";

export interface FamilyKid {
  athleteId: string;
  name: string;
  /** Only to tell them apart when the account has several clubs. */
  academyName: string;
}

/** By invoice, the names of the gymnasts it is for. */
export type FeeOwners = Readonly<Record<string, string[]>>;

export type FamilyPart = "fees" | "notices" | "skills";

export interface FamilyHome {
  kids: FamilyKid[];
  overview: FamilyAthleteOverview;
  /** Null while she is in no group. She still has a leotard. */
  groupName: string | null;
  look: Leotard;
  /** The gymnast she made. Null while that is not offered. */
  avatar: FamilyAvatar | null;
  /** Null when this account does not pay for the family. */
  fees: FamilyAcademyFees | null;
  /** Whose each fee is, when the account may see her. */
  feeOwners: FeeOwners;
  notices: FamilyNoticeItem[];
  skills: FamilySkillsView | null;
  /** The family can say from here that she will not come. */
  canTell: boolean;
  /** The calendar of her club: what "today" means. */
  timezone: string;
  /** Parts that could not be read now. */
  missing: FamilyPart[];
}

async function readGroup(input: { userId: string; organizationId: string; athleteId: string; now: Date }) {
  const result = await db.execute(sql`
    select academy_group.id::text, academy_group.name
    from zaltyko.group_memberships as member
    join zaltyko.groups as academy_group
      on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
     and academy_group.status = 'active'
    where member.organization_id = ${input.organizationId}::uuid and member.athlete_id = ${input.athleteId}::uuid
      and member.status = 'active'
      and ${familyCanViewAthlete({
        userId: input.userId,
        now: input.now,
        organizationRef: sql`member.organization_id`,
        athleteRef: sql`member.athlete_id`,
      })}
    order by member.starts_on desc, member.id limit 1
  `);
  return (result.rows[0] as { id: string; name: string } | undefined) ?? null;
}

/**
 * Whose each fee is. Somebody who pays may have no permission to see the
 * gymnasts: then there is no name, and the fee is just the family's.
 */
export async function getFeeOwners(input: {
  userId: string;
  access: FamilyPortalAccess;
  fees: FamilyAcademyFees[];
  now?: Date;
}): Promise<FeeOwners> {
  const names = new Map(
    input.access.academies.flatMap(({ athletes }) =>
      athletes.map(({ athleteId, displayName }) => [athleteId, displayName] as const)
    )
  );
  const invoiceIds = input.fees.flatMap(({ fees }) => fees.map(({ invoiceId }) => invoiceId));
  if (names.size < 2 || !invoiceIds.length) return {};
  const result = await db.execute(sql`
    select line.invoice_id::text as "invoiceId", jsonb_agg(distinct whose.athlete_id) as "athleteIds"
    from zaltyko.invoice_lines as line
    left join zaltyko.enrollments as enrollment
      on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
    ${extraJoin(await isExtraChargesInstalled(), sql`line`)}
    cross join lateral (select coalesce(line.athlete_id, enrollment.athlete_id, extra.athlete_id) as athlete_id) as whose
    where line.organization_id = any(${sqlUuidArray(input.fees.map(({ organizationId }) => organizationId))})
      and line.invoice_id = any(${sqlUuidArray(invoiceIds)})
      and ${familyCanViewAthlete({
        userId: input.userId,
        now: input.now ?? new Date(),
        organizationRef: sql`line.organization_id`,
        athleteRef: sql`whose.athlete_id`,
      })}
    group by line.invoice_id
  `);
  return Object.fromEntries(
    (result.rows as Array<{ invoiceId: string; athleteIds: string[] }>).map(({ invoiceId, athleteIds }) => [
      invoiceId,
      athleteIds.flatMap((id) => names.get(id) ?? []),
    ])
  );
}

export async function getFamilyHome(input: {
  userId: string;
  access: FamilyPortalAccess;
  athleteId: string;
  now?: Date;
}): Promise<FamilyHome> {
  const now = input.now ?? new Date();
  const { userId, athleteId, access } = input;
  // First and alone: it is what says she may be seen.
  const overview = await getFamilyAthleteOverview({
    userId,
    athleteId,
    now,
    endedAfter: new Date(now.getTime() - 86_400_000),
  });
  const { organizationId } = overview;

  const missing: FamilyPart[] = [];
  const orMissing = <T>(part: FamilyPart, read: Promise<T>, otherwise: T): Promise<T> =>
    read.catch((error: unknown) => {
      logger.error("family_home.part_failed", error, { part });
      missing.push(part);
      return otherwise;
    });
  const [group, looks, avatar, fees, notices, skills] = await Promise.all([
    readGroup({ userId, organizationId, athleteId, now }),
    getAcademyLooks(organizationId),
    getFamilyAvatar({ userId, athleteId, now }),
    orMissing("fees", getFamilyFees({ userId, now }), []),
    orMissing(
      "notices",
      isFamilyAccessAvailableForPage().then((available) => (available ? listFamilyNotices({ userId }) : [])),
      []
    ),
    orMissing("skills", getFamilySkills({ userId, athleteId }), null),
  ]);

  const ofAcademy = <T extends { organizationId: string }>(items: T[]) =>
    items.find((item) => item.organizationId === organizationId);
  const known = group?.id ?? overview.classes[0]?.classTemplateId ?? athleteId;
  const own = ofAcademy(fees) ?? null;
  const feeOwners = await getFeeOwners({ userId, access, fees: own ? [own] : [], now }).catch((error: unknown) => {
    // Without the names the fees are still right.
    logger.error("family_home.fee_owners_failed", error);
    return {};
  });
  return {
    kids: access.academies.flatMap((academy) =>
      academy.athletes.map((athlete) => ({
        athleteId: athlete.athleteId,
        name: athlete.displayName,
        academyName: academy.organizationName,
      }))
    ),
    overview,
    groupName: group?.name ?? null,
    look: looks.get(known) ?? resolveLeotards([{ id: known }]).get(known)!,
    avatar,
    fees: own,
    feeOwners,
    notices: ofAcademy(notices)?.notices ?? [],
    skills,
    canTell: isFamilyAbsenceOn(),
    timezone: ofAcademy(access.academies)?.timezone ?? "Europe/Madrid",
    missing,
  };
}
