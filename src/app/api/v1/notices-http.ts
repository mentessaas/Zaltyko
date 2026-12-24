import type { NextResponse } from "next/server";
import { ZodError } from "zod";

import { apiError } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { isUserNoticesFlagOn } from "@/modules/user-notices/domain/user-notice";

const UNAVAILABLE = "Los avisos no están disponibles. Inténtalo más tarde.";

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/** The bell of whoever is signed in: flag, origin of a write, session, limit, and nothing kept in a cache. */
export async function withNoticesUser(
  request: Request,
  options: { mutation?: boolean; limit: { limit: number; window: number } },
  work: (userId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  if (!isUserNoticesFlagOn()) return noStore(apiError("FEATURE_NOT_AVAILABLE", UNAVAILABLE, 503));
  try {
    if (options.mutation && !hasSameOrigin(request)) {
      return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
    }
    const user = await getCurrentUser(request);
    if (!user) return noStore(apiError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.", 401));
    const limited = await rateLimit({ identifier: `notices:${request.method}:${user.id}`, ...options.limit });
    if (!limited.success) return noStore(rateLimitExceededResponse(limited));
    return noStore(await work(user.id));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    if (error instanceof ZodError) return noStore(apiError("INVALID_NOTICES", "Revisa los datos enviados.", 400));
    return noStore(apiError("FEATURE_NOT_AVAILABLE", UNAVAILABLE, 503));
  }
}
