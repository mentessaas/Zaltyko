import { z } from "zod";

import { apiCreated, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { removeGroupSeason, removeSeasonSchema, saveGroupSeason, saveSeasonSchema } from "@/modules/group-season/application/season-service";

import { invalidInput, noStore, planError, resolvePlanActor, sameOriginProblem, unauthenticated } from "@/app/api/v1/owner/session-plan-http";

type Context = { params: Promise<{ groupId: string }> };
const paramsSchema = z.object({ groupId: z.guid() }).strict();

/** Session, same origin, valid answers, her place in the club and the limit of requests, in that order, as in the plan of a class. */
async function write<T extends { organizationId: string; locationId: string }>(
  request: Request,
  context: Context,
  schema: z.ZodType<T>,
  work: (input: { actor: { userId: string; memberId: string }; groupId: string; command: T }) => Promise<Response>
): Promise<Response> {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const params = paramsSchema.safeParse(await context.params);
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!params.success || !body.success) {
    const said = body.success ? null : body.error.issues.find(({ code }) => code === "custom" || code === "too_small" || code === "too_big")?.message;
    return invalidInput(said ?? "Revisa los datos de la temporada.", "invalid-group-season");
  }
  try {
    const { organizationId, locationId } = body.data;
    const resolved = await resolvePlanActor(request, { userId: user.id, organizationId, locationId, surface: "session" });
    if ("response" in resolved) return resolved.response;
    return await work({ actor: resolved.actor, groupId: params.data.groupId, command: body.data });
  } catch (error) {
    return planError(error);
  }
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; the team-operations scope admits owner/admin/manager and coaches only for a site in their scope; saveGroupSeason rechecks the flag, the installed table, membership, role, site, that the group is of that site and plan read-only inside one transaction.
export async function PUT(request: Request, context: Context) {
  return write(request, context, saveSeasonSchema, async (input) => {
    const { replayed, revision } = await saveGroupSeason(input);
    return noStore(replayed || input.command.expectedRevision !== null ? apiSuccess({ revision }) : apiCreated({ revision }));
  });
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; the team-operations scope admits owner/admin/manager and coaches only for a site in their scope; removeGroupSeason rechecks the same as saving inside one transaction.
export async function DELETE(request: Request, context: Context) {
  return write(request, context, removeSeasonSchema, async (input) => {
    await removeGroupSeason(input);
    return noStore(apiSuccess({ removed: true }));
  });
}
