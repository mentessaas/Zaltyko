import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), rate: vi.fn(), read: vi.fn(), withdraw: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/rate-limit", () => ({
  getLimitForRoute: () => ({ limit: 30, window: 60 }),
  getVerifiedTenantRateLimitIdentifier: (_: Request, org: string) => `verified:${org}`,
  rateLimit: mocks.rate,
  rateLimitExceededResponse: () => new Response(JSON.stringify({ ok: false }), { status: 429 }),
}));
vi.mock("@/modules/saas-billing/application/contract-withdrawal-service", () => ({
  getOwnerContractWithdrawal: mocks.read,
  withdrawOwnerContract: mocks.withdraw,
}));
vi.mock("@/modules/saas-billing/application/owner-access", () => ({
  resolveSaasOwnerScope: mocks.scope,
  hasSameOrigin: (request: Request) => request.headers.get("origin") === new URL(request.url).origin,
}));

import { GET, POST } from "@/app/api/v1/owner/saas/withdrawal/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const organizationId = "10000000-0000-4000-8000-000000000001";
const url = "https://example.invalid/api/v1/owner/saas/withdrawal";
const read = (query = `organizationId=${organizationId}`) => GET(new Request(`${url}?${query}`));
const confirm = (body: unknown = { organizationId, confirm: true }, origin = "https://example.invalid") =>
  POST(new Request(url, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }));
const received = { status: "received", receivedAt: "2027-01-06T12:00:00.000Z", refundCents: 2432 };

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "synthetic-user" });
  mocks.scope.mockResolvedValue({ organizationId });
  mocks.rate.mockResolvedValue({ success: true });
  mocks.read.mockResolvedValue(null);
  mocks.withdraw.mockResolvedValue(received);
});

describe("the withdrawal over HTTP", () => {
  it("answers to the direction and is never cached", async () => {
    const response = await read();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: { withdrawal: null } });

    const done = await confirm();
    expect(done.headers.get("cache-control")).toBe("private, no-store");
    expect(await done.json()).toMatchObject({ ok: true, data: { withdrawal: received } });
    expect(mocks.withdraw).toHaveBeenCalledWith({ userId: "synthetic-user", organizationId });
  });

  it("needs somebody signed in", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await read()).status).toBe(401);
    expect((await confirm()).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.withdraw).not.toHaveBeenCalled();
  });

  it("does not let another website press the button", async () => {
    expect((await confirm(undefined, "https://foreign.invalid")).status).toBe(403);
    expect(mocks.withdraw).not.toHaveBeenCalled();
  });

  it.each([
    ["without the confirmation", { organizationId }],
    ["with a false one", { organizationId, confirm: false }],
    ["with an amount from the browser", { organizationId, confirm: true, refundCents: 99999 }],
    ["with a date from the browser", { organizationId, confirm: true, at: "2020-01-01" }],
    ["without a club", { confirm: true }],
    ["with nothing", null],
  ])("refuses it %s", async (_name, body) => {
    expect((await confirm(body)).status).toBe(400);
    expect(mocks.withdraw).not.toHaveBeenCalled();
  });

  it.each([
    ["FORBIDDEN", 403],
    ["NOT_FOUND", 404],
  ] as const)("keeps out who does not run the club: %s", async (code, status) => {
    mocks.scope.mockRejectedValue(new OperationalError(code, "Denied", status));
    expect((await read()).status).toBe(status);
    expect((await confirm()).status).toBe(status);
    expect(mocks.withdraw).not.toHaveBeenCalled();
  });

  it("stops at the rate limit and says when the term is over", async () => {
    mocks.rate.mockResolvedValueOnce({ success: false });
    expect((await confirm()).status).toBe(429);
    mocks.withdraw.mockRejectedValue(new OperationalError("INVALID_STATE_TRANSITION", "Ya no hay un contrato del que desistir", 409));
    const late = await confirm();
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ message: "Ya no hay un contrato del que desistir" });
  });

  it("does not repeat what broke inside", async () => {
    mocks.read.mockRejectedValue(new Error("password=secret"));
    const response = await read();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
});
