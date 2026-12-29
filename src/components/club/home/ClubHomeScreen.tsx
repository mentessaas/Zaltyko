import { logger } from "@/lib/logger";
import { getClubHome } from "@/modules/owner-dashboard/application/club-home";
import { listJobQuestions } from "@/modules/coach-account/application/coach-profile";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { listSeasonGroups } from "@/modules/group-season/application/season-service";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { ClubShell } from "../ClubShell";
import { ClubHome } from "./ClubHomeLazy";

/** The club itself. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubHomeScreen({
  scope,
  userId,
  inviting = false,
  newGroup = false,
}: {
  scope: OwnerScope;
  userId: string;
  inviting?: boolean;
  newGroup?: boolean;
}) {
  const [home, canWrite, questions, seasons] = await Promise.all([
    getClubHome(scope, userId),
    scope.member.role === "coach" ? false : areFamilyAnswersAvailable(),
    listJobQuestions({ organizationId: scope.organization.id, userId }),
    // Only a button of each group: without it the club opens the same.
    listSeasonGroups(scope.organization.id).catch((error: unknown) => {
      logger.error("club_home.seasons_failed", error instanceof Error ? new Error(error.name) : undefined);
      return null;
    }),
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
        newGroup={newGroup}
        canWrite={canWrite}
        questions={questions}
        seasons={seasons}
      />
    </ClubShell>
  );
}
