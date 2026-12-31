import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ClubIcon } from "@/components/club/ClubIcon";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { SkillAthletePanel } from "@/components/skill-levels/SkillAthletePanel";

import { requireSkillsScope } from "../../_lib/skills-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Niveles de la gimnasta | Zaltyko",
  description: "Estado de cada elemento, nivel actual, paso de nivel y diploma.",
  robots: { index: false, follow: false },
};

export default async function OwnerSkillsAthletePage({
  params,
  searchParams,
}: {
  params: Promise<{ athleteId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const athleteId = z.guid().safeParse((await params).athleteId);
  if (!athleteId.success) notFound();
  const { scope, locationId } = await requireSkillsScope({
    path: `/owner/skills/athletes/${athleteId.data}`,
    searchParams: await searchParams,
  });
  const organizationId = scope.organization.id;

  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={locationId}
    >
      <Link
        href={`/owner/athletes?${new URLSearchParams({ organizationId, athleteId: athleteId.data })}`}
        className="mb-1 inline-flex min-h-11 items-center gap-2 font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
      >
        <ClubIcon name="siguiente" className="rotate-90" />
        Su ficha
      </Link>
      <SkillAthletePanel organizationId={organizationId} locationId={locationId} athleteId={athleteId.data} />
    </OwnerWorkspacePageShell>
  );
}
