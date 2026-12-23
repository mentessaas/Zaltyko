import type { ReactNode } from "react";

import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { isCanonicalTeamAccessAvailableCached } from "@/modules/staff/application/canonical-team-access";

import { ClubNav } from "./ClubNav";
import { ClubRoot, clubScope } from "./ClubRoot";

interface ClubShellProps {
  children: ReactNode;
  member?: Readonly<{ role: string; locationScopeMode: string }> | null;
  organizationId?: string | null;
  organizationName?: string | null;
  locationId?: string | null;
  /** A screen that is not redrawn yet: it brings its own look and only takes the menu. */
  legacy?: boolean;
}

/**
 * The frame of the redesigned club: one menu with five sections. Server-only.
 * `--club-tabs-height` is what the menu covers at the bottom of a phone.
 */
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
      directorySite={wholeClub ? null : locationId}
    />
  );

  if (legacy) {
    return (
      <>
        <div className={clubScope}>{nav}</div>
        {children}
      </>
    );
  }
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      {nav}
      <main
        id="owner-workspace-content"
        tabIndex={-1}
        className="mx-auto max-w-[1336px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 outline-none lg:px-7 lg:pb-16 lg:pt-5"
      >
        {children}
      </main>
    </ClubRoot>
  );
}
