import { createHmac } from "node:crypto";

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ success: true, limit: 100, remaining: 99, reset: Math.floor(Date.now() / 1000) + 60 }),
  getLimitForRoute: () => ({ limit: 100, window: 60 }),
  getClientIdentifier: () => "ip:test",
}));

import { middleware } from "../middleware";

/**
 * The session a password sign-in leaves is written by the page, and Safari
 * drops what a page writes after seven days. These tests run the real Supabase
 * client; only its token endpoint is simulated.
 */
const COOKIE = "sb-project-auth-token";
const JWT_SECRET = "test-only-jwt-secret";
const FOUR_HUNDRED_DAYS = 400 * 24 * 60 * 60;
const seconds = (fromNow: number) => Math.floor(Date.now() / 1000) + fromNow;

function accessToken(role: string, expiresAt: number) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "user-1", role: "authenticated", exp: expiresAt, app_metadata: { role } })}`;
  return `${unsigned}.${createHmac("sha256", JWT_SECRET).update(unsigned).digest("base64url")}`;
}

function session({ refreshToken = "first", expiresAt = seconds(3600), role = "owner" } = {}) {
  return {
    access_token: accessToken(role, expiresAt),
    refresh_token: refreshToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user: { id: "user-1", email: "test@example.com" },
  };
}

const encode = (value: object) => `base64-${Buffer.from(JSON.stringify(value)).toString("base64url")}`;
const decode = (value: string) => JSON.parse(Buffer.from(value.slice("base64-".length), "base64url").toString("utf8"));
const openingAScreen = { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" };
/** What Next asks for in the background: moving to another screen, or getting one ready. */
const inBackground = { accept: "*/*" };
const visit = (path: string, value?: object, headers: Record<string, string> = openingAScreen) =>
  middleware(
    new NextRequest(`https://zaltyko.test${path}`, {
      headers: { ...headers, ...(value ? { cookie: `theme=dark; ${COOKIE}=${encode(value)}` } : {}) },
    })
  );
const refusal = (status: number, code: string) => async () => Response.json({ code: status, error_code: code, msg: code }, { status });
/** What the page behind the middleware receives. */
const forwardedCookies = (response: Response) => response.headers.get("x-middleware-request-cookie") ?? "";

describe("the server keeps the session of the private pages", () => {
  const tokenEndpoint = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    vi.stubEnv("SUPABASE_JWT_SECRET", JWT_SECRET);
    tokenEndpoint.mockReset();
    vi.stubGlobal("fetch", tokenEndpoint);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(["/familia", "/familia/gimnasta-1", "/owner", "/owner/attendance", "/billing", "/auth/redirect"])(
    "saves a session in force again on %s, without asking Supabase",
    async (path) => {
      const current = session();
      const response = await visit(path, current);
      expect(response.cookies.get(COOKIE)).toMatchObject({ value: encode(current), maxAge: FOUR_HUNDRED_DAYS, path: "/", sameSite: "lax" });
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(tokenEndpoint).not.toHaveBeenCalled();
    }
  );

  it("saves every piece of a long session", async () => {
    const value = encode({ ...session(), user: { id: "user-1", user_metadata: { note: "x".repeat(3000) } } });
    const pieces = value.match(/.{1,3180}/g)!;
    expect(pieces.length).toBeGreaterThan(1);
    const cookie = pieces.map((piece, index) => `${COOKIE}.${index}=${piece}`).join("; ");
    const response = await middleware(new NextRequest("https://zaltyko.test/familia", { headers: { ...openingAScreen, cookie } }));
    expect(pieces.map((_, index) => response.cookies.get(`${COOKIE}.${index}`))).toEqual(
      pieces.map((piece) => expect.objectContaining({ value: piece, maxAge: FOUR_HUNDRED_DAYS }))
    );
  });

  it("renews a session an hour old, saves it and hands it to the page", async () => {
    tokenEndpoint.mockImplementation(async () => Response.json(session({ refreshToken: "second" })));
    const response = await visit("/familia", session({ expiresAt: seconds(-30) }));
    expect(tokenEndpoint).toHaveBeenCalledTimes(1);
    const saved = response.cookies.get(COOKIE)!;
    expect(decode(saved.value).refresh_token).toBe("second");
    expect(saved.maxAge).toBe(FOUR_HUNDRED_DAYS);
    expect(forwardedCookies(response)).toContain(`${COOKIE}=${saved.value}`);
    expect(forwardedCookies(response)).toContain("theme=dark");
  });

  it.each<[number, string]>([
    [400, "refresh_token_already_used"],
    [400, "refresh_token_not_found"],
    [403, "session_not_found"],
  ])("forgets a session Supabase no longer accepts: %i %s", async (status, code) => {
    tokenEndpoint.mockImplementation(refusal(status, code));
    const response = await visit("/familia", session({ expiresAt: seconds(-30) }));
    expect(response.cookies.get(COOKIE)).toMatchObject({ value: "", maxAge: 0 });
    // When the page redirects, Next repeats the cookie without its Max-Age=0.
    expect(response.headers.get("set-cookie")).toContain("Expires=Thu, 01 Jan 1970");
    expect(forwardedCookies(response)).not.toContain(COOKIE);
    expect(forwardedCookies(response)).toContain("theme=dark");
  });

  it("keeps the session when Supabase refuses for now: too many requests", async () => {
    tokenEndpoint.mockImplementation(refusal(429, "over_request_rate_limit"));
    const response = await visit("/familia", session({ expiresAt: seconds(-30) }));
    expect(tokenEndpoint).toHaveBeenCalled();
    expect(response.cookies.get(COOKIE)).toBeUndefined();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    // Nothing was changed for the page either.
    expect(response.headers.get("x-middleware-request-cookie") ?? COOKIE).toContain(COOKIE);
  });

  it.each<[string, () => Promise<Response>]>([
    ["fails", async () => new Response("unavailable", { status: 503 })],
    ["does not answer", () => new Promise<Response>(() => undefined)],
  ])("keeps the session as it was when Supabase %s", async (_label, answer) => {
    vi.useFakeTimers();
    tokenEndpoint.mockImplementation(answer);
    const pending = visit("/familia", session({ expiresAt: seconds(-30) }));
    // The retries of the client, half a minute, are not added to the wait of the page.
    await vi.advanceTimersByTimeAsync(5_000);
    const response = await Promise.race([pending, Promise.resolve(null)]);
    expect(response?.cookies.get(COOKIE)).toBeUndefined();
    expect(response?.headers.get("x-middleware-next")).toBe("1");
  });

  it.each(["/", "/pricing", "/auth/login", "/auth/callback"])("leaves the session alone on %s", async (path) => {
    const response = await visit(path, session({ expiresAt: seconds(-30) }));
    expect(response.cookies.get(COOKIE)).toBeUndefined();
    expect(tokenEndpoint).not.toHaveBeenCalled();
  });

  it("does not save it again in the background, where it could undo a sign-out", async () => {
    const response = await visit("/familia", session({ expiresAt: seconds(1800) }), inBackground);
    expect(response.cookies.get(COOKIE)).toBeUndefined();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("saves it on the first screen after signing in, which Next opens in the background", async () => {
    const current = session({ expiresAt: seconds(3590) });
    expect((await visit("/familia", current, inBackground)).cookies.get(COOKIE)?.value).toBe(encode(current));
  });

  it("saves it on a screen opened through the service worker, which asks for it as a plain fetch", async () => {
    const current = session({ expiresAt: seconds(1800) });
    const response = await visit("/familia", current, { ...openingAScreen, "sec-fetch-dest": "empty", "sec-fetch-mode": "same-origin" });
    expect(response.cookies.get(COOKIE)?.value).toBe(encode(current));
  });

  it("leaves alone the leftover of another Supabase project", async () => {
    const other = "sb-another-auth-token";
    const response = await middleware(
      new NextRequest("https://zaltyko.test/familia", { headers: { ...openingAScreen, cookie: `${other}=${encode(session())}; ${COOKIE}=${encode(session())}` } })
    );
    expect(response.cookies.get(COOKIE)).toBeDefined();
    expect(response.cookies.get(other)).toBeUndefined();
  });

  // The client fails on its own with these, outside any try: it must not see them.
  it.each(["base64-not-a-session", "base64-", "not-json", `base64-${Buffer.from("null").toString("base64url")}`])(
    "clears a session it cannot read: %s",
    async (value) => {
      const cookie = `theme=dark; ${COOKIE}=${value}`;
      const response = await middleware(new NextRequest("https://zaltyko.test/familia", { headers: { ...openingAScreen, cookie } }));
      expect(response.cookies.get(COOKIE)).toMatchObject({ value: "", maxAge: 0 });
      expect(forwardedCookies(response)).toBe("theme=dark");
      expect(tokenEndpoint).not.toHaveBeenCalled();
    }
  );

  it("is not confused by a piece left from an older, longer session", async () => {
    const current = session();
    const cookie = `${COOKIE}=${encode(current)}; ${COOKIE}.1=leftover`;
    const response = await middleware(new NextRequest("https://zaltyko.test/familia", { headers: { ...openingAScreen, cookie } }));
    expect(response.cookies.get(COOKIE)?.value).toBe(encode(current));
  });

  it("does nothing for somebody who has not signed in", async () => {
    const response = await visit("/owner");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(tokenEndpoint).not.toHaveBeenCalled();
  });

  it("lets a super admin back in after an hour, without the sign-in page", async () => {
    tokenEndpoint.mockImplementation(async () => Response.json(session({ refreshToken: "second", role: "super_admin" })));
    const response = await visit("/super-admin/dashboard", session({ expiresAt: seconds(-30), role: "super_admin" }));
    expect(response.headers.get("location")).toBeNull();
    expect(decode(response.cookies.get(COOKIE)!.value).refresh_token).toBe("second");
  });

  it("still sends anybody else away from the super admin, with the renewed session saved", async () => {
    tokenEndpoint.mockImplementation(async () => Response.json(session({ refreshToken: "second" })));
    const response = await visit("/super-admin/dashboard", session({ expiresAt: seconds(-30) }));
    expect(response.headers.get("location")).toBe("https://zaltyko.test/auth/login");
    expect(decode(response.cookies.get(COOKIE)!.value).refresh_token).toBe("second");
  });
});
