import type { ReactNode } from "react";

import { ClubFrame } from "@/components/club/ClubFrame";
import { ClubNav } from "@/components/club/ClubNav";
import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME } from "@/modules/demo/demo-fixtures";

import { GuideButton } from "./GuideButton";
import type { DemoGuideId } from "./guides";
import type { ClubDemoStep } from "./steps";
import { ClubDemoSteps } from "./ClubDemoSteps";

/** The club as its director sees it. The shell of the panel asks the database what this person can do; here it is known. */
export function ClubDemoShell({ step, guide = step, children }: { step?: ClubDemoStep; guide?: DemoGuideId; children: ReactNode }) {
  return (
    <ClubFrame
      nav={
        <ClubNav
          capabilities={ownerWorkspaceCapabilitiesFor(
            { role: "owner", locationScopeMode: "all" },
            { teamAccessEnabled: true }
          )}
          organizationId={DEMO_ORGANIZATION_ID}
          organizationName={DEMO_ORGANIZATION_NAME}
          demo
        />
      }
    >
      {guide ? <GuideButton id={guide} /> : null}
      {children}
      {step ? <ClubDemoSteps current={step} /> : null}
    </ClubFrame>
  );
}
