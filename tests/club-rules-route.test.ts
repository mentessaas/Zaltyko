import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), save: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.limit, getLimitForRoute: () => ({ limit: 1, window: 1 }), getVerifiedTenantRateLimitIdentifier: () => "x",
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/club-rules/application/club-rules", async (original) => ({ ...(await original<object>()), saveClubRules: mocks.save }));

import { PUT } from "@/app/api/v1/owner/club-rules/route";

const ORG = "a0000000-0000-4000-8000-000000000001";
const good = { organizationId: ORG, seen: null, rules: { course: { start: 3, end: 12, ask: 11 }, off: ["amiga"], sports: {} } };
const call = (body: unknown, origin = "https://zaltyko.test") =>
  PUT(new Request("https://zaltyko.test/api/v1/owner/club-rules", { method: "PUT", headers: { origin, host: "zaltyko.test", "content-type": "application/json" }, body: JSON.stringify(body) }));
const member = (role: string, locationScopeMode = "all") => ({ organization: { id: ORG, name: "Club" }, member: { id: "m", role, locationScopeMode }, locations: [], selectedLocationId: null });

beforeEach(() => {
  vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "true");
  vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
  mocks.user.mockReset().mockResolvedValue({ id: "u" });
  mocks.scope.mockReset().mockResolvedValue(member("owner"));
  mocks.limit.mockReset().mockResolvedValue({ success: true });
  mocks.save.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("keeps the rules of the club of whoever asks", async () => {
  const response = await call(good);
  expect([response.status, response.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
  expect(mocks.save).toHaveBeenCalledWith("u", good);
});
it("needs a session, the same origin and rules that make sense, before asking who she is", async () => {
  mocks.user.mockResolvedValueOnce(null);
  expect((await call(good)).status).toBe(401);
  expect((await call(good, "https://otra.example")).status).toBe(403);
  for (const body of [null, {}, { ...good, rules: { ...good.rules, course: { start: 3, end: 3, ask: 1 } } }, { ...good, more: 1 }]) expect((await call(body)).status).toBe(400);
  expect(mocks.scope).not.toHaveBeenCalled();
});
it("is only for who runs the whole club, with the switch on", async () => {
  for (const one of [member("manager"), member("admin", "selected")]) {
    mocks.scope.mockResolvedValueOnce(one);
    expect((await call(good)).status).toBe(403);
  }
  vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "false");
  expect((await call(good)).status).toBe(403);
  vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "true");
  mocks.limit.mockResolvedValueOnce({ success: false });
  expect((await call(good)).status).toBe(429);
  expect(mocks.save).not.toHaveBeenCalled();
});
