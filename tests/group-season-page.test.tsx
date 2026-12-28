import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OperationalError } from "@/modules/shared/domain/operational-error";

const mocks = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null, offered: true, scope: vi.fn(), season: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }) }));
vi.mock("@/components/club/ClubShell", () => ({ ClubShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/club/season/GroupSeason", () => ({ GroupSeason: () => null }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/owner-directory/application/looks", () => ({ getAcademyLooks: async () => new Map([["a0000000-0000-4000-8000-000000000003", { color: "#d11a57" }]]) }));
vi.mock("@/modules/group-season/application/season-service", () => ({
  isSeasonOffered: async () => mocks.offered,
  getGroupSeason: mocks.season,
  startingAnswers: () => ({ who: "base1" }),
}));

import GroupSeasonPage from "@/app/owner/attendance/temporada/page";
import type { GroupSeasonProps } from "@/components/club/season/GroupSeason";

const ORG = "a0000000-0000-4000-8000-000000000001";
const SITE = "a0000000-0000-4000-8000-000000000002";
const GROUP = "a0000000-0000-4000-8000-000000000003";
const CLASS = "a0000000-0000-4000-8000-000000000004";
const asked = { organizationId: ORG, locationId: SITE, groupId: GROUP };
const open = async (query: Record<string, string> = asked) => {
  const shell = (await GroupSeasonPage({ searchParams: Promise.resolve(query) })) as ReactElement<{ children: ReactElement<GroupSeasonProps> }>;
  return shell.props.children.props;
};
const as = (role: string) => mocks.scope.mockResolvedValue({ organization: { id: ORG, name: "Club" }, member: { id: "m1", role }, locations: [], selectedLocationId: SITE });

beforeEach(() => {
  Object.assign(mocks, { user: { id: "u1" }, offered: true });
  mocks.scope.mockReset();
  as("owner");
  mocks.season.mockReset().mockResolvedValue({ group: { id: GROUP, name: "Base 1" }, today: "2026-12-27", saved: null, sessions: [], known: { country: "MX", sports: ["gr"] } });
});

describe("the page of the season of a group", () => {
  it("does not exist while it is off, nor with an address that is not whole", async () => {
    mocks.offered = false;
    await expect(open()).rejects.toThrow("NOT_FOUND");
    mocks.offered = true;
    await expect(open({ ...asked, groupId: "x" })).rejects.toThrow("NOT_FOUND");
    await expect(open({ organizationId: ORG, locationId: SITE })).rejects.toThrow("NOT_FOUND");
    expect(mocks.season).not.toHaveBeenCalled();
  });

  it("asks to sign in and comes back to the same season", async () => {
    mocks.user = null;
    await expect(open({ ...asked, sessionId: CLASS })).rejects.toThrow(
      `REDIRECT:/auth/login?next=${encodeURIComponent(`/owner/attendance/temporada?organizationId=${ORG}&locationId=${SITE}&groupId=${GROUP}&sessionId=${CLASS}`)}`
    );
  });

  it("opens the routines with their own address, also after signing in", async () => {
    const season = `/owner/attendance/temporada?organizationId=${ORG}&locationId=${SITE}&groupId=${GROUP}`;
    expect(await open()).toMatchObject({ showing: "year", pages: { year: season, routines: `${season}&ver=ejercicios` } });
    expect((await open({ ...asked, ver: "ejercicios" })).showing).toBe("routines");
    await expect(open({ ...asked, ver: "otra" })).rejects.toThrow("NOT_FOUND");
    mocks.user = null;
    await expect(open({ ...asked, ver: "ejercicios" })).rejects.toThrow(`REDIRECT:/auth/login?next=${encodeURIComponent(`${season}&ver=ejercicios`)}`);
  });

  it("says the same to who may not see it and to who asks for a group that is not there", async () => {
    mocks.scope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "No", 403));
    await expect(open()).rejects.toThrow("NOT_FOUND");
    mocks.season.mockRejectedValueOnce(new OperationalError("NOT_FOUND", "No", 404));
    await expect(open()).rejects.toThrow("NOT_FOUND");
    // A real fault is not dressed as a missing page.
    mocks.season.mockRejectedValueOnce(new Error("down"));
    await expect(open()).rejects.toThrow("down");
  });

  it("reads it as who is looking, and goes back to where she came from", async () => {
    expect(await open()).toMatchObject({ ...{ organizationId: ORG, locationId: SITE }, group: { name: "Base 1" }, saved: null, country: "MX", sports: ["gr"], back: { href: `/owner/club?organizationId=${ORG}`, label: "Volver a Club" } });
    expect(mocks.season).toHaveBeenCalledWith({ actor: { userId: "u1", memberId: "m1" }, groupId: GROUP, query: { organizationId: ORG, locationId: SITE } });
    expect((await open({ ...asked, sessionId: CLASS })).back).toEqual({ href: `/owner/attendance/plan?organizationId=${ORG}&locationId=${SITE}&sessionId=${CLASS}`, label: "Volver al plan de la clase" });
    // A coach has no Club.
    as("coach");
    expect((await open()).back).toEqual({ href: `/owner/calendar?organizationId=${ORG}&locationId=${SITE}`, label: "Volver al horario" });
  });
});
