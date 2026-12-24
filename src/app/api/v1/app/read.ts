import type { NextResponse } from "next/server";
import type { z } from "zod";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getLimitForRoute,
  getVerifiedTenantRateLimitIdentifier,
  rateLimit,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { type OwnerScopeSurface, resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * The reads of the mobile app: what the pages of the web read on the server,
 * for somebody who has no pages. Only reads, only for the signed-in person, and
 * through the same functions, so the app never sees more than the web.
 */
export async function appRead<Query>(
  request: Request,
  schema: z.ZodType<Query>,
  read: (userId: string, query: Query) => Promise<unknown>
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) {
    return problemResponse({
      status: 401,
      title: "Autenticación requerida",
      detail: "Vuelve a entrar para seguir.",
      type: "authentication-required",
    });
  }
  const query = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!query.success) {
    return problemResponse({
      status: 400,
      title: "Petición incompleta",
      detail: "Falta algún dato para leer esta pantalla.",
      type: "invalid-app-query",
    });
  }
  const limit = await rateLimit({
    identifier: getVerifiedTenantRateLimitIdentifier(request, user.id),
    ...getLimitForRoute(new URL(request.url).pathname),
  });
  if (!limit.success) return rateLimitExceededResponse(limit);
  try {
    const response = apiSuccess(await read(user.id, query.data));
    response.headers.set("cache-control", "private, no-store");
    return response;
  } catch (error) {
    if (error instanceof OperationalError) return operationalProblem(error);
    throw error;
  }
}

/** The club somebody asks for. One she has no seat in answers like one that does not exist. */
export function scopeOf(
  userId: string,
  query: { organizationId: string; locationId?: string },
  surface: OwnerScopeSurface = "coach_operations"
) {
  return resolveOwnerScope({ userId, ...query, surface }).catch((error: unknown) => {
    if (error instanceof OperationalError && error.code === "FORBIDDEN") {
      throw new OperationalError("NOT_FOUND", "No encontramos ese club.", 404);
    }
    throw error;
  });
}
