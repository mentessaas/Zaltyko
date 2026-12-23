/**
 * Session token of the mobile app on `/api/v1`: when a request identifies its
 * caller with `Authorization: Bearer` instead of the browser's cookie.
 * Threats and controls: docs/security/bearer-api-v1-threat-model.md.
 *
 * Nothing here trusts the token. It only decides whether the header counts and
 * refuses what cannot be a session token; Supabase verifies the rest.
 */

/** Server flag, off by default: with it off the header is ignored. */
export const BEARER_API_ENV_FLAG = "ZALTYKO_BEARER_API_ENABLED";

/**
 * `/api/v1` routes that stay in the browser: a stolen token must not reach
 * them, and the app does not need them.
 */
const BROWSER_ONLY = [
  "/api/v1/admin",
  "/api/v1/organizations/bootstrap",
  "/api/v1/owner/data-export",
  "/api/v1/owner/payments/connect",
  "/api/v1/owner/saas/checkout",
  "/api/v1/owner/saas/portal",
  "/api/v1/owner/saas/trial",
];

/** No `%`, `//` or other spelling that could dodge the list above. */
const PLAIN_API_V1_PATH = /^\/api\/v1(?:\/[A-Za-z0-9_.-]+)+$/u;
const BEARER_SCHEME = /^bearer(?:\s|$)/iu;
const BEARER_JWT = /^bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/iu;
const MAX_TOKEN_LENGTH = 8_192;

/** True when the header, and not the cookie, says who is calling. */
export function usesBearerIdentity(request: Request): boolean {
  if (process.env[BEARER_API_ENV_FLAG] !== "true") return false;
  if (!BEARER_SCHEME.test(request.headers.get("authorization") ?? "")) return false;
  const { pathname } = new URL(request.url);
  return (
    PLAIN_API_V1_PATH.test(pathname) &&
    !BROWSER_ONLY.some((route) => pathname === route || pathname.startsWith(`${route}/`))
  );
}

/**
 * Token worth asking Supabase about, with the user it claims to belong to; or
 * null when it is malformed, expired or not a person's session.
 */
export function readSessionToken(
  request: Request,
  now: number = Date.now()
): { token: string; subject: string } | null {
  const token = BEARER_JWT.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  try {
    const claims: unknown = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8"));
    if (!claims || typeof claims !== "object") return null;
    const { sub, exp, role, client_id, is_anonymous } = claims as Record<string, unknown>;
    if (typeof sub !== "string" || !sub || typeof exp !== "number" || exp * 1000 <= now) return null;
    // Public and service keys, OAuth clients and anonymous users are not a
    // signed-in person of the app.
    if (role !== "authenticated" || client_id !== undefined || is_anonymous === true) return null;
    return { token, subject: sub };
  } catch {
    return null;
  }
}
