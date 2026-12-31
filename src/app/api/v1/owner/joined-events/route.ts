import { z } from "zod";

import { withEventWriter } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { joinEvent } from "@/modules/club-events/application/joined";

/** By the link of the event, by one that she follows, or by its own event when the club that organises brings its gymnasts. */
const schema = z.union([
  z.object({ organizationId: z.guid(), token: z.string().max(100) }).strict(),
  z.object({ organizationId: z.guid(), savedId: z.guid() }).strict(),
  z.object({ organizationId: z.guid(), eventId: z.guid() }).strict(),
  /** One that its organiser shows to whoever is inside (ADR-0042). */
  z.object({ organizationId: z.guid(), openId: z.guid() }).strict(),
]);

// @auth-flexible route-guard-reason: withEventWriter admits only the owner or admin of the club that joins, with every site; the event is the one of a secret link that works, one that she saved with that link, its own, or one that its organiser shows inside Zaltyko.
export const POST = (request: Request) =>
  withEventWriter(request, schema, async (actor, { organizationId: _club, ...way }) => noStore(apiSuccess({ id: await joinEvent(actor, way) })), {
    limit: 20,
    window: 60,
  });
