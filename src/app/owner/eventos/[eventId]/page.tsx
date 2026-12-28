import { OrganisedEvent } from "@/components/club/events/OrganisedEvent";
import {
  clubDefaults,
  getOrganised,
} from "@/modules/club-events/application/organiser";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { eventPage, EVENTS_METADATA, type EventSearch } from "../event-page";

export const dynamic = "force-dynamic";
export const metadata = EVENTS_METADATA;

/** The event for the club that organises it. */
export default async function OrganisedEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: EventSearch;
}) {
  const { eventId } = await params;
  return eventPage({
    search: searchParams,
    id: eventId,
    render: async (actor, scope) => (
      <OrganisedEvent
        organizationId={actor.organizationId}
        {...await clubDefaults(actor.organizationId)}
        mayWrite={actor.mayWrite}
        today={todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid")}
        event={await getOrganised(actor, eventId)}
      />
    ),
  });
}
