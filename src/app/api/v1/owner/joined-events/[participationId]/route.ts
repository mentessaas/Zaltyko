import { eventId, withEventWriter } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { actAsJoined, joinedActionSchema } from "@/modules/club-events/application/joined";

// @auth-flexible route-guard-reason: withEventWriter admits only the owner or admin of the club that joined, with every site; the service asks for the participation and the entry by that organization, so nothing of another club can be reached.
export const POST = (request: Request, { params }: { params: Promise<{ participationId: string }> }) =>
  withEventWriter(request, joinedActionSchema, async (actor, command) => {
    await actAsJoined(actor, eventId((await params).participationId), command);
    return noStore(apiSuccess({ saved: true }));
  });
