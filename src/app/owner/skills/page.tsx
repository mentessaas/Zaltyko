import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";

import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { SkillTemplatesManager } from "@/components/skill-levels/SkillTemplatesManager";
import { db } from "@/db";
import { groups } from "@/db/zaltyko-schema";
import { isElementLibraryAvailableForPage } from "@/modules/element-library/application/element-library-service";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { requireSkillsScope } from "./_lib/skills-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Niveles | Zaltyko",
  description: "Los niveles de tu club y lo que ya le sale a cada gimnasta.",
  robots: { index: false, follow: false },
};

export default async function OwnerSkillsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { scope, locationId } = await requireSkillsScope({
    path: "/owner/skills",
    searchParams: await searchParams,
  });
  const organizationId = scope.organization.id;
  // unbounded-read-ok: grupos activos de una sede, acotados por limit.
  const siteGroups = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(
      and(
        eq(groups.organizationId, organizationId),
        eq(groups.locationId, locationId),
        eq(groups.status, "active")
      )
    )
    .orderBy(asc(groups.name))
    .limit(100);
  // El acceso a la biblioteca solo aparece cuando está activada e instalada.
  const libraryAvailable = await isElementLibraryAvailableForPage(db);

  const query = (extra: Record<string, string> = {}) =>
    new URLSearchParams({ organizationId, locationId, ...extra }).toString();

  const looks = await getAcademyLooks(organizationId);
  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={locationId}
    >
      {scope.locations.length > 1 ? (
        <nav aria-label="Sede" className="mb-3 flex flex-wrap gap-1.5">
          {scope.locations.map((location) => (
            <Link
              key={location.id}
              href={`/owner/skills?${new URLSearchParams({ organizationId, locationId: location.id })}`}
              aria-current={location.id === locationId ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
            >
              {location.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <SkillTemplatesManager
        key={locationId}
        organizationId={organizationId}
        locationId={locationId}
        libraryHref={libraryAvailable ? `/owner/skills/biblioteca?${query()}` : null}
        groups={siteGroups.map(({ id, name }) => ({ id, name, href: `/owner/skills/evaluate?${query({ groupId: id })}`, look: looks.get(id) ?? null }))}
      />
    </OwnerWorkspacePageShell>
  );
}
