import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rate: vi.fn(), erase: vi.fn(), log: vi.fn(), start: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/session-start", () => ({ readSessionStart: mocks.start }));
vi.mock("@/lib/logger", () => ({ logger: { error: mocks.log, warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rate,
  rateLimitExceededResponse: () => new Response(JSON.stringify({ ok: false }), { status: 429 }),
}));
vi.mock("@/modules/data-rights/application/own-account", () => ({ eraseOwnAccount: mocks.erase }));
vi.mock("@/modules/saas-billing/application/owner-access", () => ({
  hasSameOrigin: (request: Request) => request.headers.get("origin") === new URL(request.url).origin,
}));

import { DELETE } from "@/app/api/v1/account/route";
import { usesBearerIdentity } from "@/lib/authz/bearer-identity";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const url = "https://example.invalid/api/v1/account";
const send = (body: unknown = { email: "ana@example.invalid" }, origin = "https://example.invalid") =>
  DELETE(new Request(url, { method: "DELETE", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }));

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "synthetic-user" });
  mocks.rate.mockResolvedValue({ success: true });
  mocks.start.mockResolvedValue(new Date("2026-12-29T20:00:00.000Z"));
  mocks.erase.mockResolvedValue({ erased: true });
});

describe("erasing one's own account over HTTP", () => {
  it("erases the account of the session and no other", async () => {
    const response = await send();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.erase).toHaveBeenCalledWith({ userId: "synthetic-user", email: "ana@example.invalid", signedInAt: new Date("2026-12-29T20:00:00.000Z") });
    expect(mocks.start.mock.calls[0]![1]).toBe("synthetic-user");
  });

  it("needs a session, this website, a sane rate and only the address", async () => {
    expect((await send(undefined, "https://foreign.invalid")).status).toBe(403);
    for (const body of [null, {}, { email: "" }, { email: "ana@example.invalid", userId: "another" }]) expect((await send(body)).status).toBe(400);
    mocks.rate.mockResolvedValue({ success: false });
    expect((await send()).status).toBe(429);
    mocks.user.mockResolvedValue(null);
    expect((await send()).status).toBe(401);
    expect(mocks.erase).not.toHaveBeenCalled();
  });

  it("does not take the token of the phone: the app opens the page", () => {
    vi.stubEnv("ZALTYKO_BEARER_API_ENABLED", "true");
    expect(usesBearerIdentity(new Request(url, { headers: { authorization: "Bearer a.b.c" } }))).toBe(false);
    vi.unstubAllEnvs();
  });

  it("says why not, and keeps to itself what it did not expect", async () => {
    mocks.erase.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "Entra otra vez.", 403));
    const refused = await send();
    expect([refused.status, (await refused.json()).message]).toEqual([403, "Entra otra vez."]);
    mocks.erase.mockRejectedValueOnce(new Error("relation secret_table of ana@example.invalid"));
    const failed = await send();
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("secret_table");
    expect(JSON.stringify(mocks.log.mock.calls)).not.toContain("ana@example.invalid");
  });
});
