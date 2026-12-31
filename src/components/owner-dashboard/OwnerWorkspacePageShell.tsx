import type { ReactNode } from "react";

import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubShell } from "@/components/club/ClubShell";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

import { OwnerWorkspaceNavigation } from "./OwnerWorkspaceNavigation";
import { isCanonicalTeamAccessAvailableCached } from "@/modules/staff/application/canonical-team-access";

import { ownerWorkspaceCapabilitiesFor } from "./owner-workspace-capabilities";

type MemberCapabilities = Readonly<{
  role: string;
  locationScopeMode: string;
}>;

const previewCapabilities = {
  canManageOrganizationAthletes: true,
  canManageFinancials: true,
  canManageSubscription: true,
  canManageStaffProfiles: true,
  canManageTeamAccess: false,
  coachOperationsOnly: false,
} as const;

/** Roles that may manage team invitations (O3) when the feature is available. */
function mayManageTeamAccess(member: MemberCapabilities): boolean {
  return ((member.role === "owner" || member.role === "admin") && member.locationScopeMode === "all") || member.role === "manager";
}

type NavigationProps = {
  capabilities?: ReturnType<typeof ownerWorkspaceCapabilitiesFor>;
  organizationId?: string | null;
  locationId?: string | null;
  organizationName?: string | null;
  previewMode: boolean;
};

/**
 * Server-only: reads the cached team-access availability (flag AND the exact
 * reviewed schema) before granting the Equipo entry. Only rendered when the
 * flag is on and the member may manage invitations, so every other page,
 * preview and test keeps the synchronous shell.
 */
async function TeamAwareNavigation({ member, ...props }: Omit<NavigationProps, "capabilities"> & { member: MemberCapabilities }) {
  const capabilities = ownerWorkspaceCapabilitiesFor(member, {
    teamAccessEnabled: await isCanonicalTeamAccessAvailableCached(),
  });
  return <OwnerWorkspaceNavigation capabilities={capabilities} {...props} />;
}

export function OwnerWorkspacePageShell({
  children,
  member,
  organizationId,
  locationId,
  organizationName,
  previewMode = false,
  demo = false,
  redrawn = false,
}: {
  children: ReactNode;
  member?: MemberCapabilities | null;
  organizationId?: string | null;
  locationId?: string | null;
  /** Nombre de la academia que la página ya autorizó; solo rotula el lateral. */
  organizationName?: string | null;
  previewMode?: boolean;
  /** Demo pública (/demo): implica vista previa y navegación hacia /demo. */
  demo?: boolean;
  /** Made with the pieces of `components/club`: it needs no `club-old`, and writes no `<main>` of its own. */
  redrawn?: boolean;
}) {
  const preview = previewMode || demo;
  // Redesign: the screens that are not redrawn yet hang from the new menu.
  if (!preview && isNewUiEnabled()) {
    if (redrawn) {
      return (
        <ClubShell member={member} organizationId={organizationId} locationId={locationId} organizationName={organizationName}>
          {children}
        </ClubShell>
      );
    }
    return (
      <ClubShell legacy member={member} organizationId={organizationId} locationId={locationId} organizationName={organizationName}>
        <div id="owner-workspace-content" tabIndex={-1} className="min-h-screen pb-28 outline-none lg:pb-0">
          {children}
        </div>
      </ClubShell>
    );
  }
  const checkTeamAccess = !preview && Boolean(member) && process.env.ZALTYKO_TEAM_ACCESS_ENABLED === "true"
    && mayManageTeamAccess(member!);
  const capabilities = preview
    ? previewCapabilities
    : member
      ? ownerWorkspaceCapabilitiesFor(member)
      : undefined;

  return (
    <div className="min-h-screen bg-z-canvas text-z-ink">
      {checkTeamAccess ? (
        <TeamAwareNavigation member={member!} organizationId={organizationId} locationId={locationId} organizationName={organizationName} previewMode={previewMode} />
      ) : (
        <OwnerWorkspaceNavigation
          capabilities={capabilities}
          organizationId={organizationId}
          locationId={locationId}
          organizationName={organizationName}
          previewMode={preview}
          demo={demo}
        />
      )}
      <div
        id="owner-workspace-content"
        tabIndex={-1}
        className="peer-data-[owner-sidebar]:pb-24 xl:peer-data-[owner-sidebar]:pb-0 xl:peer-data-[owner-sidebar]:pl-[248px]"
      >
        {redrawn ? (
          <ClubRoot>
            <main className="mx-auto max-w-[1336px] px-4 pb-16 pt-5 lg:px-7">{children}</main>
          </ClubRoot>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
