import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ scope: vi.fn(), options: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  redirect: (to: string) => { throw new Error(`redirect:${to}`); },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/billing/application/manual-payments", () => ({ getManualPaymentOptions: mocks.options }));
vi.mock("@/components/club/fees/ClubFeesScreen", () => ({ ClubFeesScreen: () => null }));

import OwnerPaymentsPage from "@/app/owner/payments/page";
import { ClubFeesScreen } from "@/components/club/fees/ClubFeesScreen";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ORG = "11111111-1111-4111-8111-111111111111";
const GROUP = "22222222-2222-4222-8222-222222222222";
const open = (query: Record<string, string> = {}) => OwnerPaymentsPage({ searchParams: Promise.resolve({ organizationId: ORG, ...query }) });
const as = (role: string) => mocks.scope.mockResolvedValue({ organization: { id: ORG, name: "Club" }, member: { id: "m", role, locationScopeMode: "all" }, locations: [], selectedLocationId: null });

beforeEach(() => {
  vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
  mocks.options.mockRejectedValue(new OperationalError("FORBIDDEN", "previous screen", 403));
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("who opens Cobros", () => {
  it("lets in who may see the money, with the filters that make sense", async () => {
    as("admin");
    const page = await open({ groupId: GROUP, ver: "pagadas", paginas: "3" });
    expect(page.type).toBe(ClubFeesScreen);
    expect(page.props.filters).toEqual({ groupId: GROUP, paid: true, pages: 3, thing: null });
    expect((await open({ groupId: "x", ver: "y", paginas: "999" })).props.filters).toEqual({ groupId: undefined, paid: false, pages: 1, thing: null });
    const thing = async (cosa: string) => (await open({ cosa })).props.filters.thing;
    expect([await thing("mes"), await thing("licence.Licencia 2027"), await thing("other.Campus 1.ª semana")]).toEqual(["month", { kind: "licence", name: "Licencia 2027" }, { kind: "other", name: "Campus 1.ª semana" }]);
    expect([await thing("x"), await thing("fine.Multa"), await thing("other. "), await thing(`other.${"x".repeat(81)}`)]).toEqual([null, null, null, null]);
    // Where it is not offered, its address is Cobros.
    expect((await open({ vista: "cobrar", que: "licence" })).type).toBe(ClubFeesScreen);
    expect(mocks.scope.mock.calls.every(([input]) => input.surface === undefined)).toBe(true);
  });

  it("does not exist for anybody else", async () => {
    as("manager");
    await expect(open()).rejects.toThrow("notFound");
    mocks.scope.mockRejectedValue(new OperationalError("FORBIDDEN", "no", 403));
    await expect(open()).rejects.toThrow("notFound");
  });

  it("keeps the previous screen with the switch off, and on request", async () => {
    as("owner");
    await expect(open({ vista: "detalle" })).rejects.toThrow("notFound");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "false");
    await expect(open()).rejects.toThrow("notFound");
    // Both went through the reading of the previous screen, which refused.
    expect(mocks.options).toHaveBeenCalledTimes(2);
  });
});
