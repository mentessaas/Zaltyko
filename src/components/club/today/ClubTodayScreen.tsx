import { getClubDay } from "@/modules/owner-dashboard/application/club-day";
import { missingSetupStep } from "@/modules/owner-dashboard/application/club-setup";
import { getClubPending } from "@/modules/owner-dashboard/application/club-pending";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { ClubShell } from "../ClubShell";
import { ClubToday } from "./ClubTodayLazy";

/**
 * Hoy, for the direction and for coaches. Server-only: `scope` is the one the
 * page already checked for this person, and the only source of what is read.
 */
export async function ClubTodayScreen({ scope, sessionId }: { scope: OwnerScope; sessionId?: string }) {
  const readAt = new Date().toISOString();
  const pending = await getClubPending(scope);
  const classes = await getClubDay({
    scope,
    sessionIds: [...new Set([sessionId, pending?.missingListId].flatMap((id) => id ?? []))],
  });
  // Only a club without a class to show can be half set up.
  const setup = classes.length ? null : await missingSetupStep(scope);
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
        openId={sessionId}
        readAt={readAt}
        timezone={scope.locations[0]?.timezone ?? "Europe/Madrid"}
        pending={pending}
        links={{
          schedule: `/owner/calendar?${query}`,
          requests: `/owner/requests?${query}`,
          fees: `/owner/payments?${query}`,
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
