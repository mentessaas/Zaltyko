import { z } from "zod";

import { withPerson } from "@/app/api/v1/events/open-http";
import { eventId } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { cancelCoachEvent, goToEvent, keepOpen, leaveEvent, setOpenness, updateCoachEvent } from "@/modules/club-events/application/open";
import { goSchema, opennessSchema, updateCoachEventSchema } from "@/modules/club-events/domain/open-event";

type Context = { params: Promise<{ eventId: string }> };

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep"), token: z.string().max(100).optional() }).strict(),
  goSchema.extend({ action: z.literal("go") }),
  z.object({ action: z.literal("leave") }).strict(),
  z.object({ action: z.literal("cancel") }).strict(),
  z.object({ action: z.literal("openness"), openness: opennessSchema }).strict(),
]);

// @auth-flexible route-guard-reason: withPerson asks for a session and the same origin; the service only changes the event that this coach opened, and answers 404 for any other.
export const PUT = (request: Request, { params }: Context) =>
  withPerson(request, updateCoachEventSchema, async (userId, input) => {
    await updateCoachEvent(userId, eventId((await params).eventId), input);
    return noStore(apiSuccess({ saved: true }));
  });

// @auth-flexible route-guard-reason: same guard as PUT. Keeping it and going are of whoever may read the event; cancelling and who sees it, of its organiser: the service asks for both inside the transaction (ADR-0042).
export const POST = (request: Request, { params }: Context) =>
  withPerson(request, action, async (userId, input) => {
    const id = eventId((await params).eventId);
    if (input.action === "keep") await keepOpen(userId, id, input.token);
    else if (input.action === "go") await goToEvent(userId, id, input.name, input.token);
    else if (input.action === "leave") await leaveEvent(userId, id);
    else if (input.action === "cancel") await cancelCoachEvent(userId, id);
    else await setOpenness(userId, id, input.openness);
    return noStore(apiSuccess({ saved: true }));
  });
