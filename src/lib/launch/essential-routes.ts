import { BLOG_SLUGS } from "@/lib/seo/blog-slugs";

/** Public scope of the first release. Historical implementations stay in Git. */
export const ESSENTIAL_PUBLIC_ROUTES = [
  "/", "/conoce", "/features", "/pricing",
  "/gimnasia-artistica", "/gimnasia-ritmica", "/espana", "/mexico", "/pasar-de-excel",
  // Guides and templates for clubs (24-12-2026). Each article is in blog-slugs.ts.
  "/blog", "/recursos/categorias-2027", "/recursos/kit-academias",
  "/crea-tu-gimnasta",
  "/faq", "/contact", "/ayuda",
  "/terminos", "/politica-privacidad", "/contrato-datos",
] as const;

/**
 * Historical APIs closed for the whole launch with 410 Gone. Unlike the
 * experimental flags, no environment variable can reopen them: they include a
 * public Stripe Connect checkout and family-facing commerce.
 *
 * The launch red line (no Connect, no charging families through Zaltyko) was
 * lifted on 2026-11-16 by ADR-0028, and only for academy fees collected on the
 * academy's own Stripe account through the new module
 * src/modules/payments-connect (/api/v1/owner/payments/connect and
 * /api/stripe/connect/accounts-webhook). It does not reopen anything below:
 * these prefixes stay retired exactly as before.
 *
 * The last four are the invitations of the old panel (25-12-2026). A club invites
 * from /owner/staff and /owner/familias; see docs/producto/invitaciones-equipo.md.
 */
export const RETIRED_LAUNCH_API_PREFIXES = [
  "/api/marketplace",
  "/api/checkout",
  "/api/products",
  "/api/listing-categories",
  "/api/academy/stripe-connect",
  "/api/academy/subdomain",
  "/api/advertising",
  "/api/docs",
  "/api/invitations",
  "/api/athletes/invite",
  "/api/link-requests",
  "/api/admin/users",
] as const;

/**
 * The rest of the API of the old panel (27-12-2026). The club works on /api/v1
 * and no screen that still opens, nor the phone app, calls these any more. Before
 * taking one out of the list, review its guard as if it were new.
 */
export const RETIRED_OLD_PANEL_API_PREFIXES = [
  "/api/academy-diagnostics", "/api/academy-expenses", "/api/admin/verify-supabase",
  "/api/alerts", "/api/analytics", "/api/assessments", "/api/athletes",
  "/api/billing-items", "/api/charges", "/api/class-enrollments", "/api/class-sessions",
  "/api/class-waiting-list", "/api/classes", "/api/coach-compensation", "/api/coaches",
  "/api/communication", "/api/dashboard", "/api/discounts", "/api/events", "/api/groups",
  "/api/leads", "/api/leak-actions", "/api/limits", "/api/me", "/api/messages/send",
  "/api/metrics", "/api/migrations", "/api/notifications/history", "/api/notifications/send",
  "/api/payments", "/api/public/academies", "/api/public/clusters", "/api/public/events",
  "/api/push", "/api/push-tokens", "/api/quick-actions", "/api/rate-limit-test",
  "/api/receipts", "/api/reports", "/api/stripe/checkout", "/api/templates",
  "/api/transactions", "/api/user-preferences", "/api/users", "/api/whatsapp",
  // Advanced analytics: its screens are outside the launch. Before opening it
  // again, what it says about money is for owner and admin (`canSeeMoney`).
  "/api/v1/capacity", "/api/v1/health-scores", "/api/v1/insights", "/api/v1/metrics", "/api/v1/retention",
] as const;

function atSegment(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function decodedPath(pathname: string): string {
  try { return decodeURIComponent(pathname); } catch { return pathname; }
}

/** Historical API answered with 410 before any rate limiter or handler runs. */
export function isRetiredLaunchApi(pathname: string): boolean {
  pathname = decodedPath(pathname);
  return [...RETIRED_LAUNCH_API_PREFIXES, ...RETIRED_OLD_PANEL_API_PREFIXES].some(prefix => atSegment(pathname, prefix));
}

/** Historical page answered with a real 404 before App Router renders it. */
export function isOutsideEssentialLaunch(pathname: string): boolean {
  pathname = decodedPath(pathname);
  if ([
    "/owner/insights", "/owner/health-score", "/marketplace",
    "/academy-marketplace", "/dashboard/marketplace",
    "/academias", "/coaches", "/events", "/empleo",
    // /integraciones presented paid Stripe checkout as available while billing
    // is closed; /docs published the whole API contract to any visitor.
    "/integraciones", "/integrations", "/docs",
  ].some(prefix => atSegment(pathname, prefix))) return true;
  // The old /app/*/(marketplace|store|subdomain) pages were removed together
  // with the whole /app panel (permanent redirect in next.config.mjs).
  return /^\/a\/[^/]+\/tienda(?:\/|$)/.test(pathname);
}

/**
 * What a visitor (or crawler) gets at a retired marketing URL. Search engines
 * still list some of these pages, so each one answers with a permanent signal:
 * a 301 to the closest live page when there is an equivalent, or 410 Gone
 * when there is none (a soft redirect to an unrelated page reads as a soft
 * 404 and keeps the old URL in the index longer).
 */
export type RetiredMarketingOutcome =
  | { status: 301; location: string }
  | { status: 410 };

const RETIRED_MARKETING_RULES: ReadonlyArray<{ pattern: RegExp; outcome: RetiredMarketingOutcome }> = [
  // Disciplines outside the launch focus: the live site says it covers only
  // artística and rítmica, so no page is an equivalent; sending them to the
  // home page would be a soft 404.
  {
    pattern: /^\/(?:gimnasia-acrobatica|trampolin|acrobatic-gymnastics|trampoline)(?:\/|$)/,
    outcome: { status: 410 },
  },
  // Per-module landings and comparisons are summarised on /features.
  { pattern: /^\/(?:modules|comparativas)(?:\/|$)/, outcome: { status: 301, location: "/features" } },
  // The company story page is withdrawn; home is the closest live page.
  { pattern: /^\/sobre-nosotros(?:\/|$)/, outcome: { status: 301, location: "/" } },
  // The changelog listed retired features (job board, «atletas») and stopped
  // in September 2026; nothing replaces it (04-12-2026).
  { pattern: /^\/changelog(?:\/|$)/, outcome: { status: 410 } },
];

/** Everything the blog serves. Any other address under /blog answers 410. */
const LIVE_BLOG_PATHS: ReadonlySet<string> = new Set([
  "/blog", "/blog/feed.xml", ...BLOG_SLUGS.map(slug => `/blog/${slug}`),
]);

/**
 * The blog came back on 24-12-2026 with four articles withdrawn: three had
 * invented figures or functions the product does not have (410). The fourth
 * gave wrong dates for the RFEG licence, and the calendar guide has the right ones.
 */
const MOVED_BLOG_PATHS: Readonly<Record<string, string>> = {
  "/blog/ficha-federativa-rfeg-gestion": "/blog/calendario-rfeg-2027-licencias-inscripciones",
};

/** `pathname` may carry the old language prefix; the live address never does. */
function blogOutcome(pathname: string, unlocalized: string): RetiredMarketingOutcome | null {
  const path = unlocalized.replace(/\/$/, "");
  const live = MOVED_BLOG_PATHS[path] ?? (LIVE_BLOG_PATHS.has(path) ? path : null);
  if (!live) return { status: 410 };
  return live === pathname.replace(/\/$/, "") ? null : { status: 301, location: live };
}

/**
 * Discipline landings (stage 3 of the public site, 04-12-2026). Their old
 * cluster URLs (localized, per country, in English) answer 301 to the landing.
 */
const LANDING_ALIASES: ReadonlyArray<{ pattern: RegExp; landing: string }> = [
  { pattern: /^\/(?:gimnasia-artistica|artistic-gymnastics)(?:\/|$)/, landing: "/gimnasia-artistica" },
  { pattern: /^\/(?:gimnasia-ritmica|rhythmic-gymnastics)(?:\/|$)/, landing: "/gimnasia-ritmica" },
];

/** Outcome for a retired marketing URL, or null when the path is not retired. */
export function retiredMarketingOutcome(pathname: string): RetiredMarketingOutcome | null {
  const decoded = decodedPath(pathname);
  const unlocalized = decoded.replace(/^\/(?:es|en)(?=\/)/, "");
  const alias = LANDING_ALIASES.find(({ pattern }) => pattern.test(unlocalized));
  if (alias) return decoded === alias.landing ? null : { status: 301, location: alias.landing };
  if (atSegment(unlocalized, "/blog")) return blogOutcome(decoded, unlocalized);
  return RETIRED_MARKETING_RULES.find(({ pattern }) => pattern.test(unlocalized))?.outcome ?? null;
}

export function isRetiredLaunchMarketing(pathname: string): boolean {
  return retiredMarketingOutcome(pathname) !== null;
}
