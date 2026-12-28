import { z } from "zod";

import { eventError } from "@/app/api/v1/owner/club-events-http";
import { invalidInput, noStore, resolvePlanActor, sameOriginProblem, unauthenticated } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { putInSeason } from "@/modules/club-events/application/season";

const schema = z.object({ organizationId: z.guid(), locationId: z.guid(), eventId: z.guid(), main: z.boolean() }).strict();
const paramsSchema = z.object({ groupId: z.guid() }).strict();

// @auth-flexible route-guard-reason: same-origin cookie mutation; the team-operations scope admits owner/admin/manager and coaches only for a site in their scope; putInSeason reads only an event that she follows, or where this club goes or that it organises, and saveGroupSeason rechecks membership, role, site and group inside its transaction.
export async function POST(request: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const params = paramsSchema.safeParse(await context.params);
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!params.success || !body.success) return invalidInput("Revisa los datos.", "invalid-season-event");
  try {
    const { organizationId, locationId } = body.data;
    const resolved = await resolvePlanActor(request, { userId: user.id, organizationId, locationId, surface: "session" });
    if ("response" in resolved) return resolved.response;
    await putInSeason({ actor: resolved.actor, groupId: params.data.groupId, ...body.data });
    return noStore(apiSuccess({ saved: true }));
  } catch (error) {
    return eventError(error);
  }
}
