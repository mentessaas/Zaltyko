import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubHomeScreen } from "@/components/club/home/ClubHomeScreen";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Club | Zaltyko",
  description: "Los maillots, el equipo, el plan y los datos de tu club.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid().optional(),
  /** What to open on arrival: the next step of Hoy brings her to the invitation; without groups, to create the first. */
  abrir: z.enum(["equipo", "grupo", "pruebas"]).optional().catch(undefined),
});

/** New with the redesign: it does not exist while the switch is off. Management only. */
export default async function OwnerClubPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isNewUiEnabled()) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/club");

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
  return <ClubHomeScreen scope={scope} userId={user.id} inviting={query.data.abrir === "equipo"} newGroup={query.data.abrir === "grupo"} openTrials={query.data.abrir === "pruebas"} />;
}
