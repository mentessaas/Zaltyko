import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ classes: vi.fn(), setup: vi.fn() }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async () => ({ id: "someone" }) }));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<object>()),
  rateLimit: async () => ({ success: true }),
}));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({
  resolveOwnerScope: async () => ({ locations: [] }),
}));
vi.mock("@/modules/owner-dashboard/application/club-day", () => ({ getClubDay: mocks.classes }));
vi.mock("@/modules/owner-dashboard/application/club-pending", () => ({ getClubPending: async () => null }));
vi.mock("@/modules/owner-dashboard/application/club-setup", () => ({ missingSetupStep: mocks.setup }));

import { GET } from "@/app/api/v1/app/today/route";

const today = async () => {
  const url = "https://zaltyko.test/api/v1/app/today?organizationId=aaaaaaaa-0000-4000-8000-000000000001";
  return (await (await GET(new Request(url))).json()).data;
};

beforeEach(() => {
  mocks.classes.mockReset().mockResolvedValue([]);
  mocks.setup.mockReset().mockResolvedValue("lista");
});

describe("today in the phone app, for a club that has just begun", () => {
  it("says what is missing before the first list", async () => {
    expect(await today()).toMatchObject({ classes: [], setup: "lista" });
  });

  it("asks nothing of a club with classes to show", async () => {
    mocks.classes.mockResolvedValue([{ id: "class" }]);
    expect(await today()).toMatchObject({ setup: null });
    expect(mocks.setup).not.toHaveBeenCalled();
  });
});
