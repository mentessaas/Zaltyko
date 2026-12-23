import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubGymnastsScreen } from "@/components/club/gymnasts/ClubGymnastsScreen";
import { OwnerAthleteIntakeWorkspace } from "@/components/owner-dashboard/OwnerAthleteIntakeWorkspace";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { coachHomeHref, coachWithoutLocationsOrganizationId } from "@/modules/owner-dashboard/domain/coach-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gimnastas | Zaltyko",
  description: "Crea fichas y gestiona la bandeja de gimnastas sin asignación operativa.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional() }).strict();
const newQuerySchema = z.object({
  organizationId: z.guid().optional(),
  locationId: z.guid().optional(),
  q: z.string().trim().max(80).optional(),
  groupId: z.union([z.guid(), z.literal("none")]).optional().catch(undefined),
  status: z.literal("archived").optional().catch(undefined),
});

export default async function OwnerAthletesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/athletes");

  const raw = await searchParams;
  const query = querySchema.safeParse({
    organizationId: typeof raw.organizationId === "string" ? raw.organizationId : undefined,
  });
  if (!query.success) notFound();

  // Redesign: every gymnast, for the whole team. `vista=alta` keeps the
  // previous form, which also creates the family, until the setup is redrawn.
  if (isNewUiEnabled() && raw.vista !== "alta") {
    const filters = newQuerySchema.safeParse(raw);
    if (!filters.success) notFound();
    let clubScope: Awaited<ReturnType<typeof resolveOwnerScope>>;
    try {
      clubScope = await resolveOwnerScope({
        userId: user.id,
        organizationId: filters.data.organizationId,
        locationId: filters.data.locationId,
        surface: "coach_operations",
      });
    } catch (error) {
      const coachOrganizationId = coachWithoutLocationsOrganizationId(error);
      if (coachOrganizationId) redirect(coachHomeHref({ organizationId: coachOrganizationId }));
      if (error instanceof OperationalError) {
        if (error.code === "FORBIDDEN" && !filters.data.organizationId) redirect("/owner/setup");
        if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
      }
      throw error;
    }
    return (
      <ClubGymnastsScreen
        scope={clubScope}
        filters={{ q: filters.data.q, groupId: filters.data.groupId, archived: filters.data.status === "archived" }}
      />
    );
  }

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

  if ((scope.member.role !== "owner" && scope.member.role !== "admin") || scope.member.locationScopeMode !== "all") {
    notFound();
  }

  if (!query.data.organizationId) {
    redirect(`/owner/athletes?organizationId=${encodeURIComponent(scope.organization.id)}`);
  }

  // The page validates only the signed-in Owner/Admin scope. Athlete, family,
  // and group records are fetched after mount from the tenant-checked API.
  return (
    <OwnerWorkspacePageShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <OwnerAthleteIntakeWorkspace
        organizationId={scope.organization.id}
        organizationName={scope.organization.name}
        importHref={`/owner/athletes/import?organizationId=${encodeURIComponent(scope.organization.id)}`}
      />
    </OwnerWorkspacePageShell>
  );
}
