import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import type { GroupFees as Fees } from "@/modules/owner-directory/application/group-fees";

import { ClubShell } from "../ClubShell";
import { GroupFees } from "./ClubFeesLazy";

/** What each group pays. Server-only: `scope` is the one the page already checked for this person. */
export function GroupFeesScreen({ scope, fees }: { scope: OwnerScope; fees: Fees }) {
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
        siteNames={Object.fromEntries(scope.locations.map(({ id, name }) => [id, name]))}
      />
    </ClubShell>
  );
}
