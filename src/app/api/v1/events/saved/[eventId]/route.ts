import { withEventFollower } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { forgetEvent } from "@/modules/club-events/application/follow";

// @auth-flexible route-guard-reason: withEventFollower asks for a session and the same origin; it only deletes what that same person had saved (ADR-0041).
export const DELETE = (request: Request, context: { params: Promise<{ eventId: string }> }) =>
  withEventFollower(request, async (userId) => {
    await forgetEvent(userId, (await context.params).eventId);
    return noStore(apiSuccess({ removed: true }));
  });
