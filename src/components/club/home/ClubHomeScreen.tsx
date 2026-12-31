import { db } from "@/db";
import { logger } from "@/lib/logger";
import { getClubHome } from "@/modules/owner-dashboard/application/club-home";
import { getClubRules } from "@/modules/club-rules/application/club-rules";
import { isClubRulesOffered } from "@/modules/club-rules/config";
import { listJobQuestions } from "@/modules/coach-account/application/coach-profile";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { readFamilyAccessSummary } from "@/modules/family-access/application/guardian-invitations";
import { isFamilyAccessFlagOn } from "@/modules/family-access/domain/family-access-contract";
import { listSeasonGroups } from "@/modules/group-season/application/season-service";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { isSkillLevelsAvailableForPage } from "@/modules/skill-levels/application/skill-level-service";

import { areClubPagesAvailable, mayEditClubPage } from "@/modules/club-page/application/club-page";
import { isTrialBookingOffered } from "@/modules/trial-booking/application/storage";

import { ClubShell } from "../ClubShell";
import { ClubHome } from "./ClubHomeLazy";

/** The club itself. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubHomeScreen({
  scope,
  userId,
  inviting = false,
  newGroup = false,
  openTrials = false,
}: {
  scope: OwnerScope;
  userId: string;
  inviting?: boolean;
  newGroup?: boolean;
  openTrials?: boolean;
}) {
  const { member, organization, locations } = scope;
  const locationId = locations[0]?.id;
  const [home, canWrite, levels, questions, seasons, families, rules, trials, page] = await Promise.all([
    getClubHome(scope, userId),
    scope.member.role === "coach" ? false : areFamilyAnswersAvailable(),
    scope.member.role === "coach" ? false : isSkillLevelsAvailableForPage(db),
    listJobQuestions({ organizationId: scope.organization.id, userId }),
    // Only a button of each group: without it the club opens the same.
    listSeasonGroups(scope.organization.id).catch((error: unknown) => {
      logger.error("club_home.seasons_failed", error instanceof Error ? new Error(error.name) : undefined);
      return null;
    }),
    // The same who may give the access. Without it the club opens the same.
    locationId && member.role !== "coach" && member.locationScopeMode === "all" && isFamilyAccessFlagOn()
      ? readFamilyAccessSummary({ organizationId: organization.id, locationId, actor: { userId, memberId: member.id } })
          .then((summary) => ({ ...summary, locationId }))
          .catch((error: unknown) => {
            logger.warn("club_home.families_failed", { errorName: error instanceof Error ? error.name : "unknown" });
            return null;
          })
      : null,
    // Without it the club opens the same.
    isClubRulesOffered(member)
      ? getClubRules(organization.id).catch((error: unknown) => {
          logger.warn("club_home.rules_failed", { errorName: error instanceof Error ? error.name : "unknown" });
          return null;
        })
      : null,
    isTrialBookingOffered(),
    mayEditClubPage(scope) && areClubPagesAvailable(),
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
        levels={levels}
        questions={questions}
        seasons={seasons}
        families={families}
        rules={rules}
        trials={trials}
        openTrials={openTrials}
        page={page}
      />
    </ClubShell>
  );
}
