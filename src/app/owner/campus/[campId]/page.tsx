import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { CampPanel } from "@/components/club/camps/CampPanel";
import { getCamp } from "@/modules/camps/application/camps";
import { campUrl } from "@/modules/camps/application/rounds";
import { sportWords } from "@/modules/club-rules/domain/rules";

import { campPage, type CampSearch } from "../camp-page";

export const dynamic = "force-dynamic";
/** Its name is not in the title of the tab: it is the same for all of them. */
export const metadata: Metadata = { title: "Campus | Zaltyko", description: "Un campus del club.", robots: { index: false, follow: false } };

export default async function CampDetailPage({ params, searchParams }: { params: Promise<{ campId: string }>; searchParams: CampSearch }) {
  const { campId } = await params;
  if (!z.guid().safeParse(campId).success) notFound();
  return campPage(searchParams, async (scope) => {
    const found = await getCamp(scope, campId);
    if (!found) notFound();
    const { country, ...rest } = found;
    return <CampPanel organizationId={scope.organization.id} sportName={sportWords(country)[rest.camp.sport]} url={campUrl(rest.camp.token)} {...rest} />;
  });
}
