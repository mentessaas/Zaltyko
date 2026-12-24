import { getClubHome } from "@/modules/owner-dashboard/application/club-home";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { ClubShell } from "../ClubShell";
import { ClubHome } from "./ClubHomeLazy";

/** The club itself. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubHomeScreen({
  scope,
  userId,
  inviting = false,
}: {
  scope: OwnerScope;
  userId: string;
  inviting?: boolean;
}) {
  const [home, canWrite] = await Promise.all([
    getClubHome(scope, userId),
    scope.member.role === "coach" ? false : areFamilyAnswersAvailable(),
  ]);
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <ClubHome
        organizationId={scope.organization.id}
        name={scope.organization.name}
        role={scope.member.role}
        home={home}
        inviting={inviting}
        canWrite={canWrite}
      />
    </ClubShell>
  );
}
