import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { createClient } from "@/lib/supabase/server";
import { areCampsOffered } from "@/modules/camps/application/storage";
import { mayRunCamps } from "@/modules/camps/config";
import { resolveOwnerScope, type OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const querySchema = z.object({ organizationId: z.guid().optional() });
export type CampSearch = Promise<Record<string, string | string[] | undefined>>;

/** Both pages of the camps ask the same: the camps on, signed in, and whoever runs the whole club. */
export async function campPage(search: CampSearch, render: (scope: OwnerScope) => Promise<ReactNode>) {
  if (!(await areCampsOffered())) notFound();
  const query = querySchema.safeParse(await search);
  if (!query.success) notFound();
  const { data: { user } } = await (await createClient(await cookies())).auth.getUser();
  if (!user) redirect("/auth/login");
  let scope: OwnerScope;
  let page: ReactNode;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId });
    if (!mayRunCamps(scope.member)) notFound();
    page = await render(scope);
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId) redirect("/owner/setup");
      if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
    }
    throw error;
  }
  return <ClubShell member={scope.member} organizationId={scope.organization.id} organizationName={scope.organization.name} locationId={null}>{page}</ClubShell>;
}
