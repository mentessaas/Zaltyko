import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OperationalError } from "@/modules/shared/domain/operational-error";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  newUi: true,
  account: true,
  scope: vi.fn(),
  plan: vi.fn(),
  day: vi.fn(),
  mine: vi.fn(),
  one: vi.fn(),
  execute: vi.fn(),
  season: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); },
}));
vi.mock("@/db", () => ({ db: { execute: mocks.execute } }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("@/lib/club-ui/flag", () => ({ isNewUiEnabled: () => mocks.newUi }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }) }));
vi.mock("@/components/club/ClubShell", () => ({ ClubShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/club/plan/ClassPlan", () => ({ ClassPlan: () => null }));
vi.mock("@/app/entrenadora/_lib/library", () => ({ libraryFor: async () => ({ library: ["artistic_female"], animations: true }) }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/owner-dashboard/application/club-day", () => ({ getClubDay: mocks.day }));
vi.mock("@/modules/session-plans/application/session-plan-service", () => ({ getSessionPlan: mocks.plan }));
vi.mock("@/modules/group-season/application/season-service", () => ({ getSeasonOfClass: mocks.season }));
vi.mock("@/modules/coach-account/application/coach-account", () => ({
  isCoachAccountAvailable: async () => mocks.account,
  listCoachPlans: mocks.mine,
  getCoachPlan: mocks.one,
}));

import ClassPlanPage from "@/app/owner/attendance/plan/page";
import type { ClassPlanProps } from "@/components/club/plan/ClassPlan";
import { clubPlanDisciplines } from "@/modules/session-plans/application/club-disciplines";

const ORG = "a0000000-0000-4000-8000-000000000001";
const SITE = "a0000000-0000-4000-8000-000000000002";
const CLASS = "a0000000-0000-4000-8000-000000000003";
const MINE = "a0000000-0000-4000-8000-000000000004";
const asked = { organizationId: ORG, locationId: SITE, sessionId: CLASS };
const open = async (query: Record<string, string> = asked): Promise<ClassPlanProps> => {
  const shell = (await ClassPlanPage({ searchParams: Promise.resolve(query) })) as ReactElement<{ children: ReactNode }>;
  const inside = shell.props.children;
  if (!isValidElement(inside)) throw new Error("no plan");
  return inside.props as ClassPlanProps;
};
const view = (change: object = {}) => ({
  session: { id: CLASS, classTemplateId: "c", cancelled: false }, plan: null, template: { exists: false, revision: null }, libraryAvailable: true, ...change,
});
const link = (status: string) => ({ id: "e", name: "Rondada", status, replacementId: null });

beforeEach(() => {
  Object.assign(mocks, { user: { id: "u1" }, newUi: true, account: true });
  mocks.scope.mockReset().mockResolvedValue({ organization: { id: ORG, name: "Club" }, member: { id: "m1", role: "coach" }, locations: [], selectedLocationId: SITE });
  mocks.plan.mockReset().mockResolvedValue(view());
  mocks.day.mockReset().mockResolvedValue([{
    id: CLASS, name: "Base 3", look: {}, startsAt: "2026-12-25T16:00:00Z", endsAt: "2026-12-25T17:00:00Z", timezone: "Europe/Madrid", place: "Pista 1", coachNames: ["Ana"], gymnasts: [{}, {}, {}],
  }]);
  mocks.mine.mockReset().mockResolvedValue([{ id: MINE }]);
  mocks.season.mockReset().mockResolvedValue(null);
  mocks.one.mockReset().mockResolvedValue({
    id: MINE, title: "Martes de aro", focus: null, note: "Solo para mí",
    blocks: ["current", "withdrawn"].map((status) => ({ kind: "technique", content: "x", catalogLink: link(status) })),
  });
  mocks.execute.mockReset().mockResolvedValue({ rows: [{ key: "rhythmic" }] });
});

describe("the page of the plan of a class", () => {
  it("asks for her place in the club first, and for her own plans with the user of the session", async () => {
    const props = await open();
    expect(mocks.scope).toHaveBeenCalledWith({ userId: "u1", organizationId: ORG, locationId: SITE, surface: "coach_operations" });
    expect(mocks.plan).toHaveBeenCalledWith({ actor: { userId: "u1", memberId: "m1" }, sessionId: CLASS, query: { organizationId: ORG, locationId: SITE } });
    expect(mocks.mine).toHaveBeenCalledWith("u1");
    expect(mocks.one).not.toHaveBeenCalled();
    expect(props).toMatchObject({ name: "Base 3", mine: [{ id: MINE }], copied: null, disciplines: ["gr"], library: ["artistic_female"] });
    expect(props.when).toMatch(/18:00, Pista 1, con Ana$/);
    expect(props.back).toMatch(/^\/owner\/attendance\?/);
  });

  it("prepares the class only with the switch on, from its minutes and its gymnasts", async () => {
    expect((await open()).builder).toBeUndefined();
    vi.stubEnv("ZALTYKO_CLASS_BUILDER_ENABLED", "true");
    expect((await open()).builder).toEqual({ minutes: 60, girls: 3 });
    vi.unstubAllEnvs();
  });

  it("opens the builder with what the season of the group has for that day, and only while the plan is not written", async () => {
    vi.stubEnv("ZALTYKO_CLASS_BUILDER_ENABLED", "true");
    const answers = {
      who: "iniciacion", from: "2026-09-14", to: "2027-06-25", main: null, off: [], days: [1, 3, 5], minutes: 60, girls: 10, youngest: 7,
      known: ["sal-saltos", "sal-cajon", "rod-balancin", "rod-cuna", "pin-conejo", "par-colgada", "bar-jirafa"], wish: [], out: {}, more: {}, since: null,
    };
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-16", answers });
    const { builder, season } = await open();
    expect(mocks.season).toHaveBeenCalledWith({ organizationId: ORG, locationId: SITE, sessionId: CLASS });
    expect(season).toMatchObject({ groupName: "Base 3", ready: true, day: { kind: "play", title: "Semana fuerte" } });
    expect(season!.href).toBe(`/owner/attendance/temporada?organizationId=${ORG}&locationId=${SITE}&groupId=g1&sessionId=${CLASS}`);
    expect(builder!.season!.goals.length).toBeGreaterThan(0);
    // A day that is not theirs, a plan already written, and a group without a season: only the way to it.
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-15", answers });
    expect(await open()).toMatchObject({ season: { ready: true, day: null }, builder: { minutes: 60, girls: 3 } });
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-16", answers: null });
    expect((await open()).season).toMatchObject({ ready: false, day: null });
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-16", answers });
    mocks.plan.mockResolvedValue(view({ plan: { id: "p" } }));
    expect((await open()).season).toMatchObject({ ready: true, day: null });
    vi.unstubAllEnvs();
  });

  it("brings the session of the macrocycle to who competes, and leaves the builder as it always was", async () => {
    vi.stubEnv("ZALTYKO_CLASS_BUILDER_ENABLED", "true");
    const answers = {
      who: "base3", programme: "rfeg-2027", from: "2026-09-14", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [], off: [], days: [1, 3, 5], minutes: 120, girls: 6, youngest: 9,
      picks: {}, exercises: [], own: null, asks: [], controls: [], past: [],
    };
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-16", answers });
    const { builder, season } = await open();
    expect(season).toMatchObject({ ready: true, day: { kind: "macro", level: "Base 3", title: expect.stringMatching(/^Microciclo 14, /), other: 120 } });
    expect(builder).toEqual({ minutes: 60, girls: 3 });
    vi.unstubAllEnvs();
  });

  it("opens the plan all the same when the season cannot be read", async () => {
    mocks.season.mockRejectedValue(new Error("down"));
    expect(await open()).toMatchObject({ name: "Base 3", season: null });
    mocks.season.mockResolvedValue({ groupId: "g1", groupName: "Base 3", date: "2026-12-16", answers: { who: "broken" } });
    expect((await open()).season).toMatchObject({ groupName: "Base 3", day: null });
  });

  it("copies one of hers without her notes, and only the links that still stand", async () => {
    const { copied } = await open({ ...asked, mio: MINE });
    expect(mocks.one).toHaveBeenCalledWith("u1", MINE);
    // Her title is only to tell her which one it is: it does not become the goal of the class.
    expect(copied).toMatchObject({ title: "Martes de aro", focus: null, note: null, keptNote: true });
    expect(copied!.blocks.map(({ catalogLink }) => catalogLink?.status ?? null)).toEqual(["current", null]);
    expect(JSON.stringify(copied)).not.toContain("Solo para mí");

    mocks.plan.mockResolvedValue(view({ libraryAvailable: false }));
    const without = await open({ ...asked, mio: MINE });
    expect(without.copied!.blocks.every(({ catalogLink }) => catalogLink === null)).toBe(true);
    expect(without.library).toEqual([]);
  });

  it("does not look at her account when it is off, when the class has a plan or when it is cancelled", async () => {
    mocks.account = false;
    expect(await open({ ...asked, mio: MINE })).toMatchObject({ mine: [], copied: null });
    mocks.account = true;
    mocks.plan.mockResolvedValue(view({ plan: { id: "p" } }));
    await open({ ...asked, mio: MINE });
    mocks.plan.mockResolvedValue(view({ session: { id: CLASS, cancelled: true } }));
    await open({ ...asked, mio: MINE });
    expect(mocks.mine).not.toHaveBeenCalled();
    expect(mocks.one).not.toHaveBeenCalled();
  });

  it("opens all the same if her account does not answer, or that plan is not hers", async () => {
    mocks.mine.mockRejectedValue(new Error("down"));
    mocks.one.mockRejectedValue(new OperationalError("NOT_FOUND", "x", 404));
    expect(await open({ ...asked, mio: MINE })).toMatchObject({ mine: [], copied: null, name: "Base 3" });
  });

  it("gives the same nothing for another club, another site, no class and no plans here", async () => {
    for (const [code, status] of [["FORBIDDEN", 403], ["LOCATION_SCOPE_DENIED", 403], ["NOT_FOUND", 404], ["FEATURE_NOT_AVAILABLE", 503]] as const) {
      mocks.plan.mockRejectedValueOnce(new OperationalError(code, "x", status));
      await expect(open()).rejects.toThrow("NOT_FOUND");
    }
    mocks.day.mockResolvedValue([]);
    await expect(open()).rejects.toThrow("NOT_FOUND");
    await expect(open({ ...asked, sessionId: "x" })).rejects.toThrow("NOT_FOUND");
    expect(mocks.scope).toHaveBeenCalledTimes(5);
  });

  it("asks who she is, and before the redesign goes to the list of the class", async () => {
    mocks.user = null;
    await expect(open()).rejects.toThrow(/^REDIRECT:\/auth\/login\?next=%2Fowner%2Fattendance%2Fplan/);
    mocks.newUi = false;
    await expect(open()).rejects.toThrow(/^REDIRECT:\/owner\/attendance\?organizationId=/);
    expect(mocks.scope).not.toHaveBeenCalled();
  });
});

describe("what a club can plan", () => {
  it("is what it trains, both branches if it only says artistic, and all of it if it says nothing", async () => {
    for (const [keys, wanted] of [[["rhythmic"], ["gr"]], [["rhythmic", "artistic"], ["gaf", "gam", "gr"]], [["artistic_male"], ["gam"]], [[], ["gaf", "gam", "gr"]], [["trampoline"], ["gaf", "gam", "gr"]]] as const) {
      mocks.execute.mockResolvedValueOnce({ rows: keys.map((key) => ({ key })) });
      expect(await clubPlanDisciplines(ORG)).toEqual(wanted);
    }
  });
});
