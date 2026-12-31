import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { saveClubRules, saveClubRulesSchema } from "@/modules/club-rules/application/club-rules";
import { isClubRulesOffered } from "@/modules/club-rules/config";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const LIMIT = { limit: 20, window: 60 };

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member who runs this organization, and isClubRulesOffered leaves owner and admin with every site while the switch is on; the service checks that each group is of that organization and writes one line of its audit log.
export async function PUT(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = saveClubRulesSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidInput("Revisa los meses: el curso no puede empezar y acabar en el mismo.", "invalid-club-rules");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    if (!isClubRulesOffered(scope.member)) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Esto no está activado para ti en este club.", 403);
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    await saveClubRules(user.id, { ...body.data, organizationId: scope.organization.id });
    return noStore(apiSuccess({ saved: true }));
  } catch (error) {
    return planError(error);
  }
}
