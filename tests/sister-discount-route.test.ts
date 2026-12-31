import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit: mocks.limit }));
vi.mock("@/modules/sister-discount/application/save-sister-discount", async (original) => ({
  ...(await original<typeof import("@/modules/sister-discount/application/save-sister-discount")>()),
  saveSisterDiscount: mocks.save,
}));

import { PUT } from "@/app/api/v1/owner/sister-discount/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { TO_BEGIN } from "@/modules/sister-discount/domain/sister-discount";

const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const good = { organizationId: id(1), seen: null, rule: TO_BEGIN };
const put = (body: unknown = good, headers = {}) =>
  PUT(new Request("https://zaltyko.test/api/v1/owner/sister-discount", { method: "PUT", headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": "club-sisters:1", ...headers }, body: JSON.stringify(body) }));

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue({ organization: { id: id(1) }, member: { id: "m", role: "owner", locationScopeMode: "all" }, locations: [{ id: id(8) }], selectedLocationId: null });
  mocks.limit.mockResolvedValue({ success: true });
});

describe("the route of the discount for sisters", () => {
  it("asks for a session, this same site and a club of hers", async () => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await put()).status).toBe(401);
    expect((await put(good, { origin: "https://otra.test" })).status).toBe(403);
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    expect((await put()).status).toBe(403);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("hands over what was asked with who asks, and refuses what it cannot read", async () => {
    expect((await put()).status).toBe(200);
    expect(mocks.save).toHaveBeenCalledWith({ ...good, actor: { userId: "u", memberId: "m" } });
    expect((await put({ ...good, rule: null })).status).toBe(200);
    mocks.save.mockClear();
    for (const wrong of [{}, { ...good, rule: { ...TO_BEGIN, second: 100 } }, { ...good, actor: { userId: "x", memberId: "x" } }]) expect((await put(wrong)).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
