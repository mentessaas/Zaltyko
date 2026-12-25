import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { MAILBOX_SEAL_PARAM, sealMailbox } from "@/lib/auth/mailbox-proof";
import { getSafeAuthNextPath } from "@/lib/auth/safe-next-path";
import { logger } from "@/lib/logger";
import {
  getAddressHashRateLimitIdentifier,
  getClientIdentifier,
  rateLimit,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { validateAndNormalizeEmail } from "@/lib/validation/email-utils";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

export const dynamic = "force-dynamic";

const PATH = "/api/auth/password-recovery";
const NETWORK_LIMIT = { limit: 10, window: 600 } as const;
const ADDRESS_LIMIT = { limit: 5, window: 900 } as const;

const bodySchema = z
  .object({ email: z.string().max(254).nullable().optional(), next: z.string().max(2_000).nullable().optional() })
  .strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/**
 * Asks Supabase for the email to choose a new password. It goes to the address
 * she writes or, without one, to the account of the session: an invitation that
 * needs a fresh proof of the mailbox asks for it this way (ADR-0037).
 *
 * For an address written by anybody the answer is always the same, also when
 * Supabase refuses: it only refuses for accounts that exist.
 */
// @auth-flexible route-guard-reason: public on purpose, like any "forgot my password". Same origin, limits per network and per address, and one answer for every address; without an address it uses the verified user of the session.
export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return noStore(apiError("INVALID_ORIGIN", "La petición debe proceder de la misma web.", 403));
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return noStore(apiError("INVALID_PAYLOAD", "Escribe una dirección de correo válida.", 400));

  const network = await rateLimit({ identifier: `${PATH}:${getClientIdentifier(request)}`, ...NETWORK_LIMIT });
  if (!network.success) return noStore(rateLimitExceededResponse(network));

  const supabase = await createClient(await cookies());
  const written = body.data.email ?? null;
  const own = written === null ? (await supabase.auth.getUser()).data.user : null;
  if (written === null && !own?.email) {
    return noStore(apiError("AUTHENTICATION_REQUIRED", "Inicia sesión para continuar.", 401));
  }
  const email = validateAndNormalizeEmail(written ?? own?.email ?? "");
  if (!email) return noStore(apiError("INVALID_PAYLOAD", "Escribe una dirección de correo válida.", 400));

  // Apart, so that nobody can use up from outside the emails of somebody who is signed in.
  const address = await rateLimit({
    identifier: own ? `${PATH}:account:${own.id}` : getAddressHashRateLimitIdentifier(email, PATH),
    ...ADDRESS_LIMIT,
  });
  if (!address.success) return noStore(rateLimitExceededResponse(address));

  const next = getSafeAuthNextPath(body.data.next ?? null);
  const callback = new URL("/auth/callback", request.url);
  callback.searchParams.set("next", `/reset-password?next=${encodeURIComponent(next)}`);
  callback.searchParams.set(MAILBOX_SEAL_PARAM, sealMailbox(email));

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback.toString() });
  if (error) {
    // Never the address: only whoever reads our log learns why.
    logger.warn("auth.recovery_email_refused", { code: error.code ?? error.name, status: error.status, signedIn: own !== null });
    if (own) {
      return noStore(
        apiError("RECOVERY_EMAIL_NOT_SENT", "No hemos podido mandar el correo. Prueba otra vez en unos minutos.", 503)
      );
    }
  }
  return noStore(apiSuccess({ requested: true }));
}
