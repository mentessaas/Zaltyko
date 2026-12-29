import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { DemoQuery } from "@/components/demo/club/screens";
import { ClubDemoSeason } from "@/components/demo/club/screens-more";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "La temporada de un grupo · Demo de Zaltyko" };

export default async function Page({ searchParams }: { searchParams: Promise<DemoQuery> }) {
  if (!isNewUiEnabled()) notFound();
  return <ClubDemoSeason query={await searchParams} />;
}
