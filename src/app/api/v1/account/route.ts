import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { readSessionStart } from "@/lib/auth/session-start";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { eraseOwnAccount } from "@/modules/data-rights/application/own-account";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const maxDuration = 60;

const bodySchema = z.object({ email: z.string().trim().min(3).max(254) }).strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

// @service-role auth-admin:delete-own-user. A person erases her own account; the id is always the one of her session.
// @auth-flexible route-guard-reason: cookie mutations require same-origin; the session user is the only account it can touch, and the phone's token is not accepted here.
export async function DELETE(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(apiError("UNAUTHENTICATED", "Inicia sesión para continuar.", 401));
  if (!hasSameOrigin(request)) return noStore(apiError("FORBIDDEN", "Origen de la solicitud no válido.", 403));
  const limited = await rateLimit({ identifier: `account:erase:${user.id}`, limit: 5, window: 60 });
  if (!limited.success) return noStore(rateLimitExceededResponse(limited));
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return noStore(apiError("VALIDATION_ERROR", "Escribe el correo de tu cuenta.", 400));
  try {
    const signedInAt = await readSessionStart(await createClient(await cookies()), user.id);
    return noStore(apiSuccess(await eraseOwnAccount({ userId: user.id, email: body.data.email, signedInAt })));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    logger.error("own_account.failed", undefined, { name: error instanceof Error ? error.name : "unknown" });
    return noStore(apiError("ACCOUNT_ERASURE_UNAVAILABLE", "No hemos podido hacerlo. Vuelve a intentarlo.", 503));
  }
}
