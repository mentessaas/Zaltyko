import type { Metadata } from "next";

import { ClubDemoWeek, type DemoQuery } from "@/components/demo/club/screens";
import { DemoStepper } from "@/components/demo/DemoStepper";
import { OwnerClassesManager } from "@/components/owner-dashboard/OwnerClassesManager";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME, demoClassesBundle } from "@/modules/demo/demo-fixtures";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Clases · Demo de Zaltyko" };

export default async function DemoClassesPage({ searchParams }: { searchParams: Promise<DemoQuery> }) {
  if (isNewUiEnabled()) return <ClubDemoWeek query={await searchParams} />;
  return (
    <OwnerWorkspacePageShell
      demo
      organizationId={DEMO_ORGANIZATION_ID}
      organizationName={DEMO_ORGANIZATION_NAME}
      locationId={null}
    >
      <OwnerClassesManager bundle={demoClassesBundle(new Date())} navigationLocationId={null} coachAssignment={null} />
      <DemoStepper current="clases" />
    </OwnerWorkspacePageShell>
  );
}
