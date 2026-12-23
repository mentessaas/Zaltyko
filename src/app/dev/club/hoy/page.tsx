import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubNav } from "@/components/club/ClubNav";
import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubToday } from "@/components/club/today/ClubToday";
import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";

import { sampleDay } from "./sample-day";

export const metadata: Metadata = {
  title: "Hoy, con datos inventados",
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

/** Development tool, like /dev/club: 404 on every deployment. `?rol=coach`, `?dia=vacio`, `?dia=doble`. */
export default async function ClubTodayShowcasePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV) notFound();
  const { rol, dia } = await searchParams;
  const coach = rol === "coach";
  const now = new Date();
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
        <ClubToday
          organizationId={organizationId}
          classes={dia === "vacio" ? [] : sampleDay(now, dia === "doble")}
          readAt={now.toISOString()}
          timezone="Europe/Madrid"
          pending={
            coach
              ? null
              : {
                  requests: 2,
                  request: { name: "Julia", birthYear: 2018, askedBy: "Carmen Ortiz" },
                  missingLists: 2,
                  missingListId: "ayer",
                  owed: [{ currency: "EUR", families: 3, cents: 18_600 }],
                }
          }
          links={{ schedule: "#horario", requests: "#solicitudes", fees: "#cobros" }}
        />
      </main>
    </ClubRoot>
  );
}
