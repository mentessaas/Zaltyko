import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { guardians, organizationMembers, organizations } from "@/db/zaltyko-schema";
import { FAMILY_PORTAL_ORGANIZATION_STATUSES } from "@/modules/family-portal/domain/family-portal-access";
import { coachHomeHref } from "@/modules/owner-dashboard/domain/coach-access";

export async function findCanonicalOwnerEntry(userId: string) {
  const [membership] = await db
    .select({
      organizationId: organizationMembers.organizationId,
      role: organizationMembers.role,
    })
    .from(organizationMembers)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationMembers.organizationId)
    )
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, "active"),
        inArray(organizationMembers.role, ["owner", "admin", "manager"]),
        inArray(organizations.status, ["trial", "active"])
      )
    )
    .orderBy(asc(organizations.name))
    .limit(1);
  return membership ?? null;
}

/** Also a club that is stopped or closed, which `findCanonicalOwnerEntry` does not open. */
export async function managesAnyClub(userId: string): Promise<boolean> {
  const [membership] = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, "active"),
        inArray(organizationMembers.role, ["owner", "admin", "manager"])
      )
    )
    .limit(1);
  return Boolean(membership);
}

/**
 * Home of somebody who already belongs to a club without managing it: a coach
 * goes to her classes and a guardian to the family portal. It only chooses the
 * door; each page keeps its own guard.
 */
export async function findCanonicalCoachOrFamilyEntry(userId: string) {
  const [coach] = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, "active"),
        eq(organizationMembers.role, "coach"),
        inArray(organizations.status, ["trial", "active"])
      )
    )
    .orderBy(asc(organizations.name))
    .limit(1);
  if (coach) {
    return {
      profileRole: "coach" as const,
      redirectUrl: coachHomeHref(coach),
      reason: "canonical-coach-membership",
    };
  }

  const [guardian] = await db
    .select({ id: guardians.id })
    .from(guardians)
    .innerJoin(organizations, eq(organizations.id, guardians.organizationId))
    .where(
      and(
        eq(guardians.authUserId, userId),
        eq(guardians.isActive, true),
        inArray(organizations.status, [...FAMILY_PORTAL_ORGANIZATION_STATUSES])
      )
    )
    .limit(1);
  return guardian
    ? { profileRole: "parent" as const, redirectUrl: "/familia", reason: "canonical-guardian" }
    : null;
}
