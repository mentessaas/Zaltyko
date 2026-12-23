/**
 * Shared entry of the directory reads: session, query, Owner scope and rate
 * limit, in that order. The scope is the only source of academy, site and
 * role; what each of them may see is decided in
 * src/modules/owner-directory/application/access.ts.
 */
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
import { type OwnerScope, resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const directoryScopeShape = {
  organizationId: z.guid(),
  locationId: z.guid().optional(),
};
export const directoryPageShape = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
};

function noStore(response: NextResponse): NextResponse {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

export async function handleDirectoryRead<T extends { organizationId: string; locationId?: string }>(
  request: Request,
  options: {
    query: z.ZodType<T>;
    /** Coaches enter only where a route says so. */
    surface: "management" | "coach_operations";
    read: (scope: OwnerScope, query: T, userId: string) => Promise<unknown>;
  }
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) {
    return noStore(
      problemResponse({
        status: 401,
        title: "Autenticación requerida",
        detail: "Inicia sesión para ver los datos de tu academia.",
        type: "authentication-required",
      })
    );
  }
  const query = options.query.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!query.success) {
    return noStore(
      problemResponse({
        status: 400,
        title: "Consulta no válida",
        detail: "Revisa la academia, la sede y los filtros.",
        type: "invalid-directory-query",
        errors: query.error.flatten(),
      })
    );
  }
  try {
    const scope = await resolveOwnerScope({
      userId: user.id,
      organizationId: query.data.organizationId,
      locationId: query.data.locationId,
      surface: options.surface,
    });
    const limit = await rateLimit({
      identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id),
      ...getLimitForRoute(new URL(request.url).pathname),
    });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await options.read(scope, query.data, user.id)));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(operationalProblem(error));
    throw error;
  }
}
