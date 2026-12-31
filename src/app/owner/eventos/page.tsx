import { EventsHome } from "@/components/club/events/EventsHome";
import { listSaved } from "@/modules/club-events/application/follow";
import { listJoined } from "@/modules/club-events/application/joined";
import { listShown } from "@/modules/club-events/application/open";
import { areOpenEventsAvailable } from "@/modules/club-events/application/shared";
import {
  clubDefaults,
  isOrganiserChecked,
  listOrganised,
} from "@/modules/club-events/application/organiser";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { eventPage, EVENTS_METADATA, type EventSearch } from "./event-page";

export const dynamic = "force-dynamic";
export const metadata = EVENTS_METADATA;

export default function EventsPage({
  searchParams,
}: {
  searchParams: EventSearch;
}) {
  return eventPage({
    search: searchParams,
    render: async (actor, scope) => {
      const [defaults, organised, joined, checked, saved, shown] = await Promise.all([
        clubDefaults(actor.organizationId),
        listOrganised(actor),
        listJoined(actor),
        isOrganiserChecked(actor.organizationId),
        listSaved(actor.userId, actor.organizationId),
        areOpenEventsAvailable().then((open) => (open ? listShown(actor.userId, actor.organizationId) : null)),
      ]);
      return (
        <EventsHome
          organizationId={actor.organizationId}
          mayWrite={actor.mayWrite}
          checked={checked}
          today={todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid")}
          currency={scope.organization.defaultCurrency}
          {...defaults}
          organised={organised}
          joined={joined}
          saved={saved}
          shown={shown}
        />
      );
    },
  });
}
