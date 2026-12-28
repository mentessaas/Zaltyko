import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), question: vi.fn(), charge: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit: mocks.limit }));
vi.mock("@/modules/extra-charges/application/joining", async (original) => ({
  ...(await original<typeof import("@/modules/extra-charges/application/joining")>()),
  getJoinQuestion: mocks.question,
  chargeJoining: mocks.charge,
}));

import { GET, POST } from "@/app/api/v1/owner/extra-charges/joining/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const ORG = id(1);
const URL = "https://zaltyko.test/api/v1/owner/extra-charges/joining";
const wanted = { organizationId: ORG, locationId: null, athleteId: id(2), name: "Matrícula 2026-27", cents: 3000, dueDate: "2027-01-12", payer: { name: "Marta Lara", phone: null } };
const read = (query: Record<string, string> = { organizationId: ORG, athleteId: id(2) }) => GET(new Request(`${URL}?${new URLSearchParams(query)}`));
const charge = (body: unknown = wanted, headers: Record<string, string> = {}) =>
  POST(new Request(URL, { method: "POST", headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": "club-join:1", ...headers }, body: JSON.stringify(body) }));
const scope = { organization: { id: ORG }, member: { id: "m", role: "owner", locationScopeMode: "all" }, locations: [{ id: id(8) }], selectedLocationId: null, canViewOrganizationAggregate: true };

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue(scope);
  mocks.limit.mockResolvedValue({ success: true });
  mocks.question.mockResolvedValue(null);
  mocks.charge.mockResolvedValue({ chargeId: id(3), cents: 3000, currency: "EUR", payer: "Marta Lara", sees: false });
});

describe("the route of the enrolment of a girl who joins", () => {
  it("asks for a session, a club of hers and, to write, this same site", async () => {
    for (const call of [read, charge]) {
      mocks.user.mockResolvedValueOnce(null);
      expect((await call()).status).toBe(401);
      mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
      expect((await call()).status).toBe(403);
      mocks.limit.mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: 0 });
      expect((await call()).status).toBe(429);
    }
    expect((await charge(wanted, { origin: "https://otra.test" })).status).toBe(403);
    expect(mocks.question).not.toHaveBeenCalled();
    expect(mocks.charge).not.toHaveBeenCalled();
  });

  it("answers what there is to ask, or that there is nothing", async () => {
    const said = await read({ organizationId: ORG, athleteId: id(2), locationId: id(8) });
    expect([said.status, said.headers.get("cache-control"), await said.json()]).toEqual([200, "private, no-store", { ok: true, data: { question: null } }]);
    expect(mocks.scope).toHaveBeenLastCalledWith({ userId: "u", organizationId: ORG, locationId: id(8) });
    expect(mocks.question).toHaveBeenCalledWith(scope, id(2));
    for (const wrong of [{}, { organizationId: ORG }, { organizationId: ORG, athleteId: "x" }, { organizationId: ORG, athleteId: id(2), more: "1" }]) expect((await read(wrong as never)).status).toBe(400);
  });

  it("hands over what was asked with who asks, whose sites never come from the browser", async () => {
    expect((await charge()).status).toBe(200);
    expect(mocks.charge).toHaveBeenCalledWith({ ...wanted, sites: null, idempotencyKey: "club-join:1", actor: { userId: "u", memberId: "m" } });
    for (const payer of [null, { familyId: id(4) }, { guardianId: id(5) }, { name: "Marta Lara", phone: "600", sameFamily: null }]) expect((await charge({ ...wanted, payer })).status).toBe(200);
    for (const wrong of [{}, { ...wanted, cents: 0 }, { ...wanted, sites: null }, { ...wanted, payer: {} }, { ...wanted, payer: { name: " ", phone: null } }, { ...wanted, payer: { familyId: id(4), name: "x", phone: null } }, { ...wanted, payer: undefined }])
      expect((await charge(wrong)).status).toBe(400);
    expect((await charge(wanted, { "idempotency-key": "x" })).status).toBe(400);
    expect(mocks.charge).toHaveBeenCalledTimes(5);
  });

  it("says what the club needs to answer when that person already pays for others", async () => {
    mocks.charge.mockRejectedValueOnce(new OperationalError("FAMILY_MATCH", "Raquel Díaz ya está en el club. Di si es la misma familia.", 409, { adult: "Raquel Díaz", families: [] }));
    const said = await charge();
    const body = await said.json();
    expect([said.status, String(body.type).split("/").pop(), body.errors.adult]).toEqual([409, "family-match", "Raquel Díaz"]);
  });
});
