import { z } from "zod";

import { withEventFollower } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { saveEvent } from "@/modules/club-events/application/follow";

const schema = z.object({ token: z.string().max(100) }).strict();

// @auth-flexible route-guard-reason: withEventFollower asks for a session and the same origin; whoever is signed in keeps for herself an event whose secret link works (ADR-0041). It gives back its id and nothing of any club.
export const POST = (request: Request) =>
  withEventFollower(request, async (userId) => {
    const { token } = schema.catch({ token: "" }).parse(await request.json().catch(() => null));
    return noStore(apiSuccess({ id: await saveEvent(userId, token) }));
  });
