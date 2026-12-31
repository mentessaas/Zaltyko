import { withEventWriter } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiCreated } from "@/lib/api-response";
import { createEvent } from "@/modules/club-events/application/organiser";
import { createOpenableEventSchema } from "@/modules/club-events/domain/open-event";

// @auth-flexible route-guard-reason: withEventWriter admits only the owner or admin of this organization with every site; the event belongs to it, and only a club checked by Zaltyko may open one (ADR-0038) unless the open events are on (ADR-0042).
export const POST = (request: Request) =>
  withEventWriter(request, createOpenableEventSchema, async (actor, { openness, ...input }) =>
    noStore(apiCreated({ id: await createEvent(actor, input, openness) }))
  );
