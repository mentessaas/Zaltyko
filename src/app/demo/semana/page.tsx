import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubDemoBusinessWeek } from "@/components/demo/club/screens-more";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Tu semana · Demo de Zaltyko" };

export default function Page() {
  if (!isNewUiEnabled()) notFound();
  return <ClubDemoBusinessWeek />;
}
