import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), pay: vi.fn(), add: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit: mocks.limit }));
vi.mock("@/modules/families/application/family-adults", async (original) => ({
  ...(await original<typeof import("@/modules/families/application/family-adults")>()),
  setFamilyPayers: mocks.pay,
  addFamilyAdult: mocks.add,
}));

import { POST as addAdult } from "@/app/api/v1/owner/athletes/[athleteId]/adults/route";
import { POST as setPayers } from "@/app/api/v1/owner/families/payers/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const ORG = id(1);
const payers = { organizationId: ORG, period: "2027-01", payers: [{ familyId: id(2), guardianId: id(3) }] };
const adult = { organizationId: ORG, name: "Raquel Díaz", phone: "612 34 56 78", email: null };
const ask = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://zaltyko.test${path}`, { method: "POST", headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": "club-adult:1", ...headers }, body: JSON.stringify(body) });
const pay = (body: unknown = payers, headers = {}) => setPayers(ask("/api/v1/owner/families/payers", body, headers));
const add = (body: unknown = adult, headers = {}, athleteId = id(4)) => addAdult(ask(`/api/v1/owner/athletes/${athleteId}/adults`, body, headers), { params: Promise.resolve({ athleteId }) });

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue({ organization: { id: ORG }, member: { id: "m" } });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.pay.mockResolvedValue({ set: 1 });
  mocks.add.mockResolvedValue({ familyId: id(2), joined: false });
});

describe("the routes of who pays and of the adults of a family", () => {
  it.each([["who pays", pay, mocks.pay], ["an adult", add, mocks.add]] as const)("asks for a session, this same site and a club of hers: %s", async (_what, call, work) => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await call()).status).toBe(401);
    expect((await call(undefined, { origin: "https://otra.test" })).status).toBe(403);
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    expect((await call()).status).toBe(403);
    mocks.limit.mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: 0 });
    expect((await call()).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
  });

  it("hands over exactly what was asked, with who asks", async () => {
    const said = await pay();
    expect([said.status, said.headers.get("cache-control"), await said.json()]).toEqual([200, "private, no-store", { ok: true, data: { set: 1 } }]);
    expect(mocks.pay).toHaveBeenCalledWith({ ...payers, actor: { userId: "u", memberId: "m" } });
    expect((await add()).status).toBe(200);
    expect(mocks.add).toHaveBeenCalledWith({ ...adult, relationship: "parent", athleteId: id(4), idempotencyKey: "club-adult:1", actor: { userId: "u", memberId: "m" } });
  });

  it("refuses what it cannot read, and says the reason of the club when it says no", async () => {
    for (const wrong of [{}, { ...payers, period: "2027-13" }, { ...payers, payers: [] }, { ...payers, extra: 1 }, { ...payers, payers: [payers.payers[0], payers.payers[0]] }]) expect((await pay(wrong)).status).toBe(400);
    for (const wrong of [{}, { ...adult, name: " " }, { ...adult, name: "a\u0000b" }, { ...adult, relationship: "vecina" }]) expect((await add(wrong)).status).toBe(400);
    expect((await add(adult, {}, "x")).status).toBe(400);
    expect((await add(adult, { "idempotency-key": "x" })).status).toBe(400);
    mocks.add.mockRejectedValueOnce(new OperationalError("INVALID_RELATION", "Ese teléfono no está completo.", 422));
    const said = await add();
    expect([said.status, (await said.json()).detail]).toEqual([422, "Ese teléfono no está completo."]);
  });
});
