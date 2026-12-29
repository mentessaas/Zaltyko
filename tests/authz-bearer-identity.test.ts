import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const COOKIE_USER = "11111111-1111-4111-8111-111111111111";
const APP_USER = "22222222-2222-4222-8222-222222222222";

const mocks = vi.hoisted(() => ({ cookieGetUser: vi.fn(), bearerGetUser: vi.fn(), warn: vi.fn(), cookies: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: mocks.cookieGetUser } }) }));
vi.mock("@/lib/supabase/bearer-client", () => ({
  createBearerSupabaseClient: () => ({ auth: { getUser: mocks.bearerGetUser } }),
}));
vi.mock("@/lib/dev-session", () => ({ getDevSessionFromCookieStore: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/logger", () => ({ logger: { warn: mocks.warn, error: vi.fn() } }));
vi.mock("@/db", () => ({ db: {} }));

import { BEARER_API_ENV_FLAG, usesBearerIdentity } from "@/lib/authz/bearer-identity";
import { resolveUserId } from "@/lib/authz/user-resolver";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

let serial = 0;
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;
/** Each token is different, so the 2-second cache never links two tests. */
function jwt(claims: Record<string, unknown> = {}) {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  serial += 1;
  return `${part({ alg: "HS256" })}.${part({ sub: APP_USER, role: "authenticated", exp: inOneHour(), serial, ...claims })}.c2lnbmF0dXJl`;
}
function request(authorization: string | null, path = "/api/v1/owner/athletes", headers: Record<string, string> = {}) {
  return new Request(`https://zaltyko.test${path}`, {
    method: "POST",
    headers: { ...(authorization === null ? {} : { authorization }), ...headers },
  });
}

beforeEach(() => {
  vi.stubEnv(BEARER_API_ENV_FLAG, "true");
  for (const mock of [mocks.cookieGetUser, mocks.bearerGetUser, mocks.warn, mocks.cookies]) mock.mockReset();
  serial += 1;
  const cookie = [{ name: "sb-test-auth-token", value: `cookie-${serial}` }];
  mocks.cookies.mockResolvedValue({ getAll: () => cookie });
  mocks.cookieGetUser.mockResolvedValue({ data: { user: { id: COOKIE_USER } } });
  mocks.bearerGetUser.mockResolvedValue({ data: { user: { id: APP_USER } }, error: null });
});

describe("session token on /api/v1", () => {
  it("identifies the owner of a token Supabase accepts, without looking at the cookie", async () => {
    const token = jwt();
    await expect(resolveUserId(request(`Bearer ${token}`))).resolves.toBe(APP_USER);
    expect(mocks.bearerGetUser).toHaveBeenCalledWith(token);
    expect(mocks.cookies).not.toHaveBeenCalled();
  });

  it("asks once for a burst with the same token", async () => {
    const token = jwt();
    const users = await Promise.all([1, 2, 3].map(() => resolveUserId(request(`Bearer ${token}`))));
    expect(users).toEqual([APP_USER, APP_USER, APP_USER]);
    expect(mocks.bearerGetUser).toHaveBeenCalledTimes(1);
  });

  it("never falls back to the cookie when the token is bad, and does not log it", async () => {
    mocks.bearerGetUser.mockResolvedValue({ data: { user: null }, error: { code: "session_not_found" } });
    const revoked = jwt();
    await expect(resolveUserId(request(`Bearer ${revoked}`))).resolves.toBeNull();
    mocks.bearerGetUser.mockRejectedValueOnce(new Error(`network ${revoked}`));
    await expect(resolveUserId(request(`Bearer ${jwt()}`))).resolves.toBeNull();
    mocks.bearerGetUser.mockResolvedValue({ data: { user: { id: COOKIE_USER } }, error: null });
    await expect(resolveUserId(request(`Bearer ${jwt()}`))).resolves.toBeNull();
    expect(mocks.cookies).not.toHaveBeenCalled();
    expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain(revoked);
  });

  it.each([
    ["empty", () => "Bearer "],
    ["no token", () => "Bearer"],
    ["not a token", () => "Bearer hello"],
    ["two tokens", () => `Bearer ${jwt()}, Bearer ${jwt()}`],
    ["unreadable content", () => "Bearer a.b.c"],
    ["too long", () => `Bearer ${jwt({ filler: "x".repeat(9000) })}`],
    ["expired", () => `Bearer ${jwt({ exp: Math.floor(Date.now() / 1000) - 1 })}`],
    ["without expiry", () => `Bearer ${jwt({ exp: undefined })}`],
    ["without user", () => `Bearer ${jwt({ sub: undefined })}`],
    ["public key", () => `Bearer ${jwt({ role: "anon" })}`],
    ["service key", () => `Bearer ${jwt({ role: "service_role" })}`],
    ["OAuth client", () => `Bearer ${jwt({ client_id: "third-party" })}`],
    ["anonymous user", () => `Bearer ${jwt({ is_anonymous: true })}`],
  ])("refuses a header that is %s without asking anyone", async (_label, header) => {
    await expect(resolveUserId(request(header()))).resolves.toBeNull();
    expect(mocks.bearerGetUser).not.toHaveBeenCalled();
    expect(mocks.cookies).not.toHaveBeenCalled();
  });
});

describe("where the token counts", () => {
  it.each([
    "/api/athletes",
    "/api/me/classes",
    "/api/super-admin/users",
    "/api/v1",
    "/api/v10/owner/athletes",
    "/api/v1/a-route-nobody-reviewed",
    "/api/v1/admin/saas/webhooks/e1/reconciliation/confirm",
    "/api/v1/organizations/bootstrap",
    // Lasting access
    "/api/v1/owner/staff/invitations",
    "/api/v1/owner/staff/access",
    "/api/v1/owner/staff/members/m1/access",
    "/api/v1/owner/family-access",
    "/api/v1/owner/guardians/g1/contacts",
    "/api/v1/family/invitations/accept",
    "/api/v1/staff/invitations/accept",
    // Money and plan
    "/api/v1/owner/billing/manual-payments",
    "/api/v1/owner/billing/written-payments",
    "/api/v1/owner/billing/monthly-invoices/issue",
    "/api/v1/owner/payments/connect/link",
    "/api/v1/owner/payments/automatic-collection",
    "/api/v1/family/payment-methods",
    "/api/v1/owner/saas/checkout",
    "/api/v1/owner/saas/usage",
    // Everything at once, or gone
    "/api/v1/owner/data-export",
    "/api/v1/owner/athlete-import/confirm",
    "/api/v1/owner/athletes/a1/archive",
    "/api/v1/owner/trial-requests/r1/anonymize",
    // Other spellings of an open route
    "/api/v1/owner/%61thletes",
    "/api/v1/owner//athletes",
    "/api/v1/owner/athletes/",
    "/api/v1/owner/athletes/a1/../../data-export",
  ])("ignores it on %s: the cookie decides and writes need the same origin", async (path) => {
    const incoming = request(`Bearer ${jwt()}`, path);
    expect(usesBearerIdentity(incoming)).toBe(false);
    expect(hasSameOrigin(incoming)).toBe(false);
    await expect(resolveUserId(incoming)).resolves.toBe(COOKIE_USER);
    expect(mocks.bearerGetUser).not.toHaveBeenCalled();
  });

  it("ignores it everywhere while the flag is off, and other schemes always", async () => {
    await expect(resolveUserId(request("Basic dXNlcjpwYXNz"))).resolves.toBe(COOKIE_USER);
    for (const value of ["", "1", "TRUE"]) {
      vi.stubEnv(BEARER_API_ENV_FLAG, value);
      const incoming = request(`Bearer ${jwt()}`);
      expect(hasSameOrigin(incoming)).toBe(false);
      await expect(resolveUserId(incoming)).resolves.toBe(COOKIE_USER);
    }
    expect(mocks.bearerGetUser).not.toHaveBeenCalled();
  });
});

describe("the list of app routes", () => {
  it.each(["owner/attendance/sync", "owner/sessions/s1/attendance", "owner/athletes/a1", "owner/groups/g1/memberships/m1", "family/notices/read"])(
    "opens %s",
    (route) => expect(usesBearerIdentity(request(`Bearer ${jwt()}`, `/api/v1/${route}`))).toBe(true)
  );

  it("names only routes that exist", () => {
    const source = readFileSync(join(process.cwd(), "src/lib/authz/bearer-identity.ts"), "utf8");
    const routes = [...source.matchAll(/^ {2}"((?:owner|family)\/[^"]+)",$/gmu)].map((match) => match[1]!);
    expect(routes.length).toBeGreaterThan(25);
    const exists = (directory: string, [segment, ...rest]: string[]): boolean => {
      if (segment === undefined) return readdirSync(directory).includes("route.ts");
      const next = readdirSync(directory).find((entry) => (segment === "*" ? entry.startsWith("[") : entry === segment));
      return next !== undefined && exists(join(directory, next), rest);
    };
    const missing = routes.filter((route) => !exists(join(process.cwd(), "src/app/api/v1"), route.split("/")));
    // They arrive with the other phase 1 pull requests (448 and 450).
    const arriving = [
      "owner/athletes",
      "owner/athletes/*/record",
      "owner/billing/pending-fees",
      "owner/groups/*/class-enrollments",
      "owner/groups/*/classes",
      "owner/search",
    ];
    expect(missing.filter((route) => !arriving.includes(route))).toEqual([]);
  });

  it("checks each token with a client that leaves no timer behind", async () => {
    const { createBearerSupabaseClient } = await vi.importActual<typeof import("@/lib/supabase/bearer-client")>(
      "@/lib/supabase/bearer-client"
    );
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
    const interval = vi.spyOn(globalThis, "setInterval");
    for (let index = 0; index < 5; index += 1) createBearerSupabaseClient("token");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(interval).not.toHaveBeenCalled();
    interval.mockRestore();
  });
});

describe("same origin with a token", () => {
  it("lets the app write without an Origin, and still refuses another website", () => {
    const app = `Bearer ${jwt()}`;
    expect(hasSameOrigin(request(app))).toBe(true);
    expect(hasSameOrigin(request(app, undefined, { origin: "https://zaltyko.test" }))).toBe(true);
    expect(hasSameOrigin(request(app, undefined, { origin: "https://evil.test" }))).toBe(false);
    expect(hasSameOrigin(request(app, undefined, { origin: "null" }))).toBe(false);
    expect(hasSameOrigin(request(null))).toBe(false);
    expect(hasSameOrigin(request(null, undefined, { origin: "https://zaltyko.test" }))).toBe(true);
  });

  it("no /api/v1 route reads the cookie by itself, except creating an academy", () => {
    const files = (directory: string): string[] =>
      readdirSync(directory).flatMap((entry) => {
        const path = join(directory, entry);
        return statSync(path).isDirectory() ? files(path) : /\.tsx?$/u.test(entry) ? [path] : [];
      });
    const root = join(process.cwd(), "src/app/api/v1");
    const own = files(root)
      .filter((file) => /next\/headers|supabase\/server|auth\.getUser/u.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(root.length + 1));
    // The app cannot use it. Any other would mix two identities.
    expect(own).toEqual(["organizations/bootstrap/route.ts"]);
  });
});
