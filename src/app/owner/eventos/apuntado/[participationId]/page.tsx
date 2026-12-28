import { JoinedEvent } from "@/components/club/events/JoinedEvent";
import { getJoined } from "@/modules/club-events/application/joined";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { eventPage, EVENTS_METADATA, type EventSearch } from "../../event-page";

export const dynamic = "force-dynamic";
export const metadata = EVENTS_METADATA;

/** The event for a club that goes to it. */
export default async function JoinedEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ participationId: string }>;
  searchParams: EventSearch;
}) {
  const { participationId } = await params;
  return eventPage({
    search: searchParams,
    id: participationId,
    render: async (actor) => {
      const event = await getJoined(actor, participationId);
      const looks = event.taking
        ? Object.fromEntries(await getAcademyLooks(actor.organizationId))
        : {};
      return (
        <JoinedEvent
          organizationId={actor.organizationId}
          clubName={actor.clubName}
          mayWrite={actor.mayWrite}
          event={event}
          looks={looks}
        />
      );
    },
  });
}
