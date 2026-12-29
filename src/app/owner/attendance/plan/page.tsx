import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { libraryFor } from "@/app/entrenadora/_lib/library";
import { ClubShell } from "@/components/club/ClubShell";
import { ClassPlan } from "@/components/club/plan/ClassPlan";
import { classDay, clock } from "@/components/club/today/day";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { isClassBuilderEnabled } from "@/modules/class-builder/config";
import { getCoachPlan, isCoachAccountAvailable, listCoachPlans } from "@/modules/coach-account/application/coach-account";
import { getSeasonOfClass } from "@/modules/group-season/application/season-service";
import { classDay as seasonDay } from "@/modules/group-season/domain/class-day";
import { getClubDay } from "@/modules/owner-dashboard/application/club-day";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { clubPlanDisciplines } from "@/modules/session-plans/application/club-disciplines";
import { getSessionPlan } from "@/modules/session-plans/application/session-plan-service";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plan de la clase | Zaltyko",
  robots: { index: false, follow: false },
};

const querySchema = z.object({
  organizationId: z.guid(),
  locationId: z.guid(),
  sessionId: z.guid(),
  /** One of the plans of whoever is looking, to start from it. */
  mio: z.guid().optional(),
});

const list = new Intl.ListFormat("es", { type: "conjunction" });

/**
 * What only she sees of her own account: it is asked for with the user of the
 * session and it never decides what she may do in the club. Whatever goes wrong
 * there, the plan of the class opens without it.
 */
async function fromHerAccount<T>(read: () => Promise<T>, without: T): Promise<T> {
  return (await isCoachAccountAvailable()) ? orWithout("class_plan.coach_account_failed", read, without) : without;
}

/** A help of the page, never the page: whatever goes wrong with it, the plan of the class opens without it. */
async function orWithout<T>(event: string, read: () => T | Promise<T>, without: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof OperationalError)) logger.error(event, error instanceof Error ? new Error(error.name) : undefined);
    return without;
  }
}

/** What the page needs, or null for who has nothing to see here. */
async function readClassPlan(
  userId: string,
  { sessionId, mio, ...at }: { organizationId: string; locationId: string; sessionId: string; mio?: string }
) {
  try {
    const scope = await resolveOwnerScope({ userId, ...at, surface: "coach_operations" });
    const view = await getSessionPlan({ actor: { userId, memberId: scope.member.id }, sessionId, query: at });
    const startable = !view.plan && !view.session.cancelled;
    const [classes, disciplines, mine, copied, season] = await Promise.all([
      getClubDay({ scope, sessionIds: [sessionId] }),
      clubPlanDisciplines(at.organizationId),
      startable ? fromHerAccount(() => listCoachPlans(userId), []) : [],
      startable && mio ? fromHerAccount(() => getCoachPlan(userId, mio), null) : null,
      orWithout("class_plan.season_failed", () => getSeasonOfClass({ ...at, sessionId }), null),
    ]);
    const item = classes.find(({ id }) => id === sessionId);
    if (!item) return null;
    const minutes = Math.round((Date.parse(item.endsAt) - Date.parse(item.startsAt)) / 60_000);
    // Only while the class is still to be written: what was done is in its plan.
    const answers = startable ? season?.answers : null;
    const today = answers ? await orWithout("class_plan.season_failed", () => seasonDay(answers, season!.date, minutes), null) : null;
    const library = view.libraryAvailable ? await libraryFor(disciplines) : { library: [], animations: false };
    return { scope, view, item, disciplines, library, mine, copied, season, minutes, today };
  } catch (error) {
    // Not her club, not her site, no such class or no plans here: the same page for all of them.
    if (error instanceof OperationalError) return null;
    throw error;
  }
}

/** The plan of one class of the club, for the direction and for its coaches. */
export default async function ClassPlanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { organizationId, locationId, sessionId, mio } = await searchParams;
  const query = querySchema.safeParse({ organizationId, locationId, sessionId, mio });
  if (!query.success) notFound();
  const at = { organizationId: query.data.organizationId, locationId: query.data.locationId };
  const address = new URLSearchParams({ ...at, sessionId: query.data.sessionId });
  // Before the redesign the plan is inside the list of the class.
  if (!isNewUiEnabled()) redirect(`/owner/attendance?${address}`);
  const here = `/owner/attendance/plan?${address}`;

  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(here)}`);

  const readAt = new Date();
  const found = await readClassPlan(user.id, query.data);
  if (!found) notFound();
  const { scope, view, item, copied, season, minutes, today } = found;
  // Only who does not compete has classes made from the library.
  const day = today?.kind === "play" ? today : null;
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={at.locationId}
    >
      <ClassPlan
        {...at}
        name={item.name}
        look={item.look}
        when={[
          classDay(item, readAt),
          `${clock(item.startsAt, item.timezone)} a ${clock(item.endsAt, item.timezone)}`,
          item.place,
          ...(item.coachNames.length ? [`con ${list.format(item.coachNames)}`] : []),
        ].join(", ")}
        view={view}
        disciplines={found.disciplines}
        {...found.library}
        builder={
          isClassBuilderEnabled()
            ? { minutes: day?.minutes ?? minutes, girls: item.gymnasts.length, ...(day?.builder ? { season: day.builder } : {}) }
            : undefined
        }
        season={
          season && {
            groupName: season.groupName,
            href: `/owner/attendance/temporada?${new URLSearchParams({ ...at, groupId: season.groupId, sessionId: query.data.sessionId })}`,
            ready: season.answers !== null,
            day: today,
            country: season.country,
          }
        }
        mine={found.mine}
        copied={
          copied && {
            title: copied.title,
            focus: copied.focus,
            // They are «notas para ti»: she did not write them for the club.
            note: null,
            keptNote: Boolean(copied.note),
            blocks: copied.blocks.map(({ catalogLink, ...block }) => ({
              ...block,
              // Only what the library of the club still has.
              catalogLink: view.libraryAvailable && catalogLink?.status === "current" ? catalogLink : null,
            })),
          }
        }
        here={here}
        back={`${scope.member.role === "coach" ? "/owner/attendance" : "/owner"}?${address}`}
      />
    </ClubShell>
  );
}
