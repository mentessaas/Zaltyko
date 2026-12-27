import { beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ saveGroupSeason: vi.fn(), removeGroupSeason: vi.fn() }));
const user = vi.hoisted(() => vi.fn());
const scope = vi.hoisted(() => vi.fn());
const limit = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/modules/group-season/application/season-service", async (original) => ({ ...(await original<object>()), ...service }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: scope }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: limit,
  getLimitForRoute: () => ({}),
  getVerifiedTenantRateLimitIdentifier: () => "club",
  rateLimitExceededResponse: () => Response.json({}, { status: 429 }),
}));

import { DELETE, PUT } from "@/app/api/v1/owner/groups/[groupId]/season/route";
import { answersOf, firstAnswers } from "@/modules/group-season/domain/answers";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ORG = "a0000000-0000-4000-8000-000000000001";
const SITE = "a0000000-0000-4000-8000-000000000002";
const GROUP = "a0000000-0000-4000-8000-000000000003";
const first = firstAnswers({ today: "2026-12-27", country: "ES", days: [2, 4], minutes: 60, girls: 9, youngest: 7 });
const answers = answersOf(first) as Record<string, unknown>;
/** The same group, and it competes. */
const competing = answersOf({ ...first, who: "base2", main: "2027-06-21", to: "2027-07-16" }) as Record<string, unknown>;
const good = { organizationId: ORG, locationId: SITE, expectedRevision: null, answers };
const call = (method: "PUT" | "DELETE", body: unknown, { origin = "https://zaltyko.test", group = GROUP } = {}) =>
  (method === "PUT" ? PUT : DELETE)(
    new Request(`https://zaltyko.test/api/v1/owner/groups/${group}/season`, { method, headers: { origin }, body: typeof body === "string" ? body : JSON.stringify(body) }),
    { params: Promise.resolve({ groupId: group }) }
  );

beforeEach(() => {
  vi.resetAllMocks();
  user.mockResolvedValue({ id: "u1" });
  scope.mockResolvedValue({ organization: { id: ORG }, member: { id: "m1", role: "coach" } });
  limit.mockResolvedValue({ success: true });
  service.saveGroupSeason.mockResolvedValue({ revision: 1, replayed: false });
});

describe("saving the season of a group", () => {
  it("asks for her place in the club, as for the plan of a class, and saves what she answered", async () => {
    const answer = await call("PUT", good);
    expect(answer.status).toBe(201);
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect(await answer.json()).toMatchObject({ data: { revision: 1 } });
    expect(scope).toHaveBeenCalledWith({ userId: "u1", organizationId: ORG, locationId: SITE, surface: "coach_operations" });
    expect(service.saveGroupSeason).toHaveBeenCalledWith({ actor: { userId: "u1", memberId: "m1" }, groupId: GROUP, command: good });
    expect((await call("PUT", { ...good, expectedRevision: 1 })).status).toBe(200);
    expect((await call("PUT", { ...good, answers: competing })).status).toBe(201);
    expect(service.saveGroupSeason).toHaveBeenLastCalledWith(expect.objectContaining({ command: { ...good, answers: competing } }));
  });

  it.each([
    ["{"], [null], [{ ...good, answers: null }], [{ ...good, extra: 1 }], [{ ...good, expectedRevision: 0 }], [{ ...good, organizationId: "x" }],
    [{ ...good, answers: { ...answers, gimnasta: "Alba" } }], [{ ...good, answers: { ...answers, days: [8] } }],
    [{ ...good, answers: { ...competing, gimnasta: "Alba" } }], [{ ...good, answers: { ...competing, controls: [{ on: "2027-01-20", marks: { "fx-arco": 5 } }] } }],
    [{ ...good, answers: { ...competing, main: null } }], [{ ...good, answers: { ...competing, from: "" } }], [{ ...good, answers: { ...answers, from: "ayer" } }], [{ ...good, answers: { ...answers, from: "2026-13-45" } }], [{ ...good, answers: { ...answers, who: "base2" } }],
  ])("refuses %j", async (body) => {
    expect((await call("PUT", body)).status).toBe(400);
    expect(service.saveGroupSeason).not.toHaveBeenCalled();
  });

  it("says what is wrong in her words", async () => {
    const answer = await call("PUT", { ...good, answers: { ...answers, to: answers.from } });
    expect((await answer.json()).detail).toBe("La temporada tiene que acabar después de empezar.");
    expect((await (await call("PUT", { ...good, answers: { ...answers, days: [] } })).json()).detail).toBe("Di qué días entrenan.");
    expect((await (await call("PUT", { ...good, answers: { ...competing, meets: [{ date: "2027-06-22", name: "Otra" }] } })).json()).detail).toBe("Las demás competiciones van antes de la principal.");
  });

  it("asks who it is, from where and how often, before anything", async () => {
    expect((await call("PUT", good, { origin: "https://otra.test" })).status).toBe(403);
    expect((await call("PUT", good, { group: "x" })).status).toBe(400);
    limit.mockResolvedValue({ success: false });
    expect((await call("PUT", good)).status).toBe(429);
    user.mockResolvedValue(null);
    expect((await call("PUT", good)).status).toBe(401);
    expect((await call("DELETE", { organizationId: ORG, locationId: SITE, expectedRevision: 1 })).status).toBe(401);
    expect(service.saveGroupSeason).not.toHaveBeenCalled();
    expect(service.removeGroupSeason).not.toHaveBeenCalled();
  });

  it("answers what the service says: not there, somebody else changed it, not her site", async () => {
    for (const [code, status] of [["FEATURE_NOT_AVAILABLE", 503], ["VERSION_CONFLICT", 409], ["LOCATION_SCOPE_DENIED", 403]] as const) {
      service.saveGroupSeason.mockRejectedValue(new OperationalError(code, "x", status));
      expect((await call("PUT", good)).status).toBe(status);
    }
    scope.mockRejectedValue(new OperationalError("FORBIDDEN", "x", 403));
    expect((await call("PUT", good)).status).toBe(403);
  });

  it("removes it with the version that she sees", async () => {
    const command = { organizationId: ORG, locationId: SITE, expectedRevision: 3 };
    expect((await call("DELETE", command)).status).toBe(200);
    expect(service.removeGroupSeason).toHaveBeenCalledWith({ actor: { userId: "u1", memberId: "m1" }, groupId: GROUP, command });
    expect((await call("DELETE", { ...command, expectedRevision: null })).status).toBe(400);
  });
});
