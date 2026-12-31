import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { ClubPageEditor } from "@/components/club/page/ClubPageEditor";
import { signInHref } from "@/lib/auth/sign-in-href";
import { createClient } from "@/lib/supabase/server";
import { DISCIPLINES } from "@/modules/club-events/domain/competition";
import { areClubPagesAvailable, clubPageBasics, getOwnClubPage, mayEditClubPage } from "@/modules/club-page/application/club-page";
import { CLUB_PAGE_EDITOR } from "@/modules/club-page/domain/club-page";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { clubPlanDisciplines } from "@/modules/session-plans/application/club-disciplines";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "La ficha del club | Zaltyko", robots: { index: false, follow: false } };

const querySchema = z.object({ organizationId: z.guid().optional() });

/** What the club tells of itself, who finds it and who writes to it (ADR-0042). */
export default async function ClubPageEditorRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await areClubPagesAvailable())) notFound();
  const raw = await searchParams;
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(signInHref(CLUB_PAGE_EDITOR, raw));
  const query = querySchema.safeParse(raw);
  if (!query.success) notFound();
  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId });
  } catch (error) {
    if (error instanceof OperationalError) notFound();
    throw error;
  }
  if (!mayEditClubPage(scope)) notFound();
  const { id, name } = scope.organization;
  const [page, sports, basics] = await Promise.all([getOwnClubPage(id), clubPlanDisciplines(id), clubPageBasics(id)]);
  return (
    <ClubShell member={scope.member} organizationId={id} organizationName={name} locationId={null}>
      <h1 className="text-[31px] font-bold lg:text-[40px]">La ficha del club</h1>
      <p className="mb-7 mt-2 max-w-[56ch] text-lg leading-snug">Tu página dentro de Zaltyko. Tú decides quién la encuentra y quién te escribe: de entrada, nadie.</p>
      <ClubPageEditor key={page.revision} organizationId={id} page={page} club={{ name, sports: sports.map((one) => DISCIPLINES[one]), ...basics }} />
    </ClubShell>
  );
}
