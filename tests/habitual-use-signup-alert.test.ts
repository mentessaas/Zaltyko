import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: send }));

import { journeyStep, type AcademyJourney } from "@/modules/habitual-use/application/academy-journeys";
import { runSignupAlert } from "@/modules/habitual-use/application/signup-alert";

const club = (extra: Partial<AcademyJourney> = {}): AcademyJourney => ({
  organizationId: "org",
  name: "Club <Marea>",
  countryCode: "ES",
  createdAt: new Date("2027-01-10T10:00:00Z"),
  athletes: 0,
  classes: 0,
  lists: 0,
  listsLast7Days: 0,
  weeksWithLists: 0,
  coaches: 0,
  families: 0,
  ...extra,
});
const now = new Date("2027-01-11T07:00:00Z");

beforeEach(() => {
  send.mockReset().mockResolvedValue(true);
  for (const flag of ["HABITUAL_USE", "USAGE_METRICS", "AT_RISK_ALERTS"]) vi.stubEnv(`ZALTYKO_${flag}_ENABLED`, "true");
  vi.stubEnv("ZALTYKO_AT_RISK_ALERT_EMAIL", "ops@example.invalid");
});
afterEach(() => vi.unstubAllEnvs());

describe("daily sign-up alert", () => {
  it("names the new clubs, counts the accounts that stopped, and goes out once a day", async () => {
    const result = await runSignupAlert({
      now,
      appUrl: "https://zaltyko.com/",
      load: async (since) => {
        expect(since.toISOString()).toBe("2027-01-10T07:00:00.000Z");
        return { clubs: [club()], accountsWithoutClub: 2 };
      },
    });
    expect(result).toEqual({ clubs: 1, accountsWithoutClub: 2, sent: true });
    const message = send.mock.calls[0]![0];
    expect(message).toMatchObject({ to: "ops@example.invalid", subject: "Altas de ayer: 1 club nuevo", dedupeKey: "signups:2027-01-11" });
    expect(message.text).toContain("Club <Marea> (ES): sin gimnastas, 0 gimnastas");
    expect(message.text).toContain("2 cuentas se registraron y no crearon su club");
    expect(message.html).not.toContain("<Marea>");
  });

  it("stays quiet with nobody new, with the switch off or without a recipient", async () => {
    const load = vi.fn(async () => ({ clubs: [], accountsWithoutClub: 0 }));
    expect((await runSignupAlert({ now, load })).sent).toBe(false);
    vi.stubEnv("ZALTYKO_AT_RISK_ALERT_EMAIL", "");
    await runSignupAlert({ now, load });
    vi.stubEnv("ZALTYKO_AT_RISK_ALERT_EMAIL", "ops@example.invalid");
    vi.stubEnv("ZALTYKO_AT_RISK_ALERTS_ENABLED", "false");
    await runSignupAlert({ now, load });
    expect(load).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("where a club is", () => {
  it.each([
    [{}, "Sin gimnastas"],
    [{ athletes: 12 }, "Sin horario"],
    [{ athletes: 12, classes: 3 }, "Le falta la primera lista"],
    [{ athletes: 12, classes: 3, lists: 1, weeksWithLists: 1 }, "Primera lista hecha"],
    [{ athletes: 12, classes: 3, lists: 6, listsLast7Days: 3, weeksWithLists: 2 }, "Pasa lista cada semana"],
    [{ athletes: 12, classes: 3, lists: 6, weeksWithLists: 3 }, "Ha dejado de pasar lista"],
  ])("%o is «%s»", (extra, step) => expect(journeyStep(club(extra))).toBe(step));
});
