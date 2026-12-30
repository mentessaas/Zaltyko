import type { NextResponse } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { familySeparationSchema, separateFromFamily } from "@/modules/families/application/family-separation";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };

const paramsSchema = z.object({ athleteId: z.guid() });
const keySchema = z.string().trim().min(8).max(150);

/** She leaves a family she was joined to by mistake and has one of her own. It sends nothing and creates no account. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and separateFromFamily checks again in its transaction that she is its owner or an administrator with every site and that the gymnast is of the same organization.
export async function DELETE(request: Request, { params }: { params: Promise<{ athleteId: string }> }): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const at = paramsSchema.safeParse(await params);
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  const body = familySeparationSchema.safeParse(await request.json().catch(() => null));
  if (!at.success || !key.success || !body.success) return invalidInput("Di de qué familia sale.", "invalid-family-separation");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await separateFromFamily({ ...body.data, athleteId: at.data.athleteId, idempotencyKey: key.data, actor: { userId: user.id, memberId: scope.member.id } })));
  } catch (error) {
    return planError(error);
  }
}
