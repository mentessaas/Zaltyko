import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), prepare: vi.fn(), change: vi.fn(), drop: vi.fn(), tell: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit: mocks.limit }));
vi.mock("@/modules/licences/application/licences", async (original) => ({
  ...(await original<typeof import("@/modules/licences/application/licences")>()),
  prepareLicences: mocks.prepare, changeLicences: mocks.change, dropLicence: mocks.drop, tellFamilies: mocks.tell,
}));

import { DELETE, PATCH, POST } from "@/app/api/v1/owner/licences/route";
import { POST as TELL } from "@/app/api/v1/owner/licences/tell/route";
import { clubSections } from "@/lib/club-ui/sections";
import { areLicencesEnabled } from "@/modules/licences/config";
import { familyMessages, isReady, type Licence, licenceNote, licenceTotals, licenceYear } from "@/modules/licences/domain/licence";

const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const ORG = id(1);
const one = (extra: Partial<Licence> = {}): Licence => ({
  id: "l1", holder: "athlete", athleteId: "a1", staffProfileId: null, name: "Laura Ferrer", givenName: "Laura", groupIds: ["g"], familyId: "f1", payer: "Silvia Molina", kind: "Autonómica",
  familyCents: 6500, federationCents: 6000, state: "missing", lacks: [], toldOn: null, chargedCents: 6500, owedCents: 6500, chargeId: "c1", shared: false, twoHomes: false, ...extra,
});

describe("a federation licence", () => {
  it("in December is the one of the next year", () => {
    expect(["2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"].map(licenceYear)).toEqual([2026, 2027, 2027, 2027]);
  });

  it("can be asked for when it is paid and nothing is missing", () => {
    expect([one(), one({ owedCents: 0 }), one({ owedCents: 0, lacks: ["photo"] }), one({ owedCents: null }), one({ owedCents: 0, state: "requested" })].map(isReady)).toEqual([false, true, false, false, false]);
  });

  it("says in one line what is in the way", () => {
    expect(
      [
        one(), one({ owedCents: 0 }), one({ lacks: ["photo"], owedCents: 0 }), one({ lacks: ["identity"] }), one({ lacks: ["photo", "consent"], owedCents: 0 }),
        one({ owedCents: null }), one({ owedCents: null, payer: null }), one({ owedCents: null, payer: null, lacks: ["photo"] }), one({ state: "requested" }), one({ state: "held" }),
        one({ holder: "coach", owedCents: 0, lacks: ["certificate"] }), one({ owedCents: null, payer: null, twoHomes: true }),
      ].map((it) => licenceNote(it))
    ).toEqual([
      "No ha pagado", "Lista para pedir", "Falta la foto", "Falta el DNI en vigor y no ha pagado", "Falta la foto y que la familia acepte el correo de la federación",
      "Sin cobrar", "Falta decir quién paga", "Falta la foto, y falta decir quién paga", "Pedida a la federación", "Vale hasta el 31 de diciembre", "Falta el certificado de delitos sexuales de este año", "Tiene dos familias: no está cobrada",
    ]);
    expect(licenceNote(one({ state: "held" }), true)).toBe("Valió hasta el 31 de diciembre");
  });

  it("adds up what is collected and what has gone to the federation, with a part paid", () => {
    const all = [one({ owedCents: 0, state: "held" }), one({ owedCents: 2500 }), one({ owedCents: null, chargedCents: null }), one({ holder: "club", familyCents: 0, chargedCents: null, owedCents: 0, federationCents: 15000, state: "requested" })];
    expect(licenceTotals(all)).toEqual({ familyCents: 19500, collectedCents: 10500, federationCents: 33000, requestedCents: 21000 });
    // What was written down in Cobros, not what the register said it would be.
    expect(licenceTotals([one({ chargedCents: 2500, owedCents: 2500 }), one({ familyCents: 0, chargedCents: 3000, owedCents: 1000 })])).toMatchObject({ familyCents: 5500, collectedCents: 2000 });
  });

  it("tells each family of its own gymnasts, and never a coach nor whoever is in two homes with others", () => {
    const all = [
      one({ lacks: ["photo", "consent"] }), one({ id: "l2", athleteId: "a2", givenName: "Lucía", lacks: ["identity"] }), one({ id: "l3", athleteId: "a3", givenName: "Marta", familyId: "f2", lacks: [] }),
      one({ id: "l4", athleteId: "a4", givenName: "Iris", familyId: null, payer: null, lacks: ["photo"] }), one({ id: "l5", holder: "coach", athleteId: null, lacks: ["photo"] }), one({ id: "l6", familyId: "f3", state: "requested" }),
    ];
    const said = familyMessages(2027, all);
    expect(said.map(({ athleteIds, licenceIds, payer }) => [athleteIds, licenceIds, payer])).toEqual([[["a1", "a2"], ["l1", "l2"], "Silvia Molina"], [["a4"], ["l4"], null]]);
    expect(said[0]!.body).toBe("Para pedir la licencia 2027 de Laura falta una foto de carnet y que aceptes el correo que te ha mandado la federación. Para pedir la licencia 2027 de Lucía falta su DNI en vigor. Sin la licencia no puede competir.");
  });

  it("needs its switch and the one of what is charged besides the month", () => {
    const on = { ZALTYKO_LICENCES_ENABLED: "true", ZALTYKO_EXTRA_CHARGES_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" };
    expect(areLicencesEnabled(on)).toBe(true);
    for (const flag of Object.keys(on)) expect(areLicencesEnabled({ ...on, [flag]: undefined })).toBe(false);
  });

  it("is in the menu only where it is on, for who sees the money", () => {
    const links = (licences: boolean, canManageFinancials = true) =>
      clubSections({ capabilities: { canManageFinancials, coachOperationsOnly: false } as never, organizationId: ORG, locationId: id(9), pathname: "/owner/licencias", licences }).flatMap((section) => section.links).filter(({ label }) => label === "Licencias");
    expect(links(true)).toEqual([{ label: "Licencias", href: `/owner/licencias?organizationId=${ORG}`, active: true }]);
    expect([links(false), links(true, false)]).toEqual([[], []]);
  });
});

describe("the routes of the register", () => {
  const ask = (method: string, body: unknown, headers: Record<string, string> = {}, path = "") =>
    new Request(`https://zaltyko.test/api/v1/owner/licences${path}`, { method, headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": "club-licences:1", ...headers }, body: JSON.stringify(body) });
  const year = { organizationId: ORG, year: 2027, chargeName: "Licencia 2027", dueDate: "2027-01-12", kinds: [{ name: "Autonómica", familyCents: 6500, federationCents: 6000 }], athletes: [{ athleteId: id(2), kind: "Autonómica" }], clubCents: 15000, coaches: null };
  const move = { organizationId: ORG, ids: [id(3)], change: { from: "missing", to: "requested" } };
  const CALLS = [
    ["prepare", (body: unknown = year, headers = {}) => POST(ask("POST", body, headers)), mocks.prepare, year],
    ["change", (body: unknown = move, headers = {}) => PATCH(ask("PATCH", body, headers)), mocks.change, move],
    ["drop", (body: unknown = { organizationId: ORG, id: id(3) }, headers = {}) => DELETE(ask("DELETE", body, headers)), mocks.drop, { organizationId: ORG, id: id(3) }],
    ["tell", (body: unknown = { organizationId: ORG, year: 2027 }, headers = {}) => TELL(ask("POST", body, headers, "/tell")), mocks.tell, { organizationId: ORG, year: 2027 }],
  ] as const;
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.user.mockResolvedValue({ id: "u" });
    mocks.scope.mockResolvedValue({ organization: { id: ORG }, member: { id: "m", role: "owner", locationScopeMode: "all" }, locations: [], selectedLocationId: null, canViewOrganizationAggregate: true });
    mocks.limit.mockResolvedValue({ success: true });
    for (const work of [mocks.prepare, mocks.change, mocks.drop, mocks.tell]) work.mockResolvedValue({ ok: 1 });
  });

  it.each(CALLS)("asks for a session, this same site and her limit, and hands over who asks: %s", async (_what, call, work, body) => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await call()).status).toBe(401);
    expect((await call(undefined, { origin: "https://otra.test" })).status).toBe(403);
    mocks.limit.mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: 0 });
    expect((await call()).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
    const said = await call();
    expect([said.status, said.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
    expect(work.mock.lastCall![0]).toMatchObject({ ...body, actor: { userId: "u", memberId: "m" } });
    for (const wrong of [{}, { ...body, organizationId: "x" }, { ...body, more: 1 }, { ...body, actor: { userId: "x", memberId: "x" } }]) expect((await call(wrong)).status).toBe(400);
  });

  it("refuses what makes no sense before touching anything", async () => {
    const post = CALLS[0][1], patch = CALLS[1][1];
    for (const wrong of [
      { ...year, athletes: [{ athleteId: id(2), kind: "Otra" }] }, { ...year, athletes: [], clubCents: null }, { ...year, kinds: [...year.kinds, { ...year.kinds[0], name: "AUTONÓMICA" }] },
      { ...year, kinds: [{ ...year.kinds[0], familyCents: -1 }] }, { ...year, athletes: [year.athletes[0], year.athletes[0]] }, { ...year, coaches: { federationCents: 1, staffProfileIds: [] } }, { ...year, chargeName: " " },
    ]) expect((await post(wrong)).status).toBe(400);
    expect((await post(year, { "idempotency-key": "x" })).status).toBe(400);
    for (const change of [{ from: "missing", to: "held" }, { from: "held", to: "missing" }, { lacks: ["dni"] }, { lacks: ["photo", "photo"] }, { told: false }]) expect((await patch({ ...move, change })).status).toBe(400);
    expect((await patch({ ...move, ids: [id(3), id(3)] })).status).toBe(400);
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(mocks.change).not.toHaveBeenCalled();
  });
});
