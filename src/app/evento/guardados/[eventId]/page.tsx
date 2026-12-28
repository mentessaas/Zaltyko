import { notFound, redirect } from "next/navigation";

import { EmptyStage } from "@/components/club/EmptyStage";
import { EventSeason } from "@/components/club/events/EventSeason";
import { SavedEvent } from "@/components/club/events/SavedEvent";
import { getSaved, participationOf } from "@/modules/club-events/application/follow";
import { clubsThatMayJoin } from "@/modules/club-events/application/joined";
import { seasonChoices } from "@/modules/club-events/application/season";

import { SAVED_METADATA, savedPage } from "../saved-page";

export const dynamic = "force-dynamic";
export const metadata = SAVED_METADATA;

/** One that she follows. Who hears of a change because her club goes is taken to the page of her club. */
export default async function SavedEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  return savedPage(`/${encodeURIComponent(eventId)}`, async (userId) => {
    const [saved, going] = await Promise.all([getSaved(userId, eventId), participationOf(userId, eventId)]);
    if (going) redirect(`/owner/eventos/apuntado/${going.id}?${new URLSearchParams({ organizationId: going.organizationId })}`);
    if (!saved) notFound();
    if ("cut" in saved) {
      return (
        <EmptyStage of="horario" as="h1" title="Ya no puedes ver este evento">
          <p>
            El enlace con el que lo guardaste ya no sirve. Si el evento sigue en pie, pide el nuevo a {saved.organiser}, ábrelo y guárdalo otra vez.
          </p>
        </EmptyStage>
      );
    }
    const ahead = saved.status !== "cancelled" && !saved.over;
    const [clubs, choices] = await Promise.all([
      clubsThatMayJoin(userId),
      ahead ? seasonChoices(userId, { id: saved.id, ...saved.poster }) : null,
    ]);
    return (
      <SavedEvent
        event={saved}
        clubs={clubs}
        season={
          choices?.length || (choices && clubs.length) ? (
            <EventSeason
              eventId={saved.id}
              day={saved.poster.startsOn}
              choices={choices}
              prepare={clubs.length ? `/owner/club?${new URLSearchParams({ organizationId: clubs[0]!.id })}` : null}
            />
          ) : null
        }
      />
    );
  });
}
