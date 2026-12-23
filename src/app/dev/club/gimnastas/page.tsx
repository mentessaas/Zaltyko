import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubNav } from "@/components/club/ClubNav";
import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubGymnasts } from "@/components/club/gymnasts/ClubGymnasts";
import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";

import { sampleGymnasts } from "./sample-gymnasts";

export const metadata: Metadata = {
  title: "Gimnastas, con datos inventados",
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

/** Development tool, like /dev/club: 404 on every deployment. `?rol=coach`. */
export default async function ClubGymnastsShowcasePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV) notFound();
  const coach = (await searchParams).rol === "coach";
  const organizationId = "00000000-0000-4000-8000-000000000001";
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      <ClubNav
        capabilities={ownerWorkspaceCapabilitiesFor({ role: coach ? "coach" : "owner", locationScopeMode: "all" })}
        organizationId={organizationId}
        organizationName="Club Gimnasia Marea"
      />
      <main
        id="owner-workspace-content"
        className="mx-auto max-w-[1336px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 lg:px-7 lg:pb-16 lg:pt-5"
      >
        <ClubGymnasts
          scope={{ organizationId, locationId: null, coach, canPlace: !coach, timezones: { l: "Europe/Madrid" } }}
          initial={sampleGymnasts(new Date(), coach)}
          sites={[]}
        />
      </main>
    </ClubRoot>
  );
}
