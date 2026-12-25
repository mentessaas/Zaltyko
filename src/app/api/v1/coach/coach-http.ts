import type { NextResponse } from "next/server";
import { ZodError } from "zod";

import { apiError } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isCoachAccountAvailable } from "@/modules/coach-account/application/coach-account";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const UNAVAILABLE = "Ahora mismo no podemos abrirlo. Inténtalo más tarde.";

/**
 * What she asks for in a minute and in a day. The library is one bucket for
 * the search, the card and the movement, and the key is the person: neither the
 * address nor the element is in it, so walking the whole catalogue is slow.
 */
const LIMITS = {
  library: [
    { limit: 90, window: 60 },
    { limit: 2_000, window: 86_400 },
  ],
  read: [{ limit: 120, window: 60 }],
  write: [
    { limit: 30, window: 60 },
    { limit: 600, window: 86_400 },
  ],
} as const;

export function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/**
 * The only door of these routes: flag and tables, origin of a write, session, limit, and
 * nothing kept in a cache. The service asks for her account, which has to be
 * open, before it reads or writes anything. No route takes the id of a person.
 */
export async function withCoach(
  request: Request,
  bucket: keyof typeof LIMITS,
  work: (userId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  if (!(await isCoachAccountAvailable())) return noStore(apiError("NOT_FOUND", "Esta página no existe.", 404));
  try {
    if (bucket === "write" && !hasSameOrigin(request)) {
      return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
    }
    const user = await getCurrentUser(request);
    if (!user) return noStore(apiError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.", 401));
    for (const { limit, window } of LIMITS[bucket]) {
      const limited = await rateLimit({ identifier: `coach:${bucket}:${window}:${user.id}`, limit, window });
      if (!limited.success) return noStore(rateLimitExceededResponse(limited));
    }
    return noStore(await work(user.id));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    if (error instanceof ZodError) {
      return noStore(apiError("INVALID_INPUT", error.issues[0]?.message ?? "Revisa lo que has escrito.", 400));
    }
    // Never the text of a plan: it may name somebody.
    logger.error("coach_account.request_failed", error instanceof Error ? new Error(error.name) : undefined);
    return noStore(apiError("FEATURE_NOT_AVAILABLE", UNAVAILABLE, 503));
  }
}

/** A body that is not JSON is a bad request, not a failure of ours. */
export async function jsonBody(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}
