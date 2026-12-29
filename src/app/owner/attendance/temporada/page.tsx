import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { GroupSeason } from "@/components/club/season/GroupSeason";
import { db } from "@/db";
import { createClient } from "@/lib/supabase/server";
import { ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG } from "@/modules/element-library/animation/config";
import { isElementLibraryAvailableForPage } from "@/modules/element-library/application/element-library-service";
import { getGroupSeason, isSeasonOffered, startingAnswers } from "@/modules/group-season/application/season-service";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "La temporada del grupo | Zaltyko",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid(),
  locationId: z.guid(),
  groupId: z.guid(),
  /** The class whose plan she came from, to go back to it. */
  sessionId: z.guid().optional(),
  /** Its other page: what they take to the competition. */
  ver: z.literal("ejercicios").optional(),
  /** An element that she brings from the library: its apparatus and its number in the Code. */
  elemento: z.string().max(40).regex(/^[a-z_]+:[0-9IVX.]+$/).optional().catch(undefined),
});

/** The season of a group: for the direction and for the coaches of its site, as the plans of its classes. */
export default async function GroupSeasonPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { organizationId, locationId, groupId, sessionId, ver, elemento } = await searchParams;
  const query = querySchema.safeParse({ organizationId, locationId, groupId, sessionId, ver, elemento });
  if (!query.success || !(await isSeasonOffered())) notFound();
  const at = { organizationId: query.data.organizationId, locationId: query.data.locationId };
  const address = new URLSearchParams({ ...at, groupId: query.data.groupId, ...(query.data.sessionId ? { sessionId: query.data.sessionId } : {}) });

  const pages = { year: `/owner/attendance/temporada?${address}`, routines: `/owner/attendance/temporada?${address}&ver=ejercicios` };
  const showing = query.data.ver ? "routines" : "year";

  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(pages[showing])}`);

  const found = await readSeason(user.id, query.data.groupId, at);
  if (!found) notFound();
  const { scope, view, look } = found;
  const library = await isElementLibraryAvailableForPage(db);
  const club = scope.member.role !== "coach";
  const [apparatus, fig] = query.data.elemento?.split(":") ?? [];
  return (
    <ClubShell member={scope.member} organizationId={scope.organization.id} organizationName={scope.organization.name} locationId={at.locationId}>
      <GroupSeason
        key={view.group.id}
        {...at}
        group={view.group}
        look={look}
        today={view.today}
        saved={view.saved}
        start={startingAnswers(view)}
        country={view.known.country}
        sports={view.known.sports}
        sessions={view.sessions}
        written={view.written}
        showing={showing}
        pages={pages}
        element={apparatus && fig ? { apparatus, fig } : undefined}
        library={library ? { animations: process.env[ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG] === "true" } : undefined}
        back={
          query.data.sessionId
            ? { href: `/owner/attendance/plan?${new URLSearchParams({ ...at, sessionId: query.data.sessionId })}`, label: "Volver al plan de la clase" }
            : club
              ? { href: `/owner/club?${new URLSearchParams({ organizationId: at.organizationId })}`, label: "Volver a Club" }
              : { href: `/owner/calendar?${new URLSearchParams(at)}`, label: "Volver al horario" }
        }
      />
    </ClubShell>
  );
}

/** Not her club, not her site, no such group or no season for it: the same page for all of them. */
async function readSeason(userId: string, groupId: string, at: { organizationId: string; locationId: string }) {
  try {
    const scope = await resolveOwnerScope({ userId, ...at, surface: "coach_operations" });
    const [view, looks] = await Promise.all([
      getGroupSeason({ actor: { userId, memberId: scope.member.id }, groupId, query: at }),
      getAcademyLooks(at.organizationId),
    ]);
    const look = looks.get(groupId);
    return look ? { scope, view, look } : null;
  } catch (error) {
    if (error instanceof OperationalError) return null;
    throw error;
  }
}
