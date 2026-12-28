import type { NextResponse } from "next/server";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { familyPayersSchema, setFamilyPayers } from "@/modules/families/application/family-adults";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };

/** Who pays in each of these families, where nobody is written down yet. It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and setFamilyPayers checks again in its transaction that she is its owner or an administrator with every site and that each adult belongs to that family.
export async function POST(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = familyPayersSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidInput("No se ha podido leer quién paga. Recarga la página.", "invalid-family-payers");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await setFamilyPayers({ ...body.data, actor: { userId: user.id, memberId: scope.member.id } })));
  } catch (error) {
    return planError(error);
  }
}
