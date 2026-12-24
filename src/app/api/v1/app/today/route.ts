import { z } from "zod";

import { getClubDay } from "@/modules/owner-dashboard/application/club-day";
import { getClubPending } from "@/modules/owner-dashboard/application/club-pending";

import { appRead, scopeOf } from "../read";

const query = z.object({ organizationId: z.guid(), sessionId: z.guid().optional() }).strict();

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before the query is read; scopeOf (resolveOwnerScope, coach_operations surface) checks an active seat in that club and bounds the sites, and getClubDay leaves out a class outside them. Read-only.
export async function GET(request: Request) {
  return appRead(request, query, async (userId, { organizationId, sessionId }) => {
    const scope = await scopeOf(userId, { organizationId });
    const readAt = new Date().toISOString();
    const pending = await getClubPending(scope);
    const classes = await getClubDay({
      scope,
      sessionIds: [...new Set([sessionId, pending?.missingListId].flatMap((id) => id ?? []))],
    });
    return { readAt, timezone: scope.locations[0]?.timezone ?? "Europe/Madrid", classes, pending };
  });
}
