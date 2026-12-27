import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), save: vi.fn(), undo: vi.fn(), week: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: await mocks.user() } }) } }) }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.limit, getLimitForRoute: () => ({ limit: 1, window: 1 }), getVerifiedTenantRateLimitIdentifier: () => "x",
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/business-week/application/marks", async (original) => ({ ...(await original<object>()), saveMark: mocks.save, undoMark: mocks.undo }));
vi.mock("@/modules/business-week/application/business-week", () => ({ getBusinessWeek: mocks.week }));
vi.mock("@/components/club/ClubShell", () => ({ ClubShell: ({ children }: { children: unknown }) => children }));
vi.mock("@/components/club/week/BusinessWeek", () => ({ BusinessWeek: () => null }));

import { DELETE, POST } from "@/app/api/v1/owner/business-week/marks/route";
import BusinessWeekPage from "@/app/owner/semana/page";
import { businessWeekMessage } from "@/modules/business-week/domain/email";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ORG = "a0000000-0000-4000-8000-000000000001";
const MARK = "a0000000-0000-4000-8000-000000000002";
const good = { organizationId: ORG, mark: MARK, advice: "cobrar", state: "done", about: [ORG] };
const call = (body: unknown, method: "POST" | "DELETE" = "POST", origin = "https://zaltyko.test") =>
  (method === "POST" ? POST : DELETE)(new Request("https://zaltyko.test/api/v1/owner/business-week/marks", { method, headers: { origin, host: "zaltyko.test", "content-type": "application/json" }, body: JSON.stringify(body) }));
const member = (role: string, locationScopeMode = "all") => ({ organization: { id: ORG, name: "Club" }, member: { id: "m", role, locationScopeMode }, locations: [], selectedLocationId: null });

beforeEach(() => {
  vi.stubEnv("ZALTYKO_BUSINESS_WEEK_ENABLED", "true");
  vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
  mocks.user.mockReset().mockResolvedValue({ id: "u" });
  mocks.scope.mockReset().mockResolvedValue(member("owner"));
  mocks.limit.mockReset().mockResolvedValue({ success: true });
  mocks.save.mockReset().mockResolvedValue(undefined);
  mocks.undo.mockReset().mockResolvedValue(undefined);
  mocks.week.mockReset().mockResolvedValue({ day: "lunes 11 de enero" });
});
afterEach(() => vi.unstubAllEnvs());

describe("marking what is done", () => {
  it("is kept for the club of whoever asks, and can be undone", async () => {
    const response = await call(good);
    expect([response.status, response.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
    expect(mocks.scope).toHaveBeenCalledWith({ userId: "u", organizationId: ORG });
    expect(mocks.save).toHaveBeenCalledWith("u", good);
    expect((await call({ organizationId: ORG, mark: MARK }, "DELETE")).status).toBe(200);
    expect(mocks.undo).toHaveBeenCalledWith("u", { organizationId: ORG, mark: MARK });
  });
  it("needs a session, the same origin and something that makes sense, before asking who she is in the club", async () => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await call(good)).status).toBe(401);
    expect((await call(good, "POST", "https://otra.example")).status).toBe(403);
    for (const body of [null, {}, { ...good, advice: "borrar" }, { ...good, state: "x" }, { ...good, about: [] }, { ...good, about: ["todo"] }, { ...good, about: Array(501).fill(ORG) }, { ...good, more: 1 }]) expect((await call(body)).status, JSON.stringify(body)?.slice(0, 80)).toBe(400);
    expect(mocks.scope).not.toHaveBeenCalled();
  });
  it("is only for who runs the whole club, with the switch on", async () => {
    for (const one of [member("manager"), member("admin", "selected")]) {
      mocks.scope.mockResolvedValueOnce(one);
      expect((await call(good)).status).toBe(403);
    }
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    expect((await call(good)).status).toBe(403);
    vi.stubEnv("ZALTYKO_BUSINESS_WEEK_ENABLED", "false");
    expect((await call(good)).status).toBe(403);
    vi.stubEnv("ZALTYKO_BUSINESS_WEEK_ENABLED", "true");
    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await call(good)).status).toBe(429);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

describe("the page", () => {
  const open = (query: Record<string, string> = { organizationId: ORG }) => BusinessWeekPage({ searchParams: Promise.resolve(query) });
  it("does not exist with the switch off, nor for who may not see money or families", async () => {
    await expect(open()).resolves.toBeTruthy();
    mocks.scope.mockResolvedValueOnce(member("manager"));
    await expect(open()).rejects.toThrow("NOT_FOUND");
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    await expect(open()).rejects.toThrow("NOT_FOUND");
    await expect(open({ organizationId: "x" })).rejects.toThrow("NOT_FOUND");
    vi.stubEnv("ZALTYKO_BUSINESS_WEEK_ENABLED", "");
    await expect(open()).rejects.toThrow("NOT_FOUND");
    expect(mocks.week).toHaveBeenCalledTimes(1);
  });
  it("brings back to the same club whoever comes from the email without a session", async () => {
    mocks.user.mockResolvedValue(null);
    await expect(open()).rejects.toThrow(`REDIRECT:/auth/login?next=%2Fowner%2Fsemana%3ForganizationId%3D${ORG}`);
    await expect(open({})).rejects.toThrow("REDIRECT:/auth/login?next=%2Fowner%2Fsemana");
  });
});

describe("the email of the Monday", () => {
  const send = (tasks: Array<{ id: string; minutes: number }>, club = "Club <Uno>") => businessWeekMessage({ club, tasks, href: "https://z.test/owner/semana?organizationId=1", preferencesUrl: "https://z.test/p?a=1&b=2" });
  it("says one thing, with one button and no name of anybody", () => {
    const message = send([{ id: "ausentes", minutes: 20 }, { id: "cobrar", minutes: 5 }])!;
    expect(message.subject).toBe("Club <Uno>: hay gimnastas que han dejado de venir");
    expect(message.html).toContain("Club &lt;Uno&gt;");
    expect(message.html).toContain("p?a=1&amp;b=2");
    expect(message.html.match(/<a /g)).toHaveLength(2);
    expect(message.text).toContain("Verlo, son 20 minutos: https://z.test/owner/semana?organizationId=1");
    expect(message.text).toContain("Hay una cosa más, sin prisa.");
  });
  it("is not sent when there is nothing to do", () => expect(send([])).toBeNull());
});
