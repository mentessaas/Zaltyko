// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/owner/setup" }));
vi.mock("@/components/owner-dashboard/use-owner-bootstrap", async (original) => ({
  ...(await original<object>()),
  useOwnerBootstrap: () => ({ pending: false, error: null, setError: vi.fn(), activeRetryRequest: null, restorePending: false, persistenceNotice: null, retry: vi.fn(), create }),
}));

import { ClubStep } from "@/components/club/setup/ClubStep";
import { parseAmount, priceProblem } from "@/components/club/fees/amounts";
import { money } from "@/components/club/gymnasts/facts";
import { MAX_CENTS } from "@/modules/extra-charges/domain/extra-charge";
import { resolveAdministrativeMarket } from "@/modules/organizations/domain/administrative-market-capabilities";
import { countryFromClock } from "@/modules/organizations/domain/country-from-clock";
import { CURRENCIES, currencyOfCountry, HARD_MAX_CENTS, maxCentsIn } from "@/modules/organizations/domain/currencies";
import { assertAmounts } from "@/modules/shared/application/assert-amounts";

const clock = (timeZone: string) =>
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
const start = () => render(<ClubStep ownerUserId="u" consent={{ requiresAcceptance: false, policyVersion: "v" } as never} />);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  create.mockReset();
});

describe("the country of the clock", () => {
  it.each([
    ["America/Mexico_City", "MX"],
    ["America/Tijuana", "MX"],
    ["America/Bogota", "CO"],
    ["America/Buenos_Aires", "AR"],
    ["America/Santiago", "CL"],
    ["America/New_York", "US"],
    ["Atlantic/Canary", "ES"],
  ])("%s is %s", (zone, code) => {
    const here = countryFromClock(zone)!;
    expect(here.code).toBe(code);
    // What the server accepts for that country.
    expect(resolveAdministrativeMarket(code)!.timezones).toContain(here.timezone);
  });
  it("does not guess when the clock does not say", () => {
    for (const zone of [undefined, "UTC", "Etc/GMT+6", ""]) expect(countryFromClock(zone)).toBeNull();
  });
});

describe("a new club of America", () => {
  const send = async () => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Cómo se llama tu club"), "Club Prueba");
    await user.click(screen.getByRole("button", { name: "Artística" }));
    await user.click(screen.getByRole("button", { name: /seguir|crear|continuar/iu }));
    return create.mock.calls[0]![0];
  };
  it("begins in Mexico, with its pesos and its hour, and without touching anything else", async () => {
    clock("America/Tijuana");
    start();
    expect(await screen.findByText(/Entrenáis en México/)).toBeTruthy();
    expect(await send()).toMatchObject({ countryCode: "MX", defaultCurrency: "MXN", timezone: "America/Tijuana" });
  });
  it("begins in Colombia, with its currency proposed", async () => {
    clock("America/Bogota");
    start();
    expect(await send()).toMatchObject({ countryCode: "CO", defaultCurrency: "COP", timezone: "America/Bogota" });
  });
  it("begins in Spain as always", async () => {
    clock("Europe/Madrid");
    start();
    const body = await send();
    expect(body.countryCode).toBe("ES");
    expect(body).not.toHaveProperty("defaultCurrency");
  });
});

describe("the amounts of each currency", () => {
  it("has the currency of every country of America that speaks Spanish", () => {
    for (const code of ["AR", "BO", "CL", "CO", "CR", "CU", "DO", "EC", "GT", "HN", "NI", "PA", "PE", "PR", "PY", "SV", "UY", "VE", "US"]) {
      expect(currencyOfCountry(code), code).not.toBeNull();
    }
    expect(currencyOfCountry("JP")).toBeNull();
    expect(currencyOfCountry("toString")).toBeNull();
  });
  it("lets a Colombian club write its usual fee, and still catches a figure too many in euros", () => {
    const cents = parseAmount("250.000", "COP");
    expect(cents).toBe(25_000_000);
    expect(priceProblem("250.000", cents, "COP")).toBeNull();
    expect(priceProblem("55000", 5_500_000, "EUR")).toMatch(/Como mucho/);
    expect(() => assertAmounts("COP", MAX_CENTS, cents)).not.toThrow();
    expect(() => assertAmounts("EUR", MAX_CENTS, 500_001)).toThrow(/demasiado alto/);
  });
  it("never goes over what fits in the database, and every one can be written", () => {
    for (const currency of Object.keys(CURRENCIES)) {
      expect(maxCentsIn(currency, 10_000_000)).toBeLessThanOrEqual(HARD_MAX_CENTS);
      expect(money(4_500_000, currency)).toMatch(/45/);
    }
    expect(money(125_000, "MXN")).toBe("$1,250");
  });
});
