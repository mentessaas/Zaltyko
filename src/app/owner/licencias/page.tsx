import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { LicencesScreen } from "@/components/club/licences/LicencesScreen";
import { createClient } from "@/lib/supabase/server";
import { getLicenceBook } from "@/modules/licences/application/licences";
import { areLicencesEnabled } from "@/modules/licences/config";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Licencias | Zaltyko",
  description: "Quién tiene la licencia de la federación y a quién le falta.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid().optional(),
  ano: z.coerce.number().int().min(2020).max(2100).optional().catch(undefined),
  preparar: z.literal("1").optional().catch(undefined),
});

/** The register of federation licences, for the owner and the administrators with every site. */
export default async function LicencesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!areLicencesEnabled()) notFound();
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/licencias");
  const query = querySchema.safeParse(await searchParams);
  if (!query.success) notFound();
  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId });
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId) redirect("/owner/setup");
      if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
    }
    throw error;
  }
  const book = await getLicenceBook(scope, query.data.ano);
  if (!book) notFound();
  return <LicencesScreen scope={scope} book={book} preparing={query.data.preparar === "1"} />;
}
