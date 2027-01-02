import type { ReactNode } from "react";

import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { isAssistantOffered } from "@/modules/assistant/application/menu";
import { isBusinessWeekOffered } from "@/modules/business-week/config";
import { areCampsOffered } from "@/modules/camps/application/storage";
import { mayRunCamps } from "@/modules/camps/config";
import { areClubEventsAvailable } from "@/modules/club-events/application/shared";
import { isClubEventsFlagOn } from "@/modules/club-events/domain/club-event";
import { isCoachAccountAvailable } from "@/modules/coach-account/application/coach-account";
import { areLicencesOffered } from "@/modules/licences/application/licence-storage";
import { isStaffAvatarAvailable } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import { STAFF_AVATAR_PAGE } from "@/modules/gymnast-avatar/domain/staff-avatar";
import { isCanonicalTeamAccessAvailableCached } from "@/modules/staff/application/canonical-team-access";
import { isUserNoticesAvailable } from "@/modules/user-notices/application/user-notices";

import { ClubFrame } from "./ClubFrame";
import { ClubNav } from "./ClubNav";
import { clubScope } from "./ClubRoot";
import { PanelCloth } from "./PanelCloth";

interface ClubShellProps {
  children: ReactNode;
  member?: Readonly<{ role: string; locationScopeMode: string }> | null;
  organizationId?: string | null;
  organizationName?: string | null;
  locationId?: string | null;
  /** A screen that is not redrawn yet: it works as it was and `club-panel` dresses it (club.css). */
  legacy?: boolean;
}

/** The frame of the redesigned club: one menu with five sections. Server-only. */
export async function ClubShell({
  children,
  member,
  organizationId,
  organizationName,
  locationId,
  legacy = false,
}: ClubShellProps) {
  const capabilities = member
    ? ownerWorkspaceCapabilitiesFor(member, {
        teamAccessEnabled: member.role !== "coach" && (await isCanonicalTeamAccessAvailableCached()),
      })
    : undefined;
  // The search and the "+" work with what the person sees in Gimnastas: the whole club, or one site.
  const wholeClub = member?.role !== "coach" && member?.locationScopeMode === "all";
  const nav = (
    <ClubNav
      capabilities={capabilities}
      organizationId={organizationId}
      organizationName={organizationName}
      locationId={locationId}
      assistant={await isAssistantOffered(member, organizationId)}
      week={isBusinessWeekOffered(member)}
      events={wholeClub && (await areClubEventsAvailable())}
      savedEvents={isClubEventsFlagOn()}
      licences={wholeClub && (await areLicencesOffered())}
      camps={mayRunCamps(member) && (await areCampsOffered())}
      directorySite={wholeClub ? null : locationId}
      notices={Boolean(member) && (await isUserNoticesAvailable())}
      coachSpace={Boolean(member) && (await isCoachAccountAvailable())}
      avatar={member && (await isStaffAvatarAvailable()) ? STAFF_AVATAR_PAGE : undefined}
    />
  );

  if (legacy) {
    return (
      <div className={clubScope}>
        {nav}
        <PanelCloth capabilities={capabilities} organizationId={organizationId}>
          {children}
        </PanelCloth>
      </div>
    );
  }
  return <ClubFrame nav={nav}>{children}</ClubFrame>;
}
