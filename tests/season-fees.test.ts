import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { SPANISH_COURSE, type Course } from "@/modules/club-rules/domain/course";
import { isSeasonFeesEnabled } from "@/modules/season-fees/config";
import { canPayAtOnce, comingFor, dueIn, instalmentName, isOfSeason, monthsOf, nextMonth, onceName, onceOf, proposedDays, seasonFeeSchema, split, totalOf, type SeasonFee } from "@/modules/season-fees/domain/season-fee";

const CHILE: Course = { start: 3, end: 12, ask: 11 };
const FEE: SeasonFee = {
  season: "2026-27", from: "2026-09", to: "2027-08", currency: "EUR", onceCents: 70_000, joining: "left",
  instalments: [{ dueOn: "2026-10-15", cents: 24_300 }, { dueOn: "2027-01-20", cents: 24_100 }, { dueOn: "2027-04-15", cents: 24_100 }],
};
const girl = (athleteId: string, since = "2025-09-01", has: string[] = []) => ({ athleteId, since, has });

describe("a course in instalments", () => {
  it("splits in whole euros, and what does not divide goes in the first one", () => {
    expect(split(72_500, 3)).toEqual([24_300, 24_100, 24_100]);
    expect(split(75_000, 3)).toEqual([25_000, 25_000, 25_000]);
    expect(split(10_050, 4)).toEqual([2_550, 2_500, 2_500, 2_500]);
    for (const total of [1, 99, 100, 12_345, 999_999]) for (const many of [2, 3, 4]) expect(split(total, many).reduce((a, b) => a + b, 0)).toBe(total);
  });

  it("goes by the course of the club, in the middle of it, in its holidays and in the south", () => {
    expect(monthsOf("2026-09-10", SPANISH_COURSE)).toEqual({ season: "2026-27", from: "2026-09", to: "2027-08" });
    expect(monthsOf("2026-12-31", SPANISH_COURSE)).toEqual({ season: "2026-27", from: "2026-12", to: "2027-08" });
    expect(monthsOf("2027-07-15", SPANISH_COURSE)).toEqual({ season: "2027-28", from: "2027-09", to: "2028-08" });
    // With four months left or fewer nobody begins to pay in instalments: it is for the next one.
    expect(monthsOf("2027-04-10", SPANISH_COURSE)).toEqual({ season: "2027-28", from: "2027-09", to: "2028-08" });
    expect(monthsOf("2026-12-31", CHILE)).toEqual({ season: "2027", from: "2027-03", to: "2028-02" });
    expect(monthsOf("2027-01-10", CHILE)).toEqual({ season: "2027", from: "2027-03", to: "2028-02" });
  });

  it("proposes days that are still to come, in order and before the course ends", () => {
    expect(proposedDays("2026-09-01", SPANISH_COURSE, 3)).toEqual(["2026-10-15", "2027-01-15", "2027-04-15"]);
    expect(proposedDays("2027-02-10", CHILE, 2)).toEqual(["2027-04-15", "2027-08-15"]);
    for (const course of [SPANISH_COURSE, CHILE, { start: 9, end: 7, ask: 6 }])
      for (let at = 0; at < 12; at += 1)
        for (const many of [2, 3, 4]) {
          const today = `2027-${String(at + 1).padStart(2, "0")}-20`;
          const { from, to } = monthsOf(today, course);
          const days = proposedDays(today, course, many);
          expect([...days].sort()).toEqual(days);
          expect(new Set(days).size).toBe(many);
          expect(days[0]! > today).toBe(true);
          expect(days[0]!.slice(0, 7) >= from).toBe(true);
          expect(days.at(-1)!.slice(0, 7) <= to).toBe(true);
        }
  });

  it("refuses days out of order or out of the course", () => {
    expect(seasonFeeSchema.safeParse(FEE).success).toBe(true);
    const days = (...dueOn: string[]) => ({ ...FEE, instalments: dueOn.map((one) => ({ dueOn: one, cents: 100 })) });
    expect(seasonFeeSchema.safeParse(days("2026-10-15", "2026-10-15")).success).toBe(false);
    expect(seasonFeeSchema.safeParse(days("2026-08-15", "2026-10-15")).success).toBe(false);
    expect(seasonFeeSchema.safeParse(days("2026-10-15", "2027-09-01")).success).toBe(false);
    expect(seasonFeeSchema.safeParse(days("2026-10-15")).success).toBe(false);
  });

  it("asks for the instalment of the month, and nothing in between", () => {
    expect(dueIn(FEE, [girl("a"), girl("b")], "2026-09", "2026-09-05")).toEqual([]);
    expect(dueIn(FEE, [girl("a"), girl("b")], "2026-10", "2026-10-01")).toEqual([{ at: 0, name: "Curso 2026-27, plazo 1 de 3", cents: 24_300, dueOn: "2026-10-15", athleteIds: ["a", "b"] }]);
    const first = instalmentName(FEE, 0);
    expect(dueIn(FEE, [girl("a", undefined, [first])], "2026-11", "2026-11-02")).toEqual([]);
    expect(dueIn(FEE, [girl("a", undefined, [first])], "2027-01", "2027-01-02")).toMatchObject([{ at: 1, dueOn: "2027-01-20" }]);
    expect(dueIn(FEE, [girl("a")], "2027-09", "2027-09-02")).toEqual([]);
  });

  it("does not forget an instalment that nobody prepared, and gives a week for it", () => {
    expect(dueIn(FEE, [girl("a")], "2026-12", "2026-12-10")).toMatchObject([{ at: 0, dueOn: "2026-12-17" }]);
  });

  it("asks who comes in the middle only for what is left, unless the club wants it all", () => {
    const late = [girl("abril", "2027-01-08")];
    expect(dueIn(FEE, late, "2027-01", "2027-01-09").map(({ at }) => at)).toEqual([1]);
    expect(dueIn({ ...FEE, joining: "all" }, late, "2027-01", "2027-01-09").map(({ at }) => at)).toEqual([0, 1]);
  });

  it("asks for nothing else to who paid it at once, whatever capitals the name has", () => {
    expect(onceOf(FEE)).toBe(70_000);
    expect(onceOf({ ...FEE, onceCents: null })).toBe(totalOf(FEE));
    const paid = girl("a", undefined, [onceName(FEE).toUpperCase()]);
    for (const period of ["2026-10", "2027-01", "2027-04"]) expect(dueIn(FEE, [paid], period, `${period}-01`)).toEqual([]);
    const all = [paid, girl("b"), girl("c", undefined, ["Curso 2025-26, plazo 3 de 3"])];
    expect(canPayAtOnce(FEE, all, dueIn(FEE, all, "2026-10", "2026-10-01"))).toEqual(["b", "c"]);
    const later = [girl("b", undefined, [instalmentName(FEE, 0)])];
    expect(canPayAtOnce(FEE, later, dueIn(FEE, later, "2027-01", "2027-01-01"))).toEqual([]);
  });

  it("does not charge again an instalment when the club changes how many there are", () => {
    const two = { ...FEE, instalments: FEE.instalments.slice(0, 2) };
    expect(dueIn(two, [girl("a", undefined, [instalmentName(FEE, 0)])], "2026-10", "2026-10-02")).toEqual([]);
    expect(isOfSeason("Curso 2026-27, plazo 1 de 3", "2026-27")).toBe(true);
    expect(isOfSeason("Curso de verano", "2026-27")).toBe(false);
  });

  it("knows the month of the next one, whether this one is prepared or not", () => {
    expect(nextMonth([FEE], [], "2026-09")).toBe("2026-10");
    expect(nextMonth([FEE], ["curso 2026-27, plazo 1 de 3"], "2026-10")).toBe("2027-01");
    expect(nextMonth([FEE, { ...FEE, instalments: [{ dueOn: "2026-12-01", cents: 1 }, { dueOn: "2027-02-01", cents: 1 }] }], [], "2026-11")).toBe("2026-12");
    expect(nextMonth([FEE], [], "2027-05")).toBeNull();
  });

  it("shows a family what is to come, and not what is written down, gone by or paid at once", () => {
    const days = (girlOf: ReturnType<typeof girl>, today: string, fee = FEE) => comingFor(fee, girlOf, today).map(({ at, dueOn }) => [at, dueOn]);
    expect(comingFor(FEE, girl("a"), "2026-09-02")[1]).toEqual({ at: 1, of: 3, dueOn: "2027-01-20", cents: 24_100 });
    expect(days(girl("a", undefined, [instalmentName(FEE, 0)]), "2026-10-02")).toEqual([[1, "2027-01-20"], [2, "2027-04-15"]]);
    // The club has not prepared it and its day has gone by: it will be seen as a fee, with its new day, and not as something to come.
    expect(days(girl("a"), "2027-01-21")).toEqual([[2, "2027-04-15"]]);
    expect(days(girl("a", undefined, [onceName(FEE)]), "2026-10-02")).toEqual([]);
    expect(days(girl("abril", "2027-01-25"), "2027-01-02")).toEqual([[2, "2027-04-15"]]);
    expect(days(girl("abril", "2027-01-25"), "2027-01-02", { ...FEE, joining: "all" })).toEqual([[1, "2027-01-20"], [2, "2027-04-15"]]);
  });

  it("is off by default, and needs the charges besides the month", () => {
    const on = { ZALTYKO_SEASON_FEES_ENABLED: "true", ZALTYKO_EXTRA_CHARGES_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" };
    expect(isSeasonFeesEnabled(on)).toBe(true);
    for (const name of Object.keys(on)) expect(isSeasonFeesEnabled({ ...on, [name]: "false" })).toBe(false);
    expect(readFileSync(".env.example", "utf8")).toContain("ZALTYKO_SEASON_FEES_ENABLED=false");
  });
});
