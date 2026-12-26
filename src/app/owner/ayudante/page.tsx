import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { Assistant } from "@/components/assistant/Assistant";
import { ClubShell } from "@/components/club/ClubShell";
import { db } from "@/db";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { getAssistantStatus, isAssistantAvailable } from "@/modules/assistant/application/storage";
import { assistantProvider, assistantTerms, ASSISTANT_TOOLS, isAssistantNamesOn, isToolOpen, mayUseTool } from "@/modules/assistant/domain/assistant";
import { QUESTIONS, questionsFor } from "@/modules/assistant/domain/questions";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { isAthleteProgressAvailableForPage } from "@/modules/athlete-progress/application/athlete-progress-service";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ayudante | Zaltyko",
  description: "Pregunta por tu club, ordena una lista o deja que te escriba un aviso.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional(), locationId: z.guid().optional().catch(undefined),
  /** What to open on arrival: Avisos brings her to write one. */
  hacer: z.enum(["aviso"]).optional().catch(undefined),
});

/** The included assistant. It exists only with the redesign, its flag, a key and its tables. */
export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const provider = assistantProvider();
  if (!isNewUiEnabled() || !provider || !(await isAssistantAvailable())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/ayudante");

  const query = querySchema.safeParse(await searchParams);
  if (!query.success) notFound();
  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId, locationId: query.data.locationId, surface: "coach_operations" });
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId) redirect("/owner/setup");
      if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
    }
    throw error;
  }

  const [status, notes, answers] = await Promise.all([
    getAssistantStatus(scope.organization.id),
    isAthleteProgressAvailableForPage(db),
    areFamilyAnswersAvailable(),
  ]);
  const { member } = scope;
  return (
    <ClubShell
      member={member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <Assistant
        key={scope.organization.id}
        organizationId={scope.organization.id}
        sites={scope.locations.map(({ id, name }) => ({ id, name }))}
        siteId={scope.selectedLocationId}
        wholeClub={scope.canViewOrganizationAggregate}
        tools={ASSISTANT_TOOLS.filter(
          (tool) => mayUseTool(tool, member) && isToolOpen(tool) && (tool !== "progress_note" || notes)
        )}
        questions={questionsFor(member.role).map((id) => ({ id, label: QUESTIONS[id].label }))}
        status={status}
        start={query.data.hacer === "aviso" ? "notice" : undefined}
        noticesPath={answers ? "/owner/avisos" : "/owner/familias"}
        terms={{ version: assistantTerms(), provider: provider.id, names: isAssistantNamesOn() }}
        may={{ accept: member.role === "owner", withdraw: member.role === "owner" || (member.role === "admin" && member.locationScopeMode === "all") }}
      />
    </ClubShell>
  );
}
