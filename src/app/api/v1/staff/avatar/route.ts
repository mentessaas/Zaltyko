import type { NextResponse } from "next/server";
import { ZodError } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { jsonBody, noStore } from "@/app/api/v1/coach/coach-http";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { removeMyAvatar, saveMyAvatar } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import { isStaffAvatarFlagOn, saveStaffAvatarSchema } from "@/modules/gymnast-avatar/domain/staff-avatar";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const LIMIT = { limit: 30, window: 60 };

/** Origin, session and limit, before the body is read. No route takes the id of a person. */
async function mine(request: Request, work: (userId: string) => Promise<void>): Promise<NextResponse> {
  try {
    if (!hasSameOrigin(request)) return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
    const user = await getCurrentUser(request);
    if (!user) return noStore(apiError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.", 401));
    const limited = await rateLimit({ identifier: `staff-avatar:${user.id}`, ...LIMIT });
    if (!limited.success) return noStore(rateLimitExceededResponse(limited));
    await work(user.id);
    return noStore(apiSuccess({ done: true }));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    if (error instanceof ZodError) return noStore(apiError("INVALID_INPUT", "Revisa lo que has elegido.", 400));
    // Never what somebody looks like.
    logger.error("staff_avatar.request_failed", error instanceof Error ? new Error(error.name) : undefined);
    return noStore(apiError("FEATURE_NOT_AVAILABLE", "Tu avatar no está disponible ahora mismo. Inténtalo más tarde.", 503));
  }
}

/** The 3D drawing that whoever coaches or runs a club keeps of themself. */
// @auth-flexible route-guard-reason: mine() checks same origin, the session user (getCurrentUser) and a limit per account; saveMyAvatar asks that this user works in an open club or has a space as a coach, and writes only that user's row.
export async function PUT(request: Request) {
  if (!isStaffAvatarFlagOn()) return noStore(apiError("NOT_FOUND", "Esta página no existe.", 404));
  return mine(request, async (userId) => saveMyAvatar(userId, saveStaffAvatarSchema.parse(await jsonBody(request))));
}

/** Also with the switch off: what somebody saved, they can always remove. */
// @auth-flexible route-guard-reason: mine() checks same origin, the session user (getCurrentUser) and a limit per account; removeMyAvatar deletes only that user's row.
export async function DELETE(request: Request) {
  return mine(request, removeMyAvatar);
}
