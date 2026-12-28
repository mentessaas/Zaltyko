import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), rate: vi.fn(), read: vi.fn(), ask: vi.fn(), cancel: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/rate-limit", () => ({
  getLimitForRoute: () => ({ limit: 30, window: 60 }),
  getVerifiedTenantRateLimitIdentifier: (_: Request, org: string) => `verified:${org}`,
  rateLimit: mocks.rate,
  rateLimitExceededResponse: () => new Response(JSON.stringify({ ok: false }), { status: 429 }),
}));
vi.mock("@/modules/data-rights/application/club-closure", () => ({ getClubClosure: mocks.read, requestClubClosure: mocks.ask, cancelClubClosure: mocks.cancel }));
vi.mock("@/modules/saas-billing/application/owner-access", () => ({
  resolveSaasOwnerScope: mocks.scope,
  hasSameOrigin: (request: Request) => request.headers.get("origin") === new URL(request.url).origin,
}));

import { DELETE, GET, POST } from "@/app/api/v1/owner/club-closure/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const organizationId = "10000000-0000-4000-8000-000000000001";
const url = "https://example.invalid/api/v1/owner/club-closure";
const club = { clubName: "Club", closure: null, renews: false };
const send = (handler: typeof POST, method: string, body: unknown, origin = "https://example.invalid") =>
  handler(new Request(url, { method, headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }));
const ask = (body: unknown = { organizationId, clubName: "Club" }, origin?: string) => send(POST, "POST", body, origin);
const keep = (body: unknown = { organizationId }, origin?: string) => send(DELETE, "DELETE", body, origin);

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "synthetic-user" });
  mocks.scope.mockResolvedValue({ organizationId });
  mocks.rate.mockResolvedValue({ success: true });
  for (const mock of [mocks.read, mocks.ask, mocks.cancel]) mock.mockResolvedValue(club);
});

describe("closing a club over HTTP", () => {
  it("reads, asks and takes it back, with who is signed in", async () => {
    const read = await GET(new Request(`${url}?organizationId=${organizationId}`));
    expect(await read.json()).toMatchObject({ ok: true, data: { club } });
    expect(read.headers.get("cache-control")).toBe("private, no-store");
    expect((await ask()).status).toBe(200);
    expect(mocks.ask).toHaveBeenCalledWith({ organizationId, clubName: "Club", userId: "synthetic-user" });
    expect((await keep()).status).toBe(200);
    expect(mocks.cancel).toHaveBeenCalledWith({ organizationId, userId: "synthetic-user" });
  });

  it("needs somebody signed in, from this website", async () => {
    expect((await ask(undefined, "https://foreign.invalid")).status).toBe(403);
    expect((await keep(undefined, "https://foreign.invalid")).status).toBe(403);
    mocks.user.mockResolvedValue(null);
    expect((await ask()).status).toBe(401);
    expect((await keep()).status).toBe(401);
    expect(mocks.ask).not.toHaveBeenCalled();
    expect(mocks.cancel).not.toHaveBeenCalled();
  });

  it.each([
    ["without the name", { organizationId }],
    ["with an empty one", { organizationId, clubName: "  " }],
    ["with a date of its own", { organizationId, clubName: "Club", at: "2020-01-01" }],
    ["without a club", { clubName: "Club" }],
    ["with nothing", null],
  ])("refuses to ask %s", async (_name, body) => {
    expect((await ask(body)).status).toBe(400);
    expect(mocks.ask).not.toHaveBeenCalled();
  });

  it("keeps out who does not run the club, and stops at the limit", async () => {
    mocks.scope.mockRejectedValue(new OperationalError("FORBIDDEN", "Denied", 403));
    expect((await ask()).status).toBe(403);
    mocks.scope.mockResolvedValue({ organizationId });
    mocks.rate.mockResolvedValue({ success: false });
    expect((await ask()).status).toBe(429);
    expect(mocks.ask).not.toHaveBeenCalled();
  });

  it("repeats a reason that is meant to be read, and nothing else", async () => {
    mocks.ask.mockRejectedValueOnce(new OperationalError("INVALID_RELATION", "Ese no es el nombre de tu club.", 422));
    expect(await (await ask()).json()).toMatchObject({ message: "Ese no es el nombre de tu club." });
    mocks.ask.mockRejectedValueOnce(new Error("password=secret"));
    const broken = await ask();
    expect(broken.status).toBe(503);
    expect(await broken.text()).not.toContain("secret");
  });
});
