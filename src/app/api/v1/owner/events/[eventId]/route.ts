import { eventId, withEventWriter } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { actOnEvent, eventActionSchema, updateEvent } from "@/modules/club-events/application/organiser";
import { updateEventSchema } from "@/modules/club-events/domain/club-event";

type Context = { params: Promise<{ eventId: string }> };

// @auth-flexible route-guard-reason: withEventWriter admits only the owner or admin of this organization with every site; the service asks for the event by that organization, so the one of another club is a 404.
export const PUT = (request: Request, { params }: Context) =>
  withEventWriter(request, updateEventSchema, async (actor, input) => {
    await updateEvent(actor, eventId((await params).eventId), input);
    return noStore(apiSuccess({ saved: true }));
  });

// @auth-flexible route-guard-reason: same guard as PUT: closing, cancelling, the link, accepting or refusing entries, taking a club out and marking it paid, always in an event of this organization.
export const POST = (request: Request, { params }: Context) =>
  withEventWriter(request, eventActionSchema, async (actor, command) => {
    await actOnEvent(actor, eventId((await params).eventId), command);
    return noStore(apiSuccess({ saved: true }));
  });
