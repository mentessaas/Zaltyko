import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubLibrary } from "@/components/club/library/ClubLibrary";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { db } from "@/db";
import { ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG } from "@/modules/element-library/animation/config";
import {
  isElementLibraryAvailableForPage,
  listPublishedCatalogDisciplines,
} from "@/modules/element-library/application/element-library-service";

import { listMacrosOf } from "@/modules/group-season/application/season-service";
import { sportOfWho } from "@/modules/group-season/domain/macro/answers";
import { clubPlanDisciplines } from "@/modules/session-plans/application/club-disciplines";
import { fromSessionPlanDiscipline } from "@/modules/shared/domain/discipline-keys";

import { requireSkillsScope } from "../_lib/skills-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Biblioteca de elementos | Zaltyko",
  description: "Grupo y valor de cada elemento según el Código de Puntuación, con las notas técnicas de tu academia.",
  robots: { index: false, follow: false },
};

export default async function OwnerElementLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { userId, scope, locationId } = await requireSkillsScope({
    path: "/owner/skills/biblioteca",
    searchParams: await searchParams,
  });
  // Sin la bandera, sin las tablas o sin las columnas de enlace, la página no existe.
  if (!(await isElementLibraryAvailableForPage(db))) notFound();
  const organizationId = scope.organization.id;
  const [published, own] = await Promise.all([listPublishedCatalogDisciplines(db), clubPlanDisciplines(organizationId)]);
  // Primero lo que entrena el club: uno de rítmica no empieza por el salto de artística.
  const trained = new Set<string | null>(own.map(fromSessionPlanDiscipline));
  const disciplines = [...published].sort((left, right) => Number(trained.has(right)) - Number(trained.has(left)));
  // The groups that prepare a competition, to take an element to the plan of one of them.
  const today = new Date().toISOString().slice(0, 10);
  const seasons = ((await listMacrosOf(userId, organizationId)) ?? []).filter(({ answers }) => answers.to >= today).map(({ groupId, group, locationId: site, answers }) => ({
    name: group,
    discipline: { gaf: "artistic_female", gam: "artistic_male", gr: "rhythmic" }[sportOfWho(answers.who)],
    href: `/owner/attendance/temporada?${new URLSearchParams({ organizationId, locationId: site, groupId })}`,
  }));

  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={locationId}
    >
      <ClubLibrary
        organizationId={organizationId}
        locationId={locationId}
        disciplines={disciplines}
        seasons={seasons}
        animations={process.env[ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG] === "true"}
      />
    </OwnerWorkspacePageShell>
  );
}
