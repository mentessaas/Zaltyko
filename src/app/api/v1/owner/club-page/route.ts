import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { mayEditClubPage, saveClubPage } from "@/modules/club-page/application/club-page";
import { saveClubPageSchema } from "@/modules/club-page/domain/club-page";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member who runs this organization, and mayEditClubPage leaves owner and admin with every site; the service writes the page of that organization and a line of its audit log (ADR-0042).
export async function PUT(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = saveClubPageSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const said = body.error.issues.map(({ message }) => message).find((message) => !/^(Invalid|Too |Unrecognized|Expected)/.test(message));
    return invalidInput(said ?? "Revisa lo que has escrito.", "invalid-club-page", body.error.issues.map(({ path, message }) => ({ path: path.join("."), message })));
  }
  const { organizationId, ...page } = body.data;
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId });
    if (!mayEditClubPage(scope)) throw new OperationalError("FORBIDDEN", "La ficha la lleva la dirección del club.", 403);
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), limit: 20, window: 60 });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess({ slug: await saveClubPage({ userId: user.id, organizationId: scope.organization.id }, page) }));
  } catch (error) {
    return planError(error);
  }
}
