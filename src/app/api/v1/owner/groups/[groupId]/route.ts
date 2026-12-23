import { NextResponse } from "next/server";
import { z } from "zod";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getLimitForRoute,
  getVerifiedTenantRateLimitIdentifier,
  rateLimit,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { setGroupLeotard } from "@/modules/groups/application/group-leotard-service";
import { groupLeotardSchema } from "@/modules/groups/domain/group-leotard";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const paramsSchema = z.object({ groupId: z.guid() });
const bodySchema = z.object({ organizationId: z.guid(), leotard: groupLeotardSchema }).strict();
const idempotencyKeySchema = z.string().trim().min(8).max(150);

function noStore(response: NextResponse): NextResponse {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

const problem = (status: number, title: string, detail: string, type: string) =>
  noStore(problemResponse({ status, title, detail, type }));

// @auth-flexible route-guard-reason: requires a session and the same origin, derives the actor from the session and resolves the active owner/admin/manager scope; the service rechecks role, the group's site and the plan in the same transaction as the write.
export async function PATCH(request: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await getCurrentUser(request);
  if (!user) {
    return problem(401, "Autenticación requerida", "Inicia sesión para cambiar el grupo.", "authentication-required");
  }
  if (!hasSameOrigin(request)) {
    return problem(403, "Origen no válido", "La solicitud debe proceder de la misma web.", "invalid-origin");
  }
  const params = paramsSchema.safeParse(await context.params);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  const key = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!params.success || !body.success || !key.success) {
    return problem(400, "Faltan datos del grupo", "Elige un color y un corte de la lista.", "invalid-group-command");
  }
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({
      identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id),
      ...getLimitForRoute(new URL(request.url).pathname),
    });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(
      apiSuccess(
        await setGroupLeotard({
          organizationId: scope.organization.id,
          groupId: params.data.groupId,
          leotard: body.data.leotard,
          idempotencyKey: key.data,
          actor: { userId: user.id, memberId: scope.member.id },
        })
      )
    );
  } catch (error) {
    if (error instanceof OperationalError) return noStore(operationalProblem(error));
    throw error;
  }
}
