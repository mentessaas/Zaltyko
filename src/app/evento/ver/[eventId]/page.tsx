import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { clubOf } from "@/app/entrenadora/_lib/coach-user";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { EventSeason } from "@/components/club/events/EventSeason";
import { OpenEvent } from "@/components/club/events/OpenEvent";
import { EVENT_LOOKS, whenText } from "@/components/club/events/words";
import { WebFrame, webWidth } from "@/components/club/web/WebFrame";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { participationOf } from "@/modules/club-events/application/follow";
import { clubsThatMayJoin } from "@/modules/club-events/application/joined";
import { getOpenEvent } from "@/modules/club-events/application/open";
import { seasonChoices } from "@/modules/club-events/application/season";
import { OPEN_EVENT_PATH } from "@/modules/club-events/domain/open-event";
import { todayIn } from "@/modules/scheduling/domain/calendar";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ eventId: string }> };

const read = cache(async (eventId: string) => {
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { user, event: await getOpenEvent(user?.id ?? null, eventId) };
});

/** Named only when anybody may open it; search engines, only once somebody has looked at who organises it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { event } = await read((await params).eventId);
  const named = event?.indexed;
  return {
    title: named ? `${event.poster.title} | Zaltyko` : "Un evento | Zaltyko",
    ...(named ? { description: `${whenText(event.poster)}. ${event.poster.place}. Lo organiza ${event.poster.organiser}.` } : {}),
    robots: { index: Boolean(named), follow: false },
  };
}

/** An event that its organiser shows, or that this person goes to, keeps or runs (ADR-0042). */
export default async function OpenEventRoute({ params }: Props) {
  const { eventId } = await params;
  const { user, event } = await read(eventId);
  const here = `${OPEN_EVENT_PATH}/${eventId}`;
  // Perhaps it is for whoever is inside: signing in may open it.
  if (!event) {
    if (!user) redirect(`/auth/login?${new URLSearchParams({ next: here })}`);
    notFound();
  }
  if (!user) {
    return (
      <WebFrame footer={false} look={EVENT_LOOKS[event.poster.kind]}>
        <div className={cn(webWidth, "min-h-dvh pb-14 pt-[84px] lg:pb-20 lg:pt-28")}>
          <OpenEvent event={event} signIn={`/auth/login?${new URLSearchParams({ next: here })}`} name="" clubs={[]} today="" />
        </div>
      </WebFrame>
    );
  }
  // The one of a club has its own page, inside the club.
  if (event.organiser?.organizationId) redirect(`/owner/eventos/${event.id}?${new URLSearchParams({ organizationId: event.organiser.organizationId })}`);
  const going = await participationOf(user.id, event.id);
  if (going) redirect(`/owner/eventos/apuntado/${going.id}?${new URLSearchParams({ organizationId: going.organizationId })}`);
  const ahead = event.status !== "cancelled" && !event.over && !event.runs;
  const [clubs, choices, club] = await Promise.all([clubsThatMayJoin(user.id), ahead ? seasonChoices(user.id, { ...event.poster, id: event.id }) : null, clubOf(user.id)]);
  const name: unknown = user.user_metadata?.full_name;
  return (
    <CoachShell active={null} tabs={false} email={user.email} club={club}>
      <OpenEvent
        event={event}
        signIn={null}
        name={typeof name === "string" ? name.trim().slice(0, 120) : ""}
        clubs={clubs}
        today={todayIn("Europe/Madrid")}
        season={
          choices?.length ? (
            <EventSeason eventId={event.id} day={event.poster.startsOn} choices={choices} prepare={clubs.length ? `/owner/club?${new URLSearchParams({ organizationId: clubs[0]!.id })}` : null} />
          ) : null
        }
      />
    </CoachShell>
  );
}
