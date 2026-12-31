import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const rateLimitMock = vi.fn();

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: rateLimitMock,
  getLimitForRoute: () => ({ limit: 100, window: 60 }),
  getClientIdentifier: () => "ip:test",
}));

import { config as rootConfig, middleware } from "../middleware";
import { config } from "../src/middleware";

/** Mirrors Next's matcher semantics for the two entry shapes used here. */
function runsMiddleware(pathname: string, matchers: readonly string[]): boolean {
  return matchers.some(matcher => matcher.endsWith("/:path*")
    ? pathname === matcher.slice(0, -"/:path*".length) || pathname.startsWith(matcher.slice(0, -":path*".length))
    : new RegExp(`^${matcher}$`).test(pathname));
}

describe("middleware matcher", () => {
  it("keeps the root copy identical to the src/middleware.ts that Next reads", () => {
    expect(rootConfig.matcher).toEqual(config.matcher);
  });

  it.each(["/api/products/x.png", "/api/marketplace/listings/x.svg", "/api/checkout", "/api", "/api/docs/spec.webp"])(
    "runs on API path %s even with an image-like suffix",
    path => expect(runsMiddleware(path, config.matcher)).toBe(true)
  );

  it.each(["/", "/pricing", "/owner", "/a/club/tienda", "/docs"])("runs on page %s", path => {
    expect(runsMiddleware(path, config.matcher)).toBe(true);
  });

  it.each(["/_next/static/chunk.js", "/_next/image", "/favicon.ico", "/brand/logo.svg", "/hero.webp"])(
    "skips static asset %s",
    path => expect(runsMiddleware(path, config.matcher)).toBe(false)
  );
});

describe("middleware", () => {
  it("serves the invitation landing without an Auth redirect and prevents referrers or caching", async () => {
    const response = await middleware(new NextRequest("https://zaltyko.test/staff/accept"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
  it("permite comprobar contraseñas filtradas y limita Supabase local a desarrollo", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    try {
      vi.stubEnv("NODE_ENV", "development");
      const dev = await middleware(new NextRequest("http://localhost:3109/pricing"));
      expect(dev.headers.get("Content-Security-Policy")).toContain("http://127.0.0.1:54321");
      vi.stubEnv("NODE_ENV", "production");
      const prod = await middleware(new NextRequest("https://zaltyko.com/pricing"));
      expect(prod.headers.get("Content-Security-Policy")).not.toContain("127.0.0.1");
      expect(prod.headers.get("Content-Security-Policy")).toContain("https://api.pwnedpasswords.com");
    } finally { vi.unstubAllEnvs(); }
  });
  it("redirects www before interpreting it as an academy subdomain", async () => {
    const response = await middleware(new NextRequest("https://www.zaltyko.com/pricing", {
      headers: { host: "www.zaltyko.com" },
    }));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://zaltyko.com/pricing");
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("preserves security headers and query parameters on academy rewrites", async () => {
    const previous = process.env.ENABLE_ACTOR_PAGES;
    process.env.ENABLE_ACTOR_PAGES = "true";
    try {
      const response = await middleware(new NextRequest("https://club-test.zaltyko.com/?lang=es", {
        headers: { host: "club-test.zaltyko.com" },
      }));
      expect(response.headers.get("x-middleware-rewrite")).toBe("https://zaltyko.com/a/club-test?lang=es");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    } finally {
      if (previous === undefined) delete process.env.ENABLE_ACTOR_PAGES;
      else process.env.ENABLE_ACTOR_PAGES = previous;
    }
  });

  it.each(["/a/club-test", "/c/club-test", "/g/grupo", "/p/perfil", "/sitemap-actor-pages.xml"])(
    "answers a disabled experimental page %s with a non-indexable 404", async path => {
      const response = await middleware(new NextRequest(`https://zaltyko.test${path}`));
      expect(response.status).toBe(404);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
      expect(response.headers.get("x-middleware-next")).toBeNull();
    }
  );

  it("hides experimental academy subdomains by default", async () => {
    const response = await middleware(new NextRequest("https://club-test.zaltyko.com/", {
      headers: { host: "club-test.zaltyko.com" },
    }));
    expect(response.status).toBe(404);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  beforeEach(() => {
    rateLimitMock.mockReset();
    rateLimitMock.mockResolvedValue({
      success: true,
      limit: 100,
      remaining: 99,
      reset: Math.floor(Date.now() / 1000) + 60,
    });
  });

  it.each([
    "/owner/insights", "/owner/health-score/setup", "/owner/health-score/setup/preview",
    "/marketplace", "/marketplace/nuevo", "/dashboard/marketplace/mis-productos",
    "/a/club-test/tienda", "/a/club-test/tienda/success",
    "/academias", "/coaches", "/events", "/empleo", "/%6darketplace",
    "/integraciones", "/integrations", "/docs",
  ])("returns a real 404 before rendering the retired route %s", async path => {
    vi.stubEnv("ENABLE_ACADEMY_MARKETPLACE", "true");
    vi.stubEnv("ENABLE_B2B_STORE", "true");
    vi.stubEnv("ENABLE_ACTOR_PAGES", "true");
    try {
      const response = await middleware(new NextRequest(`https://zaltyko.test${path}`));
      expect(response.status).toBe(404);
      expect(response.headers.get("x-middleware-next")).toBeNull();
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      // Without a body or a type, a browser saves it as a file.
      expect(response.headers.get("Content-Type")).toContain("text/html");
      expect(await response.text()).toContain("No encontramos esta página");
      expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(rateLimitMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it.each([
    ["GET", "/api/marketplace"], ["GET", "/api/marketplace/listings"], ["GET", "/api/%6darketplace"],
    ["POST", "/api/marketplace/mis-productos"],
    ["POST", "/api/checkout"],
    ["GET", "/api/products"], ["PATCH", "/api/products/product-id"], ["GET", "/api/products/product-id/variants"],
    ["GET", "/api/listing-categories"], ["GET", "/api/listing-categories/tree"],
    ["POST", "/api/academy/stripe-connect/onboard"],
    ["POST", "/api/academy/subdomain"],
    ["GET", "/api/advertising/zones/sidebar"],
    ["GET", "/api/docs"],
    ["GET", "/api/products/x.png"],
    ["GET", "/api/marketplace/listings/x.svg"],
    ["POST", "/api/invitations"], ["POST", "/api/invitations/complete"], ["DELETE", "/api/invitations/invitation-id"],
    ["POST", "/api/athletes/invite"], ["POST", "/api/athletes/invite/complete-profile"],
    ["GET", "/api/athletes/invite/state/token"],
    ["GET", "/api/link-requests"], ["PATCH", "/api/link-requests/request-id"], ["PATCH", "/api/link%2Drequests/request-id"],
    ["POST", "/api/admin/users"],
  ])("answers 410 for retired API %s %s even with every experimental flag on", async (method, path) => {
    vi.stubEnv("ENABLE_ACADEMY_MARKETPLACE", "true");
    vi.stubEnv("ENABLE_B2B_STORE", "true");
    vi.stubEnv("ENABLE_ACTOR_PAGES", "true");
    try {
      const response = await middleware(new NextRequest(`https://zaltyko.test${path}`, { method }));
      expect(response.status).toBe(410);
      await expect(response.json()).resolves.toMatchObject({ ok: false, code: "ROUTE_RETIRED" });
      expect(response.headers.get("x-middleware-next")).toBeNull();
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(rateLimitMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it("keeps the store closed on an academy subdomain, where the rewrite skips middleware", async () => {
    vi.stubEnv("ENABLE_ACTOR_PAGES", "true");
    vi.stubEnv("ENABLE_B2B_STORE", "true");
    try {
      const response = await middleware(new NextRequest("https://club-test.zaltyko.com/tienda", {
        headers: { host: "club-test.zaltyko.com" },
      }));
      expect(response.status).toBe(404);
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    } finally { vi.unstubAllEnvs(); }
  });

  it.each([
    ["/comparativas/zaltyko-vs-excel", "/features"],
    ["/sobre-nosotros", "/"],
    ["/modules/comunicacion", "/features"],
    ["/es/gimnasia-ritmica/espana", "/gimnasia-ritmica"],
    ["/en/artistic-gymnastics", "/gimnasia-artistica"],
  ])("permanently redirects retired marketing %s to %s", async (path, location) => {
    const response = await middleware(new NextRequest(`https://zaltyko.test${path}?next=https://other.invalid`));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(`https://zaltyko.test${location}`);
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });

  it.each(["/blog/migrar-excel", "/en/acrobatic-gymnastics/spain", "/trampolin"])(
    "answers retired %s, which has no live equivalent, with a readable, non-indexable 410", async path => {
    const response = await middleware(new NextRequest(`https://zaltyko.test${path}?next=https://other.invalid`));
    expect(response.status).toBe(410);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    const body = await response.text();
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).toContain('href="/"');
    expect(body).not.toContain("other.invalid");
    // For people: the brand (DESIGN.md) in a plain <style>, and nothing from outside.
    expect(body).toContain("<style>");
    expect(body).toContain("Gabarito");
    expect(body).not.toMatch(/<script|<link|https?:\/\//);
  });

  it.each(["/pricing", "/auth/callback", "/owner", "/owner/subscription", "/api/v1/owner/saas/usage", "/marketplaces", "/owner/insights-extra", "/api/productsx", "/api/public/trial-requests"])("keeps essential or distinct segment %s on its existing route", async path => {
    const response = await middleware(new NextRequest(`https://zaltyko.test${path}`));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("allows an API mutation when the rate limit succeeds", async () => {
    const response = await middleware(
      new NextRequest("https://zaltyko.test/api/academies", { method: "POST" })
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("99");
  });

  it("blocks Preview writes when its Supabase URL points at production", async () => {
    const previousEnv = process.env.VERCEL_ENV;
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.VERCEL_ENV = "preview";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://jegxfahsvugilbthbked.supabase.co";
    try {
      const response = await middleware(
        new NextRequest("https://zaltyko-preview.vercel.app/api/academies", { method: "POST" })
      );

      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toMatchObject({ error: "PREVIEW_WRITE_BLOCKED" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(rateLimitMock).not.toHaveBeenCalled();
    } finally {
      if (previousEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = previousEnv;
      if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    }
  });

  it("allows Preview writes when Supabase targets the E2E sandbox", async () => {
    const previousEnv = process.env.VERCEL_ENV;
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const previousDatabaseUrl = process.env.DATABASE_URL_POOL;
    process.env.VERCEL_ENV = "preview";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://aeeootdmuiqkfeernskw.supabase.co";
    delete process.env.DATABASE_URL_POOL;
    try {
      const response = await middleware(
        new NextRequest("https://zaltyko-preview.vercel.app/api/academies", { method: "POST" })
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(rateLimitMock).toHaveBeenCalledOnce();
    } finally {
      if (previousEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = previousEnv;
      if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL_POOL;
      else process.env.DATABASE_URL_POOL = previousDatabaseUrl;
    }
  });

  it("blocks Preview writes if any database pool still targets production", async () => {
    const previousEnv = process.env.VERCEL_ENV;
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const previousDatabaseUrl = process.env.DATABASE_URL_POOL;
    process.env.VERCEL_ENV = "preview";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://aeeootdmuiqkfeernskw.supabase.co";
    process.env.DATABASE_URL_POOL =
      "postgresql://postgres.jegxfahsvugilbthbked:placeholder@aws-0-eu-north-1.pooler.supabase.com:6543/postgres";
    try {
      const response = await middleware(
        new NextRequest("https://zaltyko-preview.vercel.app/api/academies", { method: "POST" })
      );

      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toMatchObject({ error: "PREVIEW_WRITE_BLOCKED" });
      expect(rateLimitMock).not.toHaveBeenCalled();
    } finally {
      if (previousEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = previousEnv;
      if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL_POOL;
      else process.env.DATABASE_URL_POOL = previousDatabaseUrl;
    }
  });

  it("returns 429 only when the rate limit is exceeded", async () => {
    rateLimitMock.mockResolvedValue({
      success: false,
      limit: 100,
      remaining: 0,
      reset: Math.floor(Date.now() / 1000) + 60,
    });

    const response = await middleware(
      new NextRequest("https://zaltyko.test/api/academies", { method: "POST" })
    );

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      code: "RATE_LIMIT_EXCEEDED",
    });
  });

  it.each(["/familia", "/familia/cuotas", "/familia/gimnastas/a1000000-0000-4000-8000-000000000041"])(
    "rate-limits the family portal page %s and forbids caching or indexing",
    async (path) => {
      const response = await middleware(new NextRequest(`https://zaltyko.test${path}`));
      expect(rateLimitMock).toHaveBeenCalledOnce();
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
    }
  );

  it("answers 429 on the family portal when the rate limit is exceeded", async () => {
    rateLimitMock.mockResolvedValue({
      success: false,
      limit: 100,
      remaining: 0,
      reset: Math.floor(Date.now() / 1000) + 60,
    });
    const response = await middleware(new NextRequest("https://zaltyko.test/familia/cuotas"));
    expect(response.status).toBe(429);
  });

  it("does not treat look-alike paths as the family portal", async () => {
    const response = await middleware(new NextRequest("https://zaltyko.test/familiares"));
    expect(rateLimitMock).not.toHaveBeenCalled();
    expect(response.headers.get("Cache-Control")).not.toBe("private, no-store");
  });

  it("does not localize application or commercial routes without localized handlers", async () => {
    const pricingResponse = await middleware(new NextRequest("https://zaltyko.test/pricing"));
    const academyResponse = await middleware(
      new NextRequest("https://zaltyko.test/owner")
    );

    expect(pricingResponse.headers.get("location")).toBeNull();
    expect(pricingResponse.headers.get("x-middleware-next")).toBe("1");
    expect(academyResponse.headers.get("location")).toBeNull();
    expect(academyResponse.headers.get("x-middleware-next")).toBe("1");
  });

  it("keeps the canonical public route /ayuda unlocalized", async () => {
    const response = await middleware(
      new NextRequest("https://zaltyko.test/ayuda", {
        headers: { "accept-language": "en-US" },
      })
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("withdraws the historical company story without localizing or forwarding parameters", async () => {
    const response = await middleware(
      new NextRequest("https://zaltyko.test/sobre-nosotros", {
        headers: { "accept-language": "en-US" },
      })
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://zaltyko.test/");
    expect(response.headers.get("x-middleware-next")).toBeNull();
  });

  it("sends historical SEO clusters to the discipline landing", async () => {
    const response = await middleware(
      new NextRequest("https://zaltyko.test/gimnasia-artistica/espana", {
        headers: { "accept-language": "es-ES" },
      })
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://zaltyko.test/gimnasia-artistica"
    );
  });

  it("does not redirect a live artistic gymnastics landing", async () => {
    const response = await middleware(new NextRequest("https://zaltyko.test/gimnasia-artistica"));
    expect(response.status).not.toBe(301);
    expect(response.status).not.toBe(404);
    expect(response.status).not.toBe(410);
  });
});
