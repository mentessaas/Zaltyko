import type { NextResponse } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { addFamilyAdult, familyAdultSchema } from "@/modules/families/application/family-adults";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };

const paramsSchema = z.object({ athleteId: z.guid() });
const keySchema = z.string().trim().min(8).max(150);

/** Her mother, her father or whoever answers for her, with a telephone and an e-mail. It sends nothing and creates no account. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and addFamilyAdult checks again in its transaction that she is its owner or an administrator with every site and that the gymnast is of the same organization.
export async function POST(request: Request, { params }: { params: Promise<{ athleteId: string }> }): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const at = paramsSchema.safeParse(await params);
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  const body = familyAdultSchema.safeParse(await request.json().catch(() => null));
  if (!at.success || !key.success || !body.success) return invalidInput("Escribe su nombre y su apellido.", "invalid-family-adult");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await addFamilyAdult({ ...body.data, athleteId: at.data.athleteId, idempotencyKey: key.data, actor: { userId: user.id, memberId: scope.member.id } })));
  } catch (error) {
    return planError(error);
  }
}
