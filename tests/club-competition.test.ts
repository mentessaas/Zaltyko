import { describe, expect, it } from "vitest";

import { draw, isWhole, places, readScore, scoreText, totalOf } from "@/modules/club-events/domain/competition";

const one = (id: string, categoryId = "a", team: string | null = null, clubId = "c1") => ({ id, categoryId, clubId, team });

describe("the draw", () => {
  it("numbers each category from one, without holes or repeats, and a team is one", () => {
    const entries = [one("1"), one("2"), one("3", "a", "Conjunto A"), one("4", "a", "conjunto a"), one("5", "a", "Conjunto A", "c2"), one("6", "b")];
    const drawn = draw(entries, () => 0);
    expect(drawn.get("3")).toBe(drawn.get("4"));
    expect(drawn.get("5")).not.toBe(drawn.get("3"));
    expect([...new Set(["1", "2", "3", "5"].map((id) => drawn.get(id)))].sort()).toEqual([1, 2, 3, 4]);
    expect(drawn.get("6")).toBe(1);
  });
  it("gives every order the same chance", () => {
    // Every answer that the chance can give for three: six orders, once each.
    const seen = [0, 1, 2].flatMap((first) => [0, 1].map((second) => {
      const picks = [first, second];
      const drawn = draw([one("1"), one("2"), one("3")], () => picks.shift()!);
      return ["1", "2", "3"].map((id) => drawn.get(id)).join("");
    }));
    expect(new Set(seen).size).toBe(6);
  });
});

describe("the results", () => {
  const unit = (id: string, ...scores: (number | null)[]) => ({ unit: id, scores });
  it("add up, share the place when they are equal and skip the next one", () => {
    const all = [unit("a", 12_000, 11_500), unit("b", 11_500, 12_000), unit("c", 10_000, 10_000), unit("d", 13_000, null)];
    expect(all.map(totalOf)).toEqual([23_500, 23_500, 20_000, 13_000]);
    // The one that lacks a score has no place, and takes none from the others.
    expect(Object.fromEntries(places(all))).toEqual({ a: 1, b: 1, c: 3 });
    expect(isWhole(unit("e"))).toBe(false);
    expect(totalOf(unit("e", null))).toBeNull();
  });
  it("reads what is typed in any of the usual ways and refuses the rest", () => {
    expect(["12,35", "12.350", " 9 ", "0", "100"].map(readScore)).toEqual([12_350, 12_350, 9_000, 0, 100_000]);
    expect(readScore("  ")).toBeNull();
    for (const wrong of ["12,3456", "-1", "1e3", "doce", "12,3,4", "1234"]) expect(readScore(wrong), wrong).toBeNaN();
    expect([12_350, 9_000, 7, 0].map(scoreText)).toEqual(["12,350", "9,000", "0,007", "0,000"]);
  });
});
