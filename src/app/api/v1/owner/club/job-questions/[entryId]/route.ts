import type { NextResponse } from "next/server";
import { ZodError } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { answerJobQuestion, isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

type Context = { params: Promise<{ entryId: string }> };

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/**
 * Who runs a club says yes or no to the job of a coach (ADR-0036).
 */
// @auth-flexible route-guard-reason: flag and tables, own origin, session user and a limit per person; answerJobQuestion asks in its transaction for an active owner of that club and never accepts one's own question.
export async function POST(request: Request, { params }: Context) {
  if (!(await isCoachProfileAvailable())) return noStore(apiError("NOT_FOUND", "Esta página no existe.", 404));
  try {
    if (!hasSameOrigin(request)) {
      return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
    }
    const user = await getCurrentUser(request);
    if (!user) return noStore(apiError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.", 401));
    const limited = await rateLimit({ identifier: `job-answer:${user.id}`, limit: 30, window: 60 });
    if (!limited.success) return noStore(rateLimitExceededResponse(limited));
    const body: unknown = await request.json().catch(() => null);
    return noStore(apiSuccess(await answerJobQuestion(user.id, (await params).entryId, body)));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    if (error instanceof ZodError) {
      return noStore(apiError("INVALID_INPUT", "Recarga la página y vuelve a contestar.", 400));
    }
    logger.error("coach_profile.answer_failed", error instanceof Error ? new Error(error.name) : undefined);
    return noStore(apiError("FEATURE_NOT_AVAILABLE", "Ahora mismo no podemos guardarlo. Inténtalo más tarde.", 503));
  }
}
