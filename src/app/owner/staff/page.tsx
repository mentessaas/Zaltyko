import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { OwnerStaffManager } from "@/components/owner-dashboard/OwnerStaffManager";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { isCanonicalTeamAccessAvailable } from "@/modules/staff/application/canonical-team-access";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Equipo | Zaltyko",
  description: "Organiza a las personas que forman parte de tu club.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional() }).strict();

export default async function OwnerStaffPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/staff");

  const raw = await searchParams;
  const query = querySchema.safeParse({
    organizationId: typeof raw.organizationId === "string" ? raw.organizationId : undefined,
  });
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

  // The names stay with the owner of every site. Who may only invite (administration of every site, coordination) does it
  // in Club: this page used to repeat it.
  const { role, locationScopeMode } = scope.member;
  const ownerAll = role === "owner" && locationScopeMode === "all";
  const invites = ((role === "owner" || role === "admin") && locationScopeMode === "all") || role === "manager";
  const teamAccessAvailable = invites && isNewUiEnabled() ? await isCanonicalTeamAccessAvailable() : false;
  if (!ownerAll && !teamAccessAvailable) notFound();
  const clubHref = `/owner/club?${new URLSearchParams({ organizationId: scope.organization.id })}`;
  if (!ownerAll) redirect(clubHref);

  if (!query.data.organizationId) {
    redirect(`/owner/staff?organizationId=${encodeURIComponent(scope.organization.id)}`);
  }

  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
    >
      <OwnerStaffManager
        key={`staff:${scope.organization.id}`}
        organizationId={scope.organization.id}
        clubHref={teamAccessAvailable ? clubHref : null}
      />
    </OwnerWorkspacePageShell>
  );
}
