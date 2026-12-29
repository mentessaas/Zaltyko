import { sql } from "drizzle-orm";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { OfficialDocs } from "@/components/club/docs/OfficialDocs";
import { db } from "@/db";
import { createClient } from "@/lib/supabase/server";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { DOC_COUNTRIES } from "@/modules/official-docs/links";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Documentos oficiales | Zaltyko",
  description: "El programa, las reglas y el calendario de tu federación, en su web.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid().optional(),
  pais: z.string().toUpperCase().refine((code) => DOC_COUNTRIES.includes(code)).optional().catch(undefined),
});

/** For everybody who works in the club: there is nothing of the club in it but its country. */
export default async function OfficialDocsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isNewUiEnabled()) notFound();
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/documentos");
  const query = querySchema.safeParse(await searchParams);
  if (!query.success) notFound();
  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId, surface: "coach_operations" });
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId) redirect("/owner/setup");
      if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
    }
    throw error;
  }
  const { rows } = await db.execute(sql`select country_code from zaltyko.organizations where id = ${scope.organization.id}::uuid`);
  const code = String(rows[0]?.country_code ?? "ES").toUpperCase();
  const own = DOC_COUNTRIES.includes(code) ? code : "ES";
  return (
    <ClubShell member={scope.member} organizationId={scope.organization.id} organizationName={scope.organization.name} locationId={scope.selectedLocationId}>
      <OfficialDocs organizationId={scope.organization.id} country={query.data.pais ?? own} own={own} today={new Date().toISOString().slice(0, 10)} />
    </ClubShell>
  );
}
