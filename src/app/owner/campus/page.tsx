import type { Metadata } from "next";

import { CampsHome } from "@/components/club/camps/CampsHome";
import { listCamps } from "@/modules/camps/application/camps";
import { sportWords } from "@/modules/club-rules/domain/rules";

import { campPage, type CampSearch } from "./camp-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Campus | Zaltyko", description: "Los campus del club.", robots: { index: false, follow: false } };

export default function CampsPage({ searchParams }: { searchParams: CampSearch }) {
  return campPage(searchParams, async (scope) => {
    const { country, ...rest } = await listCamps(scope);
    return <CampsHome organizationId={scope.organization.id} words={sportWords(country)} {...rest} />;
  });
}
