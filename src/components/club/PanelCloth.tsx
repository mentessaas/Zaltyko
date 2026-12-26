"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { PortalLook } from "@/components/ui/portal-look";
import type { OwnerWorkspaceCapabilities } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { clubSections } from "@/lib/club-ui/sections";

import { clubScope } from "./ClubRoot";
import { STAGES } from "./EmptyStage";
import { groupVars } from "./Leotard";

/** Dresses the screens that are not redrawn yet: the heading takes the cloth of its section (club.css). */
export function PanelCloth({
  capabilities,
  organizationId,
  children,
}: {
  capabilities?: OwnerWorkspaceCapabilities;
  organizationId?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const sections = clubSections({ capabilities, organizationId, locationId: null, pathname });
  const section = sections.find(({ active }) => active)?.id ?? "club";
  return (
    <PortalLook scope={clubScope}>
      <div style={groupVars(STAGES[section].look)} className="club-old club-panel">
        {children}
      </div>
    </PortalLook>
  );
}
