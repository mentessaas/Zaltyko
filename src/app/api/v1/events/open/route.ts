import { withPerson } from "@/app/api/v1/events/open-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiCreated } from "@/lib/api-response";
import { createCoachEvent } from "@/modules/club-events/application/open";
import { createCoachEventSchema } from "@/modules/club-events/domain/open-event";

// @auth-flexible route-guard-reason: withPerson asks for a session and the same origin; the service only opens an event for whoever has the account of a coach that is not stopped, in her own name and without gymnasts (ADR-0042).
export const POST = (request: Request) => withPerson(request, createCoachEventSchema, async (userId, input) => noStore(apiCreated({ id: await createCoachEvent(userId, input) })));
