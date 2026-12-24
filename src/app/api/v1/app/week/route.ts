import { z } from "zod";

import { getClubWeek } from "@/modules/scheduling/application/club-week";
import { addDays, isIsoDate, startOfWeek, todayIn } from "@/modules/scheduling/domain/calendar";

import { appRead, scopeOf } from "../read";

const query = z
  .object({ organizationId: z.guid(), locationId: z.guid().optional(), date: z.string().refine(isIsoDate).optional() })
  .strict();

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before the query is read; scopeOf (resolveOwnerScope, coach_operations surface) checks an active seat and that the site asked for is hers, and getClubWeek gives a coach only her own classes. Read-only.
export async function GET(request: Request) {
  return appRead(request, query, async (userId, { date, ...asked }) => {
    const scope = await scopeOf(userId, asked);
    // As in the page: a coach works one site at a time; the direction sees all of hers together.
    const site = scope.member.role === "coach" ? scope.selectedLocationId : (asked.locationId ?? null);
    const zone = (scope.locations.find(({ id }) => id === site) ?? scope.locations[0])?.timezone ?? "Europe/Madrid";
    const today = todayIn(zone);
    const from = startOfWeek(date ?? today);
    return {
      from,
      today,
      readAt: new Date().toISOString(),
      classes: await getClubWeek(scope, { from, to: addDays(from, 6) }, site),
    };
  });
}
