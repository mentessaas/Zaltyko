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
 * What the app may use; `*` is one id. Everything else stays in the browser,
 * so a new route starts closed. Left out on purpose: whatever gives lasting
 * access (team and family invitations, tutor contacts), moves money, changes
 * the plan, exports, imports or erases. Add a route here together with the
 * screen that needs it.
 */
const APP_ROUTES = [
  // What the pages of the web read on the server: only reads
  "app/club",
  "app/family",
  "app/family/fees",
  "app/family/notices",
  "app/session",
  "app/today",
  "app/week",
  // Today and taking attendance
  "owner/attendance/sessions",
  "owner/attendance/sync",
  "owner/attendance/today",
  "owner/calendar",
  "owner/operational-policy",
  "owner/sessions/*/attendance",
  "owner/sessions/*/coaches",
  "owner/sessions/*/observations",
  "owner/sessions/*/plan",
  "owner/sessions/*/plan/blocks/*",
  "owner/sessions/*/skills",
  // Gymnasts and groups
  "owner/athletes",
  "owner/athletes/*",
  "owner/athletes/*/objectives",
  "owner/athletes/*/objectives/*/status",
  "owner/athletes/*/observations",
  "owner/athletes/*/observations/*",
  "owner/athletes/*/progress",
  "owner/athletes/*/record",
  "owner/athletes/*/skills",
  "owner/athletes/*/skills/level-passes",
  "owner/groups",
  "owner/groups/*/class-enrollments",
  "owner/groups/*/classes",
  "owner/groups/*/memberships",
  "owner/groups/*/memberships/*",
  "owner/groups/*/skills",
  "owner/search",
  "owner/skill-evaluations",
  "owner/skill-templates",
  // Fees, only to read
  "owner/billing/pending-fees",
  // Families
  "family/notices/read",
  "family/notification-preferences",
];

// Whole address, so `%`, `//` or a trailing slash never match.
const APP_PATH = new RegExp(
  `^/api/v1/(?:${APP_ROUTES.map((route) => route.replaceAll("*", "[A-Za-z0-9_-]+")).join("|")})$`,
  "u"
);
const BEARER_SCHEME = /^bearer(?:\s|$)/iu;
const BEARER_JWT = /^bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/iu;
const MAX_TOKEN_LENGTH = 8_192;

/** True when the header, and not the cookie, says who is calling. */
export function usesBearerIdentity(request: Request): boolean {
  if (process.env[BEARER_API_ENV_FLAG] !== "true") return false;
  if (!BEARER_SCHEME.test(request.headers.get("authorization") ?? "")) return false;
  return APP_PATH.test(new URL(request.url).pathname);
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
