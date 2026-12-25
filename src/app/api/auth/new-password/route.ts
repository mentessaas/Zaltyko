import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { isMailboxSealOf, MAILBOX_SEAL_COOKIE } from "@/lib/auth/mailbox-proof";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { checkPwnedPassword } from "@/lib/security/pwned-password";
import { recordMailboxProof } from "@/lib/supabase/admin-operations";
import { createClient } from "@/lib/supabase/server";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

export const dynamic = "force-dynamic";

// 72 is the most that Supabase reads of a password.
const bodySchema = z.object({ password: z.string().min(8).max(72) }).strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/**
 * Chooses a new password after opening the recovery email, closes every other
 * session and writes down that the owner of the mailbox did it. An invitation
 * for an older account waits for this (ADR-0037).
 *
 * The order matters: the proof is only written once the old password and the
 * old sessions are worth nothing.
 */
export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
  }
  const cookieStore = await cookies();
  const supabase = await createClient(cookieStore);
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  // Against the email the account has now, not the one it had when it asked.
  if (!user?.email || !isMailboxSealOf(user.email, cookieStore.get(MAILBOX_SEAL_COOKIE)?.value)) {
    return noStore(apiError("RECOVERY_LINK_EXPIRED", "El enlace del correo ha caducado. Pide otro.", 403));
  }
  const limit = await rateLimit({ identifier: `/api/auth/new-password:${user.id}`, limit: 10, window: 600 });
  if (!limit.success) return noStore(rateLimitExceededResponse(limit));

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return noStore(apiError("INVALID_PASSWORD", "La contraseña debe tener entre 8 y 72 caracteres.", 400));
  }
  if ((await checkPwnedPassword(body.data.password)).pwned) {
    return noStore(
      apiError("PASSWORD_PWNED", "Esa contraseña aparece en listas de contraseñas robadas. Elige otra.", 400)
    );
  }

  const { error: othersError } = await supabase.auth.signOut({ scope: "others" });
  if (othersError) {
    logger.error("auth.other_sessions_not_closed", undefined, { code: othersError.code ?? othersError.name });
    return noStore(apiError("PASSWORD_NOT_CHANGED", "No hemos podido cambiar la contraseña. Prueba otra vez.", 503));
  }
  // Supabase closes the other sessions again in the same transaction: nobody
  // slips in between with the old password.
  const { error } = await supabase.auth.updateUser({ password: body.data.password });
  if (error?.code === "same_password") {
    return noStore(
      apiError("SAME_PASSWORD", "Esa es la contraseña que ya tenía la cuenta. Elige una distinta.", 400)
    );
  }
  if (error?.code === "weak_password") {
    return noStore(apiError("WEAK_PASSWORD", "Esa contraseña es fácil de adivinar. Elige otra más larga.", 400));
  }
  if (error?.code === "insufficient_aal") {
    // Somebody added a second step to the account; the app has no screen for it.
    logger.warn("auth.new_password_needs_second_factor", { userId: user.id });
    return noStore(
      apiError("SECOND_STEP_ON_ACCOUNT", "Alguien ha puesto un segundo paso para entrar en esta cuenta. Escríbenos a hola@zaltyko.com y lo quitamos contigo.", 409)
    );
  }
  if (error) {
    logger.error("auth.new_password_refused", undefined, { code: error.code ?? error.name, status: error.status });
    return noStore(apiError("PASSWORD_NOT_CHANGED", "No hemos podido cambiar la contraseña. Prueba otra vez.", 503));
  }

  try {
    await recordMailboxProof(user.id, user.email);
  } catch (failure) {
    // The password did change. An invitation will ask again, which is the safe side.
    logger.error("auth.mailbox_proof_not_recorded", failure instanceof Error ? failure : undefined, { userId: user.id });
  }
  cookieStore.delete(MAILBOX_SEAL_COOKIE);
  return noStore(apiSuccess({ changed: true }));
}
