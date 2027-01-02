import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), limit: vi.fn(), access: vi.fn(), owners: vi.fn(), fees: vi.fn(), discounts: vi.fn(), coming: vi.fn() }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<object>()), rateLimit: mocks.limit }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/modules/family-portal/application/family-home", () => ({ getFeeOwners: mocks.owners }));
vi.mock("@/modules/family-portal/application/family-portal-access", () => ({ resolveFamilyPortalAccess: mocks.access }));
vi.mock("@/modules/family-portal/application/family-portal-reads", () => ({ getFamilyFees: mocks.fees }));
vi.mock("@/modules/season-fees/application/family-instalments", () => ({ getFamilyInstalments: mocks.coming }));
vi.mock("@/modules/sister-discount/application/family-sister-discount", () => ({ getFamilyDiscounts: mocks.discounts }));

import { GET } from "@/app/api/v1/app/family/fees/route";

const read = () => GET(new Request("https://zaltyko.test/api/v1/app/family/fees"));
const academies = [{ organizationId: "o", organizationName: "Club", timezone: "Europe/Madrid", fees: [] }];
const discounts = { o: [{ name: "Martina Moreno", percentOff: 10, from: null }] };
const coming = { o: [{ athleteId: "a", name: "Vega Moreno", season: "2026-27", currency: "EUR", coming: [{ at: 1, of: 3, dueOn: "2027-03-15", cents: 21_690 }] }] };

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.user.mockResolvedValue({ id: "mother" });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.access.mockResolvedValue({ academies: [] });
  mocks.owners.mockResolvedValue({});
  mocks.fees.mockResolvedValue(academies);
  mocks.discounts.mockResolvedValue(discounts);
  mocks.coming.mockResolvedValue(coming);
});

describe("the fees of a family, for the app", () => {
  it("tells the discount and the instalments to come, and asks each one for this account only", async () => {
    expect((await (await read()).json()).data).toMatchObject({ academies, discounts, coming, owners: {} });
    for (const one of [mocks.fees, mocks.discounts, mocks.coming]) expect(one).toHaveBeenCalledWith({ userId: "mother" });
  });

  it("shows what she owes also when the rest cannot be read", async () => {
    mocks.discounts.mockRejectedValue(new Error("down"));
    mocks.coming.mockRejectedValue(new Error("down"));
    const answer = await read();
    expect(answer.status).toBe(200);
    expect((await answer.json()).data).toMatchObject({ academies, discounts: {}, coming: {} });
  });

  it("reads nothing for who is not signed in", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await read()).status).toBe(401);
    for (const one of [mocks.fees, mocks.discounts, mocks.coming]) expect(one).not.toHaveBeenCalled();
  });
});
