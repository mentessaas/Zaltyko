import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { organizationMembers, organizations } from "@/db/zaltyko-schema";
import { logger } from "@/lib/logger";
import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { appRead } from "../read";

/** Nobody works in more clubs than this. */
const CLUBS = 20;

async function clubsOf(userId: string) {
  const seats = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, "active"),
        inArray(organizationMembers.role, ["owner", "admin", "manager", "coach"])
      )
    )
    .orderBy(asc(organizations.name))
    .limit(CLUBS);
  const clubs = await Promise.all(
    seats.map(async ({ organizationId }) => {
      try {
        const scope = await resolveOwnerScope({ userId, organizationId, surface: "coach_operations" });
        const can = ownerWorkspaceCapabilitiesFor(scope.member);
        return {
          organizationId,
          name: scope.organization.name,
          role: scope.member.role,
          sites: scope.locations.map(({ id, name, timezone }) => ({
            id,
            name,
            timezone: timezone ?? "Europe/Madrid",
          })),
          /** Works with every site at once; otherwise, one at a time. */
          wholeClub: scope.canViewOrganizationAggregate,
          sections: {
            club: !can.coachOperationsOnly,
            fees: can.canManageFinancials,
          },
        };
      } catch (error) {
        // A seat with no site yet: there is nothing to show in that club.
        if (error instanceof OperationalError) return null;
        throw error;
      }
    })
  );
  return clubs.filter((club) => club !== null);
}

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before anything is read; the answer only has that person's own active seats (each one checked by resolveOwnerScope) and her own family access. Read-only, no input from the client.
export async function GET(request: Request) {
  return appRead(request, z.object({}).strict(), async (userId) => {
    const [clubs, family, notices] = await Promise.all([
      clubsOf(userId),
      resolveFamilyPortalAccess({ userId }).catch((error: unknown) => {
        // A coach still takes her lists when the families' part fails.
        logger.error("App session family part failed", error);
        return null;
      }),
      isFamilyAccessAvailableForPage(),
    ]);
    const academies = family?.academies ?? [];
    return {
      clubs,
      family: academies.length
        ? {
            academies: academies.map(({ organizationId, organizationName, athletes }) => ({
              organizationId,
              name: organizationName,
              athletes: athletes.map(({ athleteId, displayName }) => ({ athleteId, name: displayName })),
            })),
            pays: academies.some(({ feeFamilyIds }) => feeFamilyIds.length > 0),
            notices,
          }
        : null,
    };
  });
}
