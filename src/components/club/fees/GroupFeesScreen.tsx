import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import type { GroupFees as Fees } from "@/modules/owner-directory/application/group-fees";
import { db } from "@/db";
import { readCourse } from "@/modules/club-rules/application/club-rules";
import { isSeasonFeesOffered, readSeasonFees } from "@/modules/season-fees/application/season-fees";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { ClubShell } from "../ClubShell";
import { GroupFees } from "./ClubFeesLazy";

/** What each group pays. Server-only: `scope` is the one the page already checked for this person. */
export async function GroupFeesScreen({ scope, fees }: { scope: OwnerScope; fees: Fees }) {
  const id = scope.organization.id;
  const season = (await isSeasonFeesOffered())
    ? await Promise.all([readCourse(db, id), readSeasonFees(db, id)]).then(([course, kept]) => ({ course, today: todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid"), kept: Object.fromEntries(kept) }))
    : undefined;
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <GroupFees
        organizationId={scope.organization.id}
        locationId={scope.selectedLocationId}
        fees={fees}
        season={season}
        siteNames={Object.fromEntries(scope.locations.map(({ id, name }) => [id, name]))}
      />
    </ClubShell>
  );
}
