import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubNoticesScreen } from "@/components/club/notices/ClubNoticesScreen";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Avisos a las familias | Zaltyko",
  description: "Escribe a las familias de tu club y mira qué han contestado.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid().optional(),
  locationId: z.guid().optional().catch(undefined),
});

/** Writing to the families. It exists only with the redesign and with the answers on. Management only. */
export default async function OwnerNoticesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isNewUiEnabled() || !(await areFamilyAnswersAvailable())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/avisos");

  const query = querySchema.safeParse(await searchParams);
  if (!query.success) notFound();
  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, ...query.data });
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId)
        redirect("/owner/setup");
      if (
        [
          "FORBIDDEN",
          "LOCATION_SCOPE_DENIED",
          "INVALID_RELATION",
          "NOT_FOUND",
        ].includes(error.code)
      )
        notFound();
    }
    throw error;
  }
  if (scope.locations.length === 0) notFound();
  return <ClubNoticesScreen scope={scope} userId={user.id} />;
}
