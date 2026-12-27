import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { BusinessWeek } from "@/components/club/week/BusinessWeek";
import { createClient } from "@/lib/supabase/server";
import { getBusinessWeek } from "@/modules/business-week/application/business-week";
import { BUSINESS_WEEK_PAGE, isBusinessWeekEnabled, isBusinessWeekOffered } from "@/modules/business-week/config";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tu semana | Zaltyko",
  description: "Una cosa que hacer por tu club, con el mensaje escrito.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional() });

/** «Tu semana», for the owner and the administrators with every site. */
export default async function BusinessWeekPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isBusinessWeekEnabled()) notFound();
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  const query = querySchema.safeParse(await searchParams);
  if (!query.success) notFound();
  // The email of the Monday brings her here: whoever has to sign in comes back, and to the same club.
  if (!user) redirect(`/auth/login?${new URLSearchParams({ next: query.data.organizationId ? `${BUSINESS_WEEK_PAGE}?${new URLSearchParams({ organizationId: query.data.organizationId })}` : BUSINESS_WEEK_PAGE })}`);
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
  if (!isBusinessWeekOffered(scope.member)) notFound();
  const week = await getBusinessWeek(scope);
  return (
    <ClubShell member={scope.member} organizationId={scope.organization.id} organizationName={scope.organization.name} locationId={null}>
      <BusinessWeek key={`${scope.organization.id} ${week.day}`} week={week} />
    </ClubShell>
  );
}
