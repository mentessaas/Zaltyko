import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), ownerScope: vi.fn(), rateLimit: vi.fn(), setGroupLeotard: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.currentUser }));
vi.mock("@/lib/rate-limit", () => ({
  getLimitForRoute: () => ({ limit: 30, window: 60 }),
  getVerifiedTenantRateLimitIdentifier: (_request: Request, organizationId: string) => organizationId,
  rateLimit: mocks.rateLimit,
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.ownerScope }));
vi.mock("@/modules/groups/application/group-leotard-service", () => ({ setGroupLeotard: mocks.setGroupLeotard }));

import { PATCH } from "@/app/api/v1/owner/groups/[groupId]/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const organizationId = "10000000-0000-4000-8000-000000000001";
const groupId = "20000000-0000-4000-8000-000000000002";
const memberId = "30000000-0000-4000-8000-000000000003";
const userId = "40000000-0000-4000-8000-000000000004";
const body = { organizationId, leotard: { color: "#D11A57", cut: "wave" } };
const call = (payload: unknown = body, headers: Record<string, string> = {}, id = groupId) =>
  PATCH(
    new Request(`https://example.invalid/api/v1/owner/groups/${id}`, {
      method: "PATCH",
      headers: { origin: "https://example.invalid", "idempotency-key": "leotard-key-01", ...headers },
      body: JSON.stringify(payload),
    }),
    { params: Promise.resolve({ groupId: id }) }
  );

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.currentUser.mockResolvedValue({ id: userId });
  mocks.ownerScope.mockResolvedValue({ organization: { id: organizationId }, member: { id: memberId, role: "owner" } });
  mocks.rateLimit.mockResolvedValue({ success: true });
  mocks.setGroupLeotard.mockResolvedValue({ groupId, leotard: { color: "#d11a57", cut: "wave" } });
});

describe("PATCH /api/v1/owner/groups/{groupId}", () => {
  it("passes the leotard with the actor of the session", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.setGroupLeotard).toHaveBeenCalledWith({
      organizationId,
      groupId,
      leotard: { color: "#d11a57", cut: "wave" },
      idempotencyKey: "leotard-key-01",
      actor: { userId, memberId },
    });
  });

  it("refuses no session, another website, a missing key and anything outside the list", async () => {
    mocks.currentUser.mockResolvedValueOnce(null);
    expect((await call()).status).toBe(401);
    expect((await call(body, { origin: "https://evil.invalid" })).status).toBe(403);
    for (const attempt of [
      call(body, { "idempotency-key": "short" }),
      call(body, {}, "not-an-id"),
      call({ ...body, name: "Otro" }),
      call({ organizationId, leotard: { color: "red", cut: "v" } }),
      call({ organizationId, leotard: { color: "#d11a57", cut: "zigzag" } }),
      call({ organizationId, leotard: { color: "#d11a57" } }),
    ]) {
      expect((await attempt).status).toBe(400);
    }
    expect(mocks.setGroupLeotard).not.toHaveBeenCalled();
  });

  it("answers 429 and the service's own refusals", async () => {
    mocks.rateLimit.mockResolvedValueOnce({ success: false });
    expect((await call()).status).toBe(429);
    mocks.setGroupLeotard.mockRejectedValueOnce(new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no", 503));
    expect((await call()).status).toBe(503);
  });
});
