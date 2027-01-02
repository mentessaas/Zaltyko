import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import crypto from "crypto";
import { isDevFeaturesEnabled } from "@/lib/dev";
import { DEV_SESSION_COOKIE, parseDevSessionCookie } from "@/lib/dev-session";
import { getLocalSupabaseCspConnectSources } from "@/lib/security/local-supabase-csp";
import { extractAcademySlugFromHost } from "@/lib/subdomains/rewrite";
import { getExperimentalReleaseFlags, isExperimentalRouteDisabled } from "@/lib/release/experimental-routes";
import { isOutsideEssentialLaunch, isRetiredLaunchApi, retiredMarketingOutcome } from "@/lib/launch/essential-routes";
import { pointsAtProductionSupabase } from "@/lib/launch/production-supabase";
import { renewSession } from "@/lib/supabase/middleware";

// Constants
const SUPER_ADMIN_PATH = "/super-admin";
const LOGIN_PATH = "/auth/login";
const SUPER_ADMIN_ROLE = "super_admin";
// Clock skew tolerance for JWT iat validation (5 minutes)
const CLOCK_SKEW_TOLERANCE = 5 * 60;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RATE_LIMIT_EXCLUDED_PREFIXES = [
  "/api/stripe/webhook",
  "/api/lemonsqueezy/webhook",
  "/api/mailgun",
  "/api/cron",
  "/api/dev",
];
const EXCLUDED_PATH_PREFIXES = ["/_next", "/static", "/favicon.ico"];
const STATIC_SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-DNS-Prefetch-Control": "off",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

const CSP_SCRIPT_SOURCES_BASE = [
  "'self'",
  "https://*.supabase.co",
  "https://*.stripe.com",
  "https://vercel.live",
  "https://va.vercel-scripts.com",
  "https://*.posthog.com",
  "https://browser.sentry-cdn.com",
  "https://js.sentry-cdn.com",
];

const CSP_CONNECT_SOURCES = [
  "'self'",
  "https://api.pwnedpasswords.com",
  "https://*.supabase.co",
  "wss://*.supabase.co",
  "https://*.stripe.com",
  "https://*.posthog.com",
  "https://vercel.live",
  "https://*.sentry.io",
  "https://*.ingest.sentry.io",
  "https://*.ingest.us.sentry.io",
];

const WWW_HOSTS = new Set(["www.zaltyko.com", "www.zaltyko.test"]);

function generateNonce() {
  return crypto.randomBytes(16).toString("base64");
}

function buildCsp(nonce: string) {
  const scriptSources = [...CSP_SCRIPT_SOURCES_BASE, `'nonce-${nonce}'`];
  // Next.js dev mode usa `eval()` para el HMR runtime. En producción no hace
  // falta y mantenerlo cerrado reduce la superficie XSS. Detectamos dev con
  // NODE_ENV (Vercel lo define a "production" en cada deploy).
  if (process.env.NODE_ENV !== "production") {
    scriptSources.push("'unsafe-eval'");
  }
  const connectSources = [
    ...CSP_CONNECT_SOURCES,
    "https://*.sentry-cdn.com",
  ];
  connectSources.push(
    ...getLocalSupabaseCspConnectSources({
      nodeEnv: process.env.NODE_ENV,
      isolatedE2e: process.env.E2E_LOCAL_SUPABASE,
      vercel: process.env.VERCEL,
      vercelEnv: process.env.VERCEL_ENV,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    })
  );
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'self' https://*.stripe.com https://*.supabase.co https://vercel.live",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.supabase.co",
    "object-src 'none'",
    "manifest-src 'self' https://vercel.com",
  ].join("; ");
}

function applySecurityHeaders(response: NextResponse, nonce: string) {
  for (const [header, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
    response.headers.set(header, value);
  }
  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  response.headers.set("x-nonce", nonce);
  return response;
}

function apexRedirectResponse(request: NextRequest): NextResponse | null {
  if (!WWW_HOSTS.has(request.nextUrl.hostname)) return null;

  const targetUrl = new URL(request.url);
  targetUrl.hostname = request.nextUrl.hostname.slice("www.".length);
  return NextResponse.redirect(targetUrl, 301);
}

function redirectToLogin(req: NextRequest) {
  return NextResponse.redirect(new URL(LOGIN_PATH, req.url));
}

function extractAccessToken(req: NextRequest) {
  const tokenCookie = req.cookies.getAll().find(
    (cookie) => cookie.name.includes("sb-") && cookie.name.endsWith("-access-token")
  );
  if (tokenCookie?.value) return tokenCookie.value;

  // @supabase/ssr stores the browser session in a base64url encoded
  // `*-auth-token` cookie (and may split it into numbered chunks). Decode the
  // session envelope so the super-admin gate works with the canonical cookie
  // format as well as legacy access-token cookies.
  const sessionCookies = req.cookies
    .getAll()
    .filter((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!sessionCookies.length) return null;

  try {
    const encoded = sessionCookies.map((cookie) => cookie.value).join("");
    const payload = encoded.startsWith("base64-")
      ? JSON.parse(Buffer.from(encoded.slice(7), "base64url").toString("utf8"))
      : JSON.parse(encoded);
    return typeof payload?.access_token === "string" ? payload.access_token : null;
  } catch {
    return null;
  }
}

function base64UrlDecode(input: string) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(
    input.length + ((4 - (input.length % 4)) % 4),
    "="
  );
  if (typeof globalThis !== "undefined" && "atob" in globalThis) {
    return (globalThis as typeof globalThis & { atob: (value: string) => string }).atob(padded);
  }
  return Buffer.from(padded, "base64").toString("utf8");
}

function verifyJwtHs256(token: string, secret: string): { valid: boolean; payload: Record<string, unknown> | null } {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { valid: false, payload: null };

    const [headerB64, payloadB64, signatureB64] = parts;
    if (!headerB64 || !payloadB64 || !signatureB64) return { valid: false, payload: null };

    const headerJson = base64UrlDecode(headerB64);
    const header = JSON.parse(headerJson) as { alg?: string; typ?: string };
    if (header.alg !== "HS256") return { valid: false, payload: null };

    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(signingInput)
      .digest();

    const receivedSignature = Buffer.from(
      signatureB64.replace(/-/g, "+").replace(/_/g, "/").padEnd(
        signatureB64.length + ((4 - (signatureB64.length % 4)) % 4),
        "="
      ),
      "base64"
    );

    if (
      expectedSignature.length !== receivedSignature.length ||
      !crypto.timingSafeEqual(expectedSignature, receivedSignature)
    ) {
      return { valid: false, payload: null };
    }

    const payloadJson = base64UrlDecode(payloadB64);
    return { valid: true, payload: JSON.parse(payloadJson) as Record<string, unknown> };
  } catch {
    return { valid: false, payload: null };
  }
}

function validateClaims(payload: Record<string, unknown>): boolean {
  const now = Date.now();

  // `exp` es obligatorio: un token firmado sin expiración sería válido eterno.
  if (typeof payload.exp !== "number") {
    console.warn("JWT sin exp: rechazado");
    return false;
  }
  if (now >= payload.exp * 1000) {
    console.warn("JWT expired");
    return false;
  }

  if (typeof payload.iat === "number" && now < (payload.iat - CLOCK_SKEW_TOLERANCE) * 1000) {
    console.warn("JWT issued in the future");
    return false;
  }

  return true;
}

async function verifySuperAdminWithSupabase(accessToken: string): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return false;

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!response.ok) return false;
    const user = (await response.json()) as Record<string, unknown>;
    return extractRole(user) === SUPER_ADMIN_ROLE;
  } catch {
    return false;
  }
}

function isSuperAdminPath(pathname: string) {
  return pathname.startsWith(SUPER_ADMIN_PATH);
}

function isApiPath(pathname: string) {
  return pathname.startsWith("/api/");
}

function isPreviewMutationPointingAtProduction(req: NextRequest) {
  if (process.env.VERCEL_ENV !== "preview" || !isMutation(req.method)) return false;

  return [
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_POOL,
    process.env.DATABASE_URL_DIRECT,
  ].some(pointsAtProductionSupabase);
}

function isMutation(method: string) {
  return MUTATING_METHODS.has(method.toUpperCase());
}

function isApiRateLimitExcluded(pathname: string) {
  return RATE_LIMIT_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isExcludedPath(pathname: string) {
  return EXCLUDED_PATH_PREFIXES.some((path) => pathname.startsWith(path));
}

function isAcademyAppPath(pathname: string) {
  // /app se retiró (redirect permanente en next.config.mjs); solo queda el super-admin.
  return pathname.startsWith("/super-admin/");
}

/** Read-only family portal (P2 #16): data about minors, never cached. */
function isFamilyPortalPath(pathname: string) {
  return pathname === "/familia" || pathname.startsWith("/familia/");
}

/** The space of a coach without a club (ADR-0036): hers alone, never cached. */
function isCoachSpacePath(pathname: string) {
  // Off, it is a page that does not exist, like any other.
  if (process.env.ZALTYKO_COACH_ACCOUNT_ENABLED !== "true") return false;
  return pathname === "/entrenadora" || pathname.startsWith("/entrenadora/");
}

/** Where whoever coaches or runs a club draws themself: theirs alone, never cached. */
function isStaffAvatarPath(pathname: string) {
  return process.env.ZALTYKO_STAFF_AVATAR_ENABLED === "true" && pathname === "/tu-avatar";
}

/** The link of an event between clubs, and those that a person follows (ADR-0038, ADR-0041). Off, they are pages that do not exist. */
function isEventLinkPath(pathname: string) {
  return process.env.ZALTYKO_CLUB_EVENTS_ENABLED === "true" && (pathname === "/evento" || pathname.startsWith("/evento/"));
}

/** An event that its organiser shows to everybody (ADR-0042). The page itself says «noindex» for any other. */
function saysItselfWhoFindsIt(pathname: string) {
  return process.env.ZALTYKO_OPEN_EVENTS_ENABLED === "true" && pathname.startsWith("/evento/ver/");
}

/**
 * Pages for people who have signed in, plus the stop right after signing in.
 * Not /auth/callback: it writes a new session of its own.
 */
const SESSION_PATHS = ["/owner", "/familia", "/entrenadora", "/tu-avatar", "/evento", "/super-admin", "/billing", "/borrar-cuenta", "/auth/redirect"];

function keepsSession(pathname: string) {
  return SESSION_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

async function checkRateLimit(
  req: NextRequest,
  body: Record<string, unknown>
): Promise<{ blockedResponse: NextResponse | null; headers: Record<string, string> }> {
  const pathname = req.nextUrl.pathname;
  const { rateLimit, getLimitForRoute, getClientIdentifier } = await import("@/lib/rate-limit");
  const identifier = `${pathname}:${getClientIdentifier(req)}`;
  const result = await rateLimit({
    identifier,
    ...getLimitForRoute(pathname),
    // Owner API routes always re-verify session and tenant before acting.
    onBackendError: pathname.startsWith("/api/v1/owner/") ? "allow" : "deny",
  });
  const resetSeconds = Math.max(0, result.reset - Math.floor(Date.now() / 1000));
  const headers = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.reset),
  };

  if (result.success) {
    return { blockedResponse: null, headers };
  }

  return {
    blockedResponse: new NextResponse(JSON.stringify(body), {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        ...headers,
        "Retry-After": String(resetSeconds),
      },
    }),
    headers,
  };
}

function extractRole(payload: Record<string, unknown> | null) {
  if (!payload) return null;
  const appMetadata = payload.app_metadata as Record<string, unknown> | undefined;
  return (
    appMetadata?.role ??
    // E2E identities use a namespaced claim so production role metadata is
    // never overwritten by test provisioning.
    appMetadata?.e2eRole ??
    payload.role ??
    null
  );
}

function retiredApiResponse(nonce: string): NextResponse {
  const response = NextResponse.json(
    { ok: false, error: "ROUTE_RETIRED", code: "ROUTE_RETIRED", message: "Este servicio no forma parte de Zaltyko." },
    { status: 410 }
  );
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return applySecurityHeaders(response, nonce);
}

// A closed page for people: whoever arrives from a search result or an old link sees where to go, instead of an
// empty body (a browser saves it as a file) or a JSON error. The brand (DESIGN.md) in a plain <style>, as in
// public/offline.html: the CSP allows inline styles, and nothing else is asked for but her picture.
const CLOSED_PAGE_STYLE = "*{margin:0;box-sizing:border-box}"
  + "body{min-height:100vh;min-height:100dvh;padding:20px;background:#b8f36b;color:#161a3a;"
  + "font-family:Figtree,'Segoe UI',ui-sans-serif,system-ui,-apple-system,Roboto,Arial,sans-serif}"
  + ".cloth{position:fixed;inset:0;z-index:-1;width:100%;height:100%}"
  + ".brand,h1{font-family:Gabarito,'Trebuchet MS',ui-sans-serif,system-ui;font-weight:700}"
  + ".brand{display:inline-flex;align-items:center;min-height:44px;color:inherit;font-size:19px;text-decoration:none}"
  + "main{width:100%;max-width:460px;margin:0 auto}"
  + "img{display:block;width:min(100%,300px);height:auto;margin:0 auto}"
  + "h1{font-size:clamp(34px,10vw,52px);line-height:1.02;letter-spacing:-.012em}"
  + "p{margin-top:14px;font-size:18px;line-height:1.45}"
  + ".actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:24px}"
  + ".actions a{display:inline-flex;align-items:center;min-height:52px;padding:0 20px;border-radius:14px;"
  + "background:#ffffffb8;color:#161a3a;font-size:17px;font-weight:700;text-decoration:none}"
  + ".actions a:first-child{background:#161a3a;color:#fff}"
  + "a:focus-visible{outline:3px solid #161a3a;outline-offset:3px}";

const CLOSED_PAGES = {
  404: { title: "No encontramos esta página", text: "Puede que el enlace sea antiguo o que ya no tengas acceso." },
  410: { title: "Esta página ya no existe", text: "Lo que buscas se ha retirado de Zaltyko." },
} as const;

/** `site`: where its links go when the page is asked for in another address, the one of a club. */
function closedPageResponse(status: 404 | 410, nonce: string, site = ""): NextResponse {
  const { title, text } = CLOSED_PAGES[status];
  const body = '<!doctype html><html lang="es"><head><meta charset="utf-8">'
    + '<meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta name="theme-color" content="#b8f36b">'
    + `<title>${title} | Zaltyko</title><style>${CLOSED_PAGE_STYLE}</style></head><body>`
    + '<svg class="cloth" aria-hidden="true" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice"><path fill="#d4f8a4" d="M-2 0H21V72H-2ZM43 0H66V72H43Z"/></svg>'
    + `<a class="brand" href="${site}/" aria-label="Zaltyko, inicio">Zaltyko</a>`
    + `<main><img src="${site}/gimnasta/pirueta-esmeralda-quieta.webp" alt="" width="656" height="656"><h1>${title}</h1><p>${text}</p>`
    + `<div class="actions"><a href="${site}/">Ir al inicio</a><a href="${site}/auth/login">Entrar en mi club</a></div>`
    + "</main></body></html>";
  const response = new NextResponse(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
  response.headers.set("Cache-Control", status === 410 ? "public, max-age=3600" : "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return applySecurityHeaders(response, nonce);
}

export async function middleware(req: NextRequest) {
  const nonce = generateNonce();
  if (isPreviewMutationPointingAtProduction(req)) {
    const blocked = NextResponse.json(
      { error: "PREVIEW_WRITE_BLOCKED", message: "Escrituras deshabilitadas en Preview." },
      { status: 503 }
    );
    blocked.headers.set("Cache-Control", "no-store");
    return applySecurityHeaders(blocked, nonce);
  }

  const apexRedirect = apexRedirectResponse(req);
  if (apexRedirect) return applySecurityHeaders(apexRedirect, nonce);

  const experimentalFlags = getExperimentalReleaseFlags();

  // T6: rewrite academy subdomains [slug].zaltyko.com → /a/[slug]
  const host = req.headers.get("host");
  const slug = extractAcademySlugFromHost(host);
  if (slug) {
    if (isExperimentalRouteDisabled(`/a/${slug}`, experimentalFlags)) {
      return closedPageResponse(404, nonce, "https://zaltyko.com");
    }
    const url = req.nextUrl.clone();
    url.pathname = `/a/${slug}${url.pathname === "/" ? "" : url.pathname}`;
    // A rewrite does not run middleware again: apply the launch cut to the
    // rewritten path so club.zaltyko.com/tienda stays closed like /a/club/tienda.
    if (isOutsideEssentialLaunch(url.pathname)) return closedPageResponse(404, nonce, "https://zaltyko.com");
    url.host = "zaltyko.com";
    url.protocol = "https:";
    return applySecurityHeaders(NextResponse.rewrite(url), nonce);
  }

  const pathname = req.nextUrl.pathname;

  // The launch cut runs before the experimental flags, so no environment
  // variable can reopen the historical store, Stripe Connect checkout or
  // marketplace: they cannot become a second purchasing entry point.
  // Retired APIs answer 410 before any rate limiter or handler runs.
  if (isRetiredLaunchApi(pathname)) return retiredApiResponse(nonce);
  // Respond before App Router can stream a 200 for a retired page's notFound().
  if (isOutsideEssentialLaunch(pathname)) return closedPageResponse(404, nonce);
  // Retired marketing pages still listed by search engines: a permanent 301
  // to the closest live page, or 410 Gone when nothing replaces them. A 307
  // here kept the old URLs indexed as if they might come back. This also
  // covers every modality cluster the old i18n redirect used to localize
  // (/gimnasia-ritmica → /es/gimnasia-ritmica), so that redirect is gone.
  const retiredMarketing = retiredMarketingOutcome(pathname);
  if (retiredMarketing?.status === 301) {
    const target = new URL(retiredMarketing.location, req.url);
    return applySecurityHeaders(NextResponse.redirect(target, 301), nonce);
  }
  if (retiredMarketing?.status === 410) return closedPageResponse(410, nonce);

  // Disabled experimental pages (/a, /c, /g, /p, actor sitemap…) are 404 with
  // noindex, like the launch cut, so crawlers drop any URL they kept.
  if (isExperimentalRouteDisabled(pathname, experimentalFlags)) {
    return closedPageResponse(404, nonce);
  }

  if (isExcludedPath(pathname)) {
    return applySecurityHeaders(NextResponse.next(), nonce);
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  // Keep a namespaced copy for App Router server layouts. Some Next runtimes
  // strip the generic x-pathname header before it reaches headers().
  requestHeaders.set("x-zaltyko-pathname", pathname);
  let rateLimitHeaders: Record<string, string> | null = null;

  // 1. Rate limit API mutations globally (skips webhooks and crons)
  if (isApiPath(pathname) && isMutation(req.method) && !isApiRateLimitExcluded(pathname)) {
    const rateLimitResult = await checkRateLimit(req, {
      ok: false,
      error: "RATE_LIMIT_EXCEEDED",
      code: "RATE_LIMIT_EXCEEDED",
      message: "Demasiadas requests. Intenta de nuevo más tarde.",
    });
    if (rateLimitResult.blockedResponse) {
      return applySecurityHeaders(rateLimitResult.blockedResponse, nonce);
    }
    rateLimitHeaders = rateLimitResult.headers;
  }

  // 1b. Rate limit GETs públicos: endpoints anónimos con count(*) por
  // petición; sin esto, un loop barato fuerza escaneos completos sin medir.
  if (isApiPath(pathname) && !isMutation(req.method) && pathname.startsWith("/api/public")) {
    const rateLimitResult = await checkRateLimit(req, {
      limit: 60,
      window: 60,
      error: "RATE_LIMIT_EXCEEDED",
      code: "RATE_LIMIT_EXCEEDED",
      message: "Demasiadas requests. Intenta de nuevo más tarde.",
    });
    if (rateLimitResult.blockedResponse) {
      return applySecurityHeaders(rateLimitResult.blockedResponse, nonce);
    }
    rateLimitHeaders = rateLimitResult.headers;
  }

  // 2. Rate limit academy app, super-admin and family portal paths
  if (isAcademyAppPath(pathname) || isFamilyPortalPath(pathname) || isCoachSpacePath(pathname) || isStaffAvatarPath(pathname) || isEventLinkPath(pathname)) {
    const rateLimitResult = await checkRateLimit(req, {
      error: "RATE_LIMIT_EXCEEDED",
      message: "Demasiadas requests. Intenta de nuevo más tarde.",
    });
    if (rateLimitResult.blockedResponse) {
      return applySecurityHeaders(rateLimitResult.blockedResponse, nonce);
    }
    rateLimitHeaders = rateLimitResult.headers;
  }

  // 3. Renew and save the session before anything reads it.
  const sessionCookies = keepsSession(pathname) ? await renewSession(req) : [];
  if (sessionCookies.length) requestHeaders.set("cookie", req.headers.get("cookie") ?? "");
  const finish = (response: NextResponse) => {
    for (const { name, value, options } of sessionCookies) {
      // To delete one, a date too: Next loses Max-Age=0 when it repeats the cookie in a redirect.
      response.cookies.set(name, value, value ? options : { ...options, expires: new Date(0) });
    }
    if (sessionCookies.length) response.headers.set("Cache-Control", "private, no-store");
    return applySecurityHeaders(response, nonce);
  };

  // 4. Super-admin gate: validate JWT signature AND claims
  if (isSuperAdminPath(pathname)) {
    const hasDevSession =
      isDevFeaturesEnabled &&
      Boolean(parseDevSessionCookie(req.cookies.get(DEV_SESSION_COOKIE)?.value));

    if (!hasDevSession) {
      const token = extractAccessToken(req);
      if (!token) return finish(redirectToLogin(req));

      const secret = process.env.SUPABASE_JWT_SECRET;
      if (secret) {
        const { valid, payload } = verifyJwtHs256(token, secret);
        if (!valid || !payload || !validateClaims(payload)) {
          return finish(redirectToLogin(req));
        }

        if (extractRole(payload) !== SUPER_ADMIN_ROLE) {
          return finish(redirectToLogin(req));
        }
      } else if (!(await verifySuperAdminWithSupabase(token))) {
        // Verify remotely when the project JWT secret is not available in the
        // deployment environment. Never trust an unverified client claim.
        return finish(redirectToLogin(req));
      }
    }
  }

  requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (rateLimitHeaders) {
    for (const [header, value] of Object.entries(rateLimitHeaders)) {
      response.headers.set(header, value);
    }
  }

  // X-Robots-Tag is decided locally (launch cut, /staff/accept below); the
  // middleware never fetches to decide indexing. Academy detail pages set
  // their own robots metadata if they are ever reopened.

  const securedResponse = finish(response);
  if (pathname === "/staff/accept" || isFamilyPortalPath(pathname) || isCoachSpacePath(pathname) || isStaffAvatarPath(pathname) || isEventLinkPath(pathname)) {
    securedResponse.headers.set("Referrer-Policy", "no-referrer");
    securedResponse.headers.set("Cache-Control", "private, no-store");
    if (!saysItselfWhoFindsIt(pathname)) securedResponse.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return securedResponse;
}

// Next.js reads src/middleware.ts (it sits beside src/app); keep this copy
// identical so the two declarations cannot drift.
export const config = {
  matcher: [
    "/api/:path*",
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
