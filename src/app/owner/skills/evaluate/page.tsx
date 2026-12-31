import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ClubIcon } from "@/components/club/ClubIcon";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { SkillRosterEvaluator } from "@/components/skill-levels/SkillRosterEvaluator";
import { isCoachRole } from "@/modules/owner-dashboard/domain/coach-access";

import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { requireSkillsScope } from "../_lib/skills-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Evaluar niveles | Zaltyko",
  description: "Marca varias gimnastas a la vez y consulta el progreso del grupo.",
  robots: { index: false, follow: false },
};

const sourceSchema = z.object({
  groupId: z.guid().optional(),
  sessionId: z.guid().optional(),
  templateId: z.guid().optional(),
});

export default async function OwnerSkillsEvaluatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { scope, locationId, raw } = await requireSkillsScope({
    path: "/owner/skills/evaluate",
    searchParams: await searchParams,
  });
  const source = sourceSchema.safeParse({
    groupId: raw.groupId,
    sessionId: raw.sessionId,
    templateId: raw.templateId,
  });
  // Exactamente un origen: un grupo o una sesión.
  if (!source.success || Boolean(source.data.groupId) === Boolean(source.data.sessionId)) notFound();
  const organizationId = scope.organization.id;
  const context = new URLSearchParams({ organizationId, locationId }).toString();

  const look = source.data.groupId ? ((await getAcademyLooks(organizationId)).get(source.data.groupId) ?? null) : null;

  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={locationId}
    >
      <Link
        href={source.data.sessionId ? `/owner/attendance?${context}` : `/owner/skills?${context}`}
        className="mb-1 inline-flex min-h-11 items-center gap-2 font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
      >
        <ClubIcon name="siguiente" className="rotate-90" />
        {source.data.sessionId ? "Volver a la clase" : "Volver a los niveles"}
      </Link>
      <SkillRosterEvaluator
        organizationId={organizationId}
        locationId={locationId}
        source={
          source.data.groupId
            ? { kind: "group", id: source.data.groupId }
            : { kind: "session", id: source.data.sessionId! }
        }
        initialTemplateId={source.data.templateId ?? null}
        look={look}
        chooseHref={isCoachRole(scope.member.role) ? null : `/owner/skills?${context}`}
      />
    </OwnerWorkspacePageShell>
  );
}
