import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), prepare: vi.fn(), undo: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit: mocks.limit }));
vi.mock("@/modules/extra-charges/application/extra-charges", async (original) => ({
  ...(await original<typeof import("@/modules/extra-charges/application/extra-charges")>()),
  prepareExtraCharges: mocks.prepare,
  undoExtraCharges: mocks.undo,
}));

import { DELETE, POST } from "@/app/api/v1/owner/extra-charges/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const ORG = id(1);
const enrolment = { organizationId: ORG, locationId: null, kind: "enrolment", name: "Matrícula 2026-27", cents: 3000, returningCents: null, federationCents: null, dueDate: "2027-01-12", athleteIds: [id(2)], expectedCents: 3000 };
const mistake = { organizationId: ORG, locationId: null, kind: "enrolment", name: "Matrícula 2026-27" };
const ask = (method: string, body: unknown, headers: Record<string, string>) =>
  new Request("https://zaltyko.test/api/v1/owner/extra-charges", { method, headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": "club-extra:1", ...headers }, body: JSON.stringify(body) });
const prepare = (body: unknown = enrolment, headers = {}) => POST(ask("POST", body, headers));
const undo = (body: unknown = mistake, headers = {}) => DELETE(ask("DELETE", body, headers));

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue({ organization: { id: ORG }, member: { id: "m", role: "owner", locationScopeMode: "all" }, locations: [{ id: id(8) }, { id: id(9) }], selectedLocationId: null, canViewOrganizationAggregate: true });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.prepare.mockResolvedValue({ gymnasts: 1, families: 1, totalCents: 3000 });
  mocks.undo.mockResolvedValue({ undone: 1, kept: 0 });
});

describe("the route of what is charged besides the month", () => {
  it.each([["prepare", prepare, mocks.prepare], ["undo", undo, mocks.undo]] as const)("asks for a session, this same site and a club of hers: %s", async (_what, call, work) => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await call()).status).toBe(401);
    expect((await call(undefined, { origin: "https://otra.test" })).status).toBe(403);
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    expect((await call()).status).toBe(403);
    mocks.limit.mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: 0 });
    expect((await call()).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
  });

  it("hands over exactly what was asked, with who asks and never cached", async () => {
    const said = await prepare();
    expect([said.status, said.headers.get("cache-control"), await said.json()]).toEqual([200, "private, no-store", { ok: true, data: { gymnasts: 1, families: 1, totalCents: 3000 } }]);
    expect(mocks.prepare).toHaveBeenCalledWith({ ...enrolment, sites: null, idempotencyKey: "club-extra:1", actor: { userId: "u", memberId: "m" } });
    expect((await undo()).status).toBe(200);
    expect(mocks.undo).toHaveBeenCalledWith({ ...mistake, sites: null, actor: { userId: "u", memberId: "m" } });
  });

  it("takes the sites from who asks, never from what the browser says", async () => {
    const scope = { organization: { id: ORG }, member: { id: "m", role: "admin", locationScopeMode: "selected" }, locations: [{ id: id(8) }, { id: id(9) }], selectedLocationId: null, canViewOrganizationAggregate: false };
    mocks.scope.mockResolvedValue(scope);
    for (const [call, work] of [[prepare, mocks.prepare], [undo, mocks.undo]] as const) {
      expect((await call()).status).toBe(200);
      expect(work.mock.lastCall![0]).toMatchObject({ sites: [id(8), id(9)] });
    }
    expect((await prepare({ ...enrolment, sites: null })).status).toBe(400);
    mocks.scope.mockResolvedValue({ ...scope, selectedLocationId: id(9) });
    expect((await undo({ ...mistake, locationId: id(9) })).status).toBe(200);
    expect(mocks.scope).toHaveBeenLastCalledWith({ userId: "u", organizationId: ORG, locationId: id(9) });
    expect(mocks.undo.mock.lastCall![0]).toMatchObject({ sites: [id(9)] });
  });

  it("refuses what it cannot read, and says the reason of the club when it says no", async () => {
    for (const wrong of [{}, { ...enrolment, cents: 0 }, { ...enrolment, name: " " }, { ...enrolment, actor: { userId: "x", memberId: "x" } }, { ...enrolment, federationCents: 100 }]) expect((await prepare(wrong)).status).toBe(400);
    expect((await prepare(enrolment, { "idempotency-key": "x" })).status).toBe(400);
    for (const wrong of [{}, { ...mistake, kind: "x" }, { ...mistake, all: true }]) expect((await undo(wrong)).status).toBe(400);
    expect(mocks.prepare).not.toHaveBeenCalled();
    mocks.prepare.mockRejectedValueOnce(new OperationalError("QUOTE_STALE", "Algo ha cambiado mientras lo preparabas. Míralo otra vez.", 409));
    const said = await prepare();
    expect([said.status, (await said.json()).detail]).toEqual([409, "Algo ha cambiado mientras lo preparabas. Míralo otra vez."]);
  });
});
