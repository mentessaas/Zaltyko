import { describe, expect, it } from "vitest";

import { presetsFor } from "@/modules/club-events/domain/category-presets";
import { amountOf, apparatusOf, CALL_HEADINGS, draw, isWhole, places, readScore, rotationOf, scoreText, teamPlaces, totalOf, withoutEmptyHeadings } from "@/modules/club-events/domain/competition";

const one = (id: string, categoryId = "a", team: string | null = null, clubId = "c1") => ({ id, categoryId, clubId, team });

describe("the draw", () => {
  it("numbers each category from one, without holes or repeats, and a group of rhythmic is one", () => {
    const entries = [one("1"), one("2"), one("3", "a", "Conjunto A"), one("4", "a", "conjunto a"), one("5", "a", "Conjunto A", "c2"), one("6", "b")];
    const drawn = draw(entries, "gr", () => 0);
    expect(drawn.get("3")).toBe(drawn.get("4"));
    expect(drawn.get("5")).not.toBe(drawn.get("3"));
    expect([...new Set(["1", "2", "3", "5"].map((id) => drawn.get(id)))].sort()).toEqual([1, 2, 3, 4]);
    expect(drawn.get("6")).toBe(1);
  });
  it("in artistic a team is only a sum: each of its gymnasts has her own number", () => {
    const team = [one("1", "a", "Equipo A"), one("2", "a", "Equipo A"), one("3", "a", "Equipo A")];
    expect([...draw(team, "gam", () => 0).values()].sort()).toEqual([1, 2, 3]);
    expect([...new Set(draw(team, "gr", () => 0).values())]).toEqual([1]);
    // A show has no discipline: whoever goes together, goes together.
    expect([...new Set(draw(team, null, () => 0).values())]).toEqual([1]);
  });
  it("in artistic they rotate in groups as even as can be, and nobody is left out", () => {
    const all = Array.from({ length: 10 }, (_, index) => rotationOf(index + 1, 10, 4));
    expect(all.map(({ group }) => group)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 4, 4]);
    expect(all.map(({ place }) => place)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 1, 2]);
    expect(rotationOf(2, 2, 4)).toEqual({ group: 2, place: 1 });
    expect(rotationOf(3, 5, 1)).toEqual({ group: 1, place: 3 });
    // Whoever comes in after the order was shown goes last, in the last group.
    expect([rotationOf(11, 10, 4), rotationOf(12, 10, 4)]).toEqual([{ group: 4, place: 3 }, { group: 4, place: 4 }]);
  });
  it("gives every order the same chance", () => {
    // Every answer that the chance can give for three: six orders, once each.
    const seen = [0, 1, 2].flatMap((first) => [0, 1].map((second) => {
      const picks = [first, second];
      const drawn = draw([one("1"), one("2"), one("3")], "gaf", () => picks.shift()!);
      return ["1", "2", "3"].map((id) => drawn.get(id)).join("");
    }));
    expect(new Set(seen).size).toBe(6);
  });
});

it("the headings that she left empty are not published", () => {
  expect(withoutEmptyHeadings("Horario previsto: de 9 a 14\nReglamento:\nPremios:\nMedallas para todas\nFotos y vídeos:")).toBe("Horario previsto: de 9 a 14\nPremios:\nMedallas para todas");
  expect(withoutEmptyHeadings(CALL_HEADINGS)).toBe("");
  expect(withoutEmptyHeadings("Lo que quiera:\n")).toBe("Lo que quiera:");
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

describe("the teams of artistic", () => {
  const member = (id: string, clubId: string, ...scores: (number | null)[]) => ({ id, categoryId: "a", clubId, team: "Equipo A", scores });
  it("add the best three of each apparatus, and fewer than three are not ranked", () => {
    const luna = [member("1", "luna", 10_000, 9_000), member("2", "luna", 11_000, 8_000), member("3", "luna", 9_500, 9_500), member("4", "luna", 2_000, 12_000)];
    const mar = [member("5", "mar", 10_000, 9_000), member("6", "mar", 10_000, 9_000), member("7", "mar", 10_000, null)];
    // Other competitions count other numbers: with two, both are ranked.
    expect(teamPlaces([...luna, ...mar], 2).map(({ clubId, place }) => [clubId, place])).toEqual([["luna", 1], ["mar", 2]]);
    expect(teamPlaces([...luna, ...mar])).toEqual([expect.objectContaining({ clubId: "luna", total: 10_000 + 11_000 + 9_500 + 9_000 + 9_500 + 12_000, place: 1 })]);
  });
});

describe("what a club pays", () => {
  const alone = (categoryId = "a") => ({ categoryId, team: null });
  const group = (categoryId = "a", team = "Conjunto A") => ({ categoryId, team });
  it("in rhythmic each group its own price, once, and in artistic each gymnast", () => {
    const entries = [alone(), group(), group(), group(), group("b"), group("a", "conjunto a")];
    expect(amountOf(entries, { discipline: "gr", priceCents: 1500, teamPriceCents: 4000 })).toBe(1500 + 2 * 4000);
    expect(amountOf(entries, { discipline: "gr", priceCents: 1500, teamPriceCents: null })).toBe(6 * 1500);
    expect(amountOf(entries, { discipline: "gaf", priceCents: 1500, teamPriceCents: 4000 })).toBe(6 * 1500);
    expect(amountOf(entries, { discipline: "gr", priceCents: null, teamPriceCents: 4000 })).toBe(2 * 4000);
  });
});

describe("what each country calls things", () => {
  it("the apparatus have the words of the country, in Olympic order", () => {
    expect(apparatusOf("gaf", "ES")).toEqual(["Salto", "Paralelas", "Barra", "Suelo"]);
    expect(apparatusOf("gaf", "MX")).not.toEqual(apparatusOf("gaf", "ES"));
    expect(apparatusOf("gam", "MX")).toHaveLength(6);
    expect(apparatusOf("gr", "MX")).toEqual(apparatusOf("gr", "ES"));
    expect(apparatusOf("gr", "FR")).toEqual(apparatusOf("gr", "ES"));
  });
  it("the lists of Spain bring years and routines, only for the season that was read", () => {
    const rhythmic = presetsFor("ES", "gr", "2027-03-13");
    const national = rhythmic.find(({ label }) => label === "Campeonato de España Individual")!;
    expect(national.categories.find(({ name }) => name === "Alevín")).toEqual({ name: "Alevín", bornFrom: 2016, bornTo: 2017, programme: ["Manos libres", "Pelota", "Mazas"] });
    const groups = rhythmic.find(({ label }) => label === "Campeonato de España de Conjuntos")!;
    // Hoops and ribbons in one routine: it is one score.
    expect(groups.categories.find(({ name }) => name === "Sénior")!.programme).toEqual(["3 aros y 2 cintas"]);
    expect(presetsFor("ES", "gaf", "2027-03-13").at(-1)!.categories).toHaveLength(10);
    expect(presetsFor("ES", "gam", "2027-03-13")[0]!.categories[0]!.programme).toHaveLength(6);
    for (const [country, discipline, day] of [["ES", "gr", "2028-03-13"], ["FR", "gr", "2027-03-13"], ["ES", null, "2027-03-13"]] as const) expect(presetsFor(country, discipline, day)).toEqual([]);
  });
});
