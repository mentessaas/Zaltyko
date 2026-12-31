import { describe, expect, it } from "vitest";

import { linesOf } from "@/modules/extra-charges/domain/extra-charge";
import { withPercents } from "@/modules/season-fees/domain/season-fee";
import { isSisterDiscountEnabled, SISTER_DISCOUNT_FLAG } from "@/modules/sister-discount/config";
import { less, parsePercent, percentsOf, percentText, sisterRuleSchema, TO_BEGIN } from "@/modules/sister-discount/domain/sister-discount";

const HOME = "a0000000-0000-4000-8000-000000000001";
const girl = (athleteId: string, cents: number, name = athleteId) => ({ athleteId, name, cents });
const off = (sisters: ReturnType<typeof girl>[], rule = TO_BEGIN) => Object.fromEntries(percentsOf(HOME, sisters, rule));

describe("less for the sisters", () => {
  it("is off by default and with the old screens", () => {
    expect(isSisterDiscountEnabled({})).toBe(false);
    expect(isSisterDiscountEnabled({ [SISTER_DISCOUNT_FLAG]: "true" })).toBe(false);
    expect(isSisterDiscountEnabled({ [SISTER_DISCOUNT_FLAG]: "true", ZALTYKO_NEW_UI_ENABLED: "true" })).toBe(true);
  });

  it("leaves the dearest fee whole, and says who is second always the same way", () => {
    expect(off([girl("b", 5_000), girl("a", 7_500), girl("c", 4_000), girl("d", 3_000)])).toEqual({ b: 10, c: 20, d: 20 });
    expect(off([girl("2", 5_000, "Bea"), girl("1", 5_000, "Ana")])).toEqual({ "2": 10 });
    expect(off([girl("2", 5_000, "Ana"), girl("1", 5_000, "Ana")])).toEqual({ "2": 10 });
  });

  it("gives it to every one where the club says so, by how many they are", () => {
    const all = { ...TO_BEGIN, who: "all" as const };
    expect(off([girl("a", 7_500), girl("b", 5_000)], all)).toEqual({ a: 10, b: 10 });
    expect(off([girl("a", 7_500), girl("b", 5_000), girl("c", 1)], all)).toEqual({ a: 20, b: 20, c: 20 });
  });

  it("gives nothing to one alone, to a home taken out nor without a rule", () => {
    expect(off([girl("a", 7_500)])).toEqual({});
    expect(off([girl("a", 7_500), girl("b", 5_000)], { ...TO_BEGIN, except: [HOME] })).toEqual({});
    expect(percentsOf(HOME.toUpperCase(), [girl("a", 7_500), girl("b", 5_000)], { ...TO_BEGIN, except: [HOME] }).size).toBe(0);
    expect(percentsOf(HOME, [girl("a", 7_500), girl("b", 5_000)], null).size).toBe(0);
  });

  it("counts to the cent and never charges nothing", () => {
    expect([less(5_050, 10), less(3_333, 7.5), less(4_800, undefined), less(1, 99), less(100, 99)]).toEqual([4_545, 3_083, 4_800, 1, 1]);
  });

  it("reads a percentage as people write it", () => {
    expect(["10", "7,5", "7.5", " 12 % ", "99"].map(parsePercent)).toEqual([10, 7.5, 7.5, 12, 99]);
    expect(["", "0", "0,0", "100", "-5", "diez", "7,55", "1e1", "5 5"].map(parsePercent)).toEqual(Array(9).fill(null));
    expect([percentText(7.5), percentText(10)]).toEqual(["7,5", "10"]);
  });

  it("does not take from the browser what no club may put", () => {
    expect(sisterRuleSchema.safeParse(TO_BEGIN).success).toBe(true);
    for (const wrong of [{ second: 0 }, { second: 100 }, { third: -1 }, { second: 7.55 }, { third: Number.NaN }, { who: "some" }, { except: ["x"] }, { more: 1 }])
      expect(sisterRuleSchema.safeParse({ ...TO_BEGIN, ...wrong }).success).toBe(false);
    // Every tenth is one decimal, also those that a computer writes badly.
    for (let tenth = 1; tenth <= 990; tenth += 1) expect(sisterRuleSchema.safeParse({ ...TO_BEGIN, second: tenth / 10 }).success).toBe(true);
  });

  it("goes in the enrolment and in nothing else that is charged", () => {
    const girls = [{ athleteId: "a", since: null }, { athleteId: "b", since: null, percentOff: 10 }];
    const draft = { cents: 3_000, returningCents: null };
    expect(linesOf(girls, { ...draft, kind: "enrolment" }, "2026-09-10").map(({ cents }) => cents)).toEqual([3_000, 2_700]);
    expect(linesOf(girls, { ...draft, kind: "other" }, "2026-09-10").map(({ cents }) => cents)).toEqual([3_000, 3_000]);
  });

  it("puts apart in an instalment whoever pays another price", () => {
    const due = [{ at: 0, cents: 24_300, dueOn: "2026-10-15", athleteIds: ["a", "b", "c"] }] as never;
    expect(withPercents(due, new Map([["b", 10]]))).toEqual([{ at: 0, cents: 24_300, dueOn: "2026-10-15", athleteIds: ["a", "c"] }, { at: 0, cents: 21_870, dueOn: "2026-10-15", athleteIds: ["b"] }]);
  });
});
