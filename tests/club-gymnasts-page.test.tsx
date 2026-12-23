import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ scope: vi.fn(), list: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  redirect: (to: string) => { throw new Error(`redirect:${to}`); },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/components/club/gymnasts/ClubGymnastsScreen", () => ({ ClubGymnastsScreen: () => null }));
vi.mock("@/components/owner-dashboard/OwnerAthleteIntakeWorkspace", () => ({ OwnerAthleteIntakeWorkspace: () => null }));
vi.mock("@/components/owner-dashboard/OwnerWorkspacePageShell", () => ({ OwnerWorkspacePageShell: () => null }));

import OwnerAthletesPage from "@/app/owner/athletes/page";
import { ClubGymnastsScreen } from "@/components/club/gymnasts/ClubGymnastsScreen";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ORG = "11111111-1111-4111-8111-111111111111";
const open = (query: Record<string, string> = {}) => OwnerAthletesPage({ searchParams: Promise.resolve({ organizationId: ORG, ...query }) });
/** As the real one: a coach only enters by the surface made for her. */
const as = (role: string) =>
  mocks.scope.mockImplementation(async ({ surface }: { surface?: string }) => {
    if (role === "coach" && surface !== "coach_operations") throw new OperationalError("FORBIDDEN", "no", 403);
    return { organization: { id: ORG, name: "Club" }, member: { id: "m", role, locationScopeMode: role === "owner" ? "all" : "selected" }, locations: [], selectedLocationId: null };
  });

beforeEach(() => vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true"));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("who opens Gimnastas", () => {
  it("lets a coach into the new list and never into the previous form", async () => {
    as("coach");
    expect((await open()).type).toBe(ClubGymnastsScreen);
    await expect(open({ vista: "alta" })).rejects.toThrow("notFound");
  });

  it("changes nothing with the switch off", async () => {
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "false");
    as("coach");
    await expect(open()).rejects.toThrow("notFound");
    as("owner");
    expect((await open()).type).not.toBe(ClubGymnastsScreen);
    expect(mocks.scope.mock.calls.every(([input]) => input.surface === undefined)).toBe(true);
  });

  it("reads the filters of the address and drops the ones that make no sense", async () => {
    as("owner");
    expect((await open({ q: " vera ", groupId: "none", status: "archived" })).props.filters).toEqual({ q: "vera", groupId: "none", archived: true });
    expect((await open({ groupId: "x", status: "y" })).props.filters).toEqual({ q: undefined, groupId: undefined, archived: false });
  });
});
