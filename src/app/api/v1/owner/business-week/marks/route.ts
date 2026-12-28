import type { NextResponse } from "next/server";
import type { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { markSchema, saveMark, undoMark, undoSchema } from "@/modules/business-week/application/marks";
import { isBusinessWeekOffered } from "@/modules/business-week/config";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const LIMIT = { limit: 60, window: 60 };

/** Session, same origin, valid data, her place in the club and the limit of requests, in that order. */
async function write<T extends { organizationId: string }>(request: Request, schema: z.ZodType<T>, work: (userId: string, command: T) => Promise<void>): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidInput("No se ha podido leer lo que has marcado.", "invalid-business-week-mark");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    if (!isBusinessWeekOffered(scope.member)) throw new OperationalError("FEATURE_NOT_AVAILABLE", "«Tu semana» no está activada para ti en este club.", 403);
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    await work(user.id, body.data);
    return noStore(apiSuccess({ saved: true }));
  } catch (error) {
    return planError(error);
  }
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active owner, admin or manager of this organization, and isBusinessWeekOffered leaves owner and admin with every site while the switch is on; it writes one line of the audit log of that organization.
export const POST = (request: Request) => write(request, markSchema, saveMark);

// @auth-flexible route-guard-reason: same guard as POST; it adds the line that undoes a mark of the same organization.
export const DELETE = (request: Request) => write(request, undoSchema, undoMark);
