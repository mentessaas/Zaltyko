import { db } from "@/db";
import { isAthleteProgressAvailableForPage } from "@/modules/athlete-progress/application/athlete-progress-service";
import { getClubDay } from "@/modules/owner-dashboard/application/club-day";
import { getClubNextSteps } from "@/modules/owner-dashboard/application/club-next-step";
import { missingSetupStep } from "@/modules/owner-dashboard/application/club-setup";
import { getClubPending } from "@/modules/owner-dashboard/application/club-pending";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { isSessionPlanAvailableForPage } from "@/modules/session-plans/application/session-plan-service";
import { readVisitors } from "@/modules/trial-booking/application/bookings";
import { logger } from "@/lib/logger";
import { isSkillLevelsAvailableForPage } from "@/modules/skill-levels/application/skill-level-service";

import { ClubShell } from "../ClubShell";
import { ClubToday } from "./ClubTodayLazy";

/**
 * Hoy, for the direction and for coaches. Server-only: `scope` is the one the
 * page already checked for this person, and the only source of what is read.
 */
export async function ClubTodayScreen({ scope, sessionId }: { scope: OwnerScope; sessionId?: string }) {
  const readAt = new Date().toISOString();
  const pending = await getClubPending(scope);
  const day = await getClubDay({
    scope,
    sessionIds: [...new Set([sessionId, pending?.missingListId].flatMap((id) => id ?? []))],
  });
  // Without it the list is the same.
  const visitors = await readVisitors(scope.organization.id, day.map(({ id }) => id)).catch((error: unknown) => {
    logger.error("club_today.visitors_failed", error instanceof Error ? new Error(error.name) : undefined);
    return new Map<string, string[]>();
  });
  const classes = day.map((one) => (visitors.has(one.id) ? { ...one, visitors: visitors.get(one.id)! } : one));
  // Only a club without a class to show can be half set up.
  const [setup, steps, notes, levels, plan] = await Promise.all([
    classes.length ? null : missingSetupStep(scope),
    getClubNextSteps(scope),
    // What a coach does after the list. Each part has a switch and tables of its own.
    isAthleteProgressAvailableForPage(db),
    isSkillLevelsAvailableForPage(db),
    isSessionPlanAvailableForPage(db),
  ]);
  const query = new URLSearchParams({ organizationId: scope.organization.id });
  if (scope.selectedLocationId) query.set("locationId", scope.selectedLocationId);

  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <ClubToday
        organizationId={scope.organization.id}
        classes={classes}
        tools={{ notes, levels, plan }}
        openId={sessionId}
        readAt={readAt}
        timezone={scope.locations[0]?.timezone ?? "Europe/Madrid"}
        pending={pending}
        links={{
          schedule: `/owner/calendar?${query}`,
          requests: `/owner/requests?${query}`,
          fees: `/owner/payments?${query}`,
          camps: `/owner/campus?${new URLSearchParams({ organizationId: scope.organization.id })}`,
        }}
        steps={setup ? [] : steps}
        stepLinks={{
          equipo: `/owner/club?${new URLSearchParams({ organizationId: scope.organization.id, abrir: "equipo" })}`,
          cuotas: `/owner/payments?${new URLSearchParams({ organizationId: scope.organization.id, vista: "cuotas" })}`,
          familias: `/owner/familias?${new URLSearchParams({ organizationId: scope.organization.id })}`,
        }}
        setup={
          setup && {
            step: setup,
            href: `/owner/setup?${new URLSearchParams({ organizationId: scope.organization.id, paso: setup })}`,
          }
        }
      />
    </ClubShell>
  );
}
