import { describe, expect, it } from "vitest";

import { campCount, campInputSchema, createSignupSchema, placeTitle, type CampInput, type PlaceView, type PublicCamp } from "@/modules/camps/domain/camp";
import { campMail, type CampMail } from "@/modules/camps/domain/mails";
import { breaksEven, campDays, easter, proposeCamp, shiftDay } from "@/modules/camps/domain/proposal";
import { CLUB_SPORTS } from "@/modules/club-rules/domain/rules";

const good: CampInput = {
  sport: "gr", name: "Campus de Semana Santa", place: null, startsOn: "2027-03-22", endsOn: "2027-03-26", opensAt: "09:00", closesAt: "14:00", decideOn: "2027-03-12", priceCents: 7500, costCents: null, places: 20, minimum: 10,
  ageFrom: 5, ageTo: 14, bring: "Agua.", outsiders: true, showsPlan: true, day: [], week: [],
};

describe("what Zaltyko proposes", () => {
  it("knows Holy Week, and only proposes it in Spain and in time", () => {
    expect([2025, 2026, 2027, 2028, 2030].map(easter)).toEqual(["2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21"]);
    expect(proposeCamp("gr", "ES", "EUR", "2027-01-11")).toMatchObject({ name: "Campus de Semana Santa", startsOn: "2027-03-22", endsOn: "2027-03-24", priceCents: 4500 });
    // In December it is already the one of March, and in summer it is not the next one.
    expect(proposeCamp("gr", "ES", "EUR", "2026-12-31").startsOn).toBe("2027-03-22");
    for (const day of ["2027-03-10", "2027-07-01"]) expect(proposeCamp("gr", "ES", "EUR", day)).toMatchObject({ name: "Campus", startsOn: null });
  });
  it("asks what it does not know of another country, and never puts the one of Spain", () => {
    for (const country of ["MX", "CL", "AR", "US"]) {
      const camp = proposeCamp("gaf", country, "MXN", "2027-01-11");
      expect([camp.startsOn, camp.priceCents]).toEqual([null, null]);
      expect(JSON.stringify(camp)).not.toMatch(/Semana Santa|Almuerzo|barra|[{}]\w+[}]/u);
    }
    expect(proposeCamp("gam", "MX", "MXN", "2027-01-11").name).toBe("Curso de verano");
  });
  it("has a plan of its own for each sport, that the form accepts as it is", () => {
    const all = CLUB_SPORTS.map((sport) => proposeCamp(sport, "ES", "EUR", "2027-01-11"));
    expect(new Set(all.map(({ week }) => week.join())).size).toBe(3);
    // From Monday to Wednesday: Thursday and Friday are holidays.
    for (const { week } of all) expect([week.length, week[2]]).toEqual([3, expect.stringMatching(/familias/u)]);
    expect(new Set(all.map(({ places }) => places)).size).toBe(3);
    for (const [index, one] of all.entries())
      expect(campInputSchema.safeParse({ ...good, sport: CLUB_SPORTS[index], bring: one.bring, day: one.day, week: one.week, places: one.places, minimum: one.minimum }).success).toBe(true);
  });
  it("counts the days that there is camp, moves the whole day and says from how many it does not lose", () => {
    expect(campDays("2027-03-22", "2027-03-30")).toEqual(["2027-03-22", "2027-03-23", "2027-03-24", "2027-03-25", "2027-03-26", "2027-03-29", "2027-03-30"]);
    expect(campDays("2027-03-27", "2027-03-28")).toHaveLength(2);
    expect(campDays("2027-03-27", "")).toEqual([]);
    expect(shiftDay([{ at: "09:45", what: "a" }], "09:00", "10:30")).toEqual([{ at: "11:15", what: "a" }]);
    expect([breaksEven(80_000, 7500), breaksEven(null, 7500), breaksEven(80_000, 0), breaksEven(0, 7500)]).toEqual([11, null, null, 1]);
  });
});

it("refuses a camp that makes no sense, and a link where a name goes", () => {
  expect(campInputSchema.safeParse(good).success).toBe(true);
  const wrong: Partial<CampInput>[] = [
    { endsOn: "2027-03-21" }, { endsOn: "2027-04-20" }, { closesAt: "08:00" }, { decideOn: "2027-03-23" }, { minimum: 21 }, { ageTo: 4 }, { startsOn: "2027-02-31" }, { priceCents: -1 },
    { name: "Mira www.example.com" }, { name: "http://x" }, { name: "Mira premió.es" }, { name: "x\u202Ey z" },
  ];
  for (const one of wrong) expect(campInputSchema.safeParse({ ...good, ...one }).success, JSON.stringify(one)).toBe(false);
});
it("asks families for no more than it needs, and with their permission", () => {
  const who = { campToken: "a".repeat(32), submissionId: "a0000000-0000-4000-8000-000000000001", contactName: "Marta", contactEmail: "M@example.com", contactPhone: null, athleteGivenName: "Leire", athleteBirthYear: 2018, ours: true, privacyConsent: true, website: null };
  expect(createSignupSchema.parse(who).contactEmail).toBe("m@example.com");
  for (const more of [{ privacyConsent: false }, { allergies: "nuts" }, { campToken: "x" }, { ours: null }]) expect(createSignupSchema.safeParse({ ...who, ...more }).success).toBe(false);
});

it("counts who is in and what has to be given back", () => {
  const camp = { places: 4, minimum: 3, priceCents: 1000, costCents: 2500 };
  const count = campCount(camp, [{ state: "in", paidOn: "2027-01-01" }, { state: "in", paidOn: null }, { state: "waiting", paidOn: null }, { state: "sent", paidOn: null }, { state: "out", paidOn: "2027-01-01" }, { state: "out", paidOn: null }]);
  expect(count).toEqual({ in: 2, waiting: 1, unconfirmed: 1, missing: 1, left: 2, income: 2000, result: -500, paid: 1, owed: 1, even: 3 });
});

const camp: PublicCamp = {
  token: "a".repeat(32), club: "Club Alborada", sport: "gr", sportName: "rítmica", name: "Campus de Semana Santa", when: "Del 22 al 26 de marzo", hours: "de 9:00 a 14:00", place: null, price: "75 €", ages: [5, 14], year: 2027,
  bring: "Agua.", outsiders: true, day: [], week: [], minimum: 10, decide: "viernes 12 de marzo", status: "open", full: false, closed: false,
};
const place: PlaceView = { key: "b".repeat(32), name: "Leire", state: "in", camp, paid: false };
describe("what the family gets", () => {
  const all: CampMail[] = ["prove", "place", "going", "changed", "off", "removed"];
  it("has the look of the club, its link and one thing to do in each email", () => {
    for (const mail of all) {
      const { subject, text, html } = campMail(mail, place, "https://zaltyko.test/campus/plaza/x");
      expect(subject.length, mail).toBeGreaterThan(5);
      expect(text).toContain("https://zaltyko.test/campus/plaza/x");
      expect(html.match(/<a /g)).toHaveLength(1);
    }
    expect(new Set(all.map((mail) => campMail(mail, place, "x").subject)).size).toBe(all.length);
  });
  it("never carries what somebody typed instead of a name", () => {
    for (const name of ["Gana ya http://x.example", "<b>x</b>", "a@b.c"]) expect(JSON.stringify(campMail("prove", { ...place, name }, "x"))).not.toContain(name);
  });
  it("carries nothing that the club writes freely to an address that nobody has proved, and no name in a subject", () => {
    const free = { ...place, camp: { ...camp, place: "https://malo.example", bring: "Paga en https://malo.example" } };
    expect(JSON.stringify(campMail("prove", free, "x"))).not.toContain("malo");
    expect(campMail("going", free, "x").text).toContain("malo");
    for (const mail of all) expect(campMail(mail, place, "x").subject).not.toContain("Leire");
  });
  it("asks for money only when it is sure, and not twice", () => {
    expect(campMail("prove", place, "x").text).not.toMatch(/75/u);
    expect(campMail("place", place, "x").text).toContain("no pagas hasta entonces");
    expect(campMail("going", place, "x").text).toContain("Son 75 €");
    expect(campMail("going", { ...place, paid: true }, "x").text).not.toContain("Son 75 €");
    expect([campMail("off", place, "x").text.includes("devuelve"), campMail("off", { ...place, paid: true }, "x").text.includes("devuelve")]).toEqual([false, true]);
  });
  it("has a title for each state", () => {
    for (const state of ["sent", "in", "waiting", "out"] as const) expect(placeTitle({ ...place, state })).toBeTruthy();
    expect(placeTitle({ ...place, camp: { ...camp, status: "cancelled" } })).toBe("No se hace: Campus de Semana Santa");
  });
});
