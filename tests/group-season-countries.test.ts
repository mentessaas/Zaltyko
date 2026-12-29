import { describe, expect, it } from "vitest";

import { firstAnswers } from "@/modules/group-season/domain/answers";
import { buildMacroSeason, levelOf, macroAnswersSchema, MEXICO_ALONE, MEXICO_GROUP, rhythmicOf, usualExercises, type MacroLevel } from "@/modules/group-season/domain/macro/answers";
import { whyNoProgramme } from "@/modules/group-season/domain/macro/countries";
import { COUNTRY_LEVELS, isNamed, programmesOf } from "@/modules/group-season/domain/macro/country-levels";
import { specOf } from "@/modules/group-season/domain/macro/programme";
import { MEXICO } from "@/modules/group-season/domain/macro/programme-mexico";

/** By hand, from pages 1 and 2 of the national competitive programme of the Mexican federation, 2025–2028. */
describe("the rhythmic programme of Mexico", () => {
  it("asks each class for what its document says", () => {
    expect(MEXICO.individual.map(({ name, db, cap, r, da, free }) => [name, db, cap ?? null, r, da, free ?? null])).toEqual([
      ["Clase V", 4, "0,40", 2, 6, { db: 5, r: 3 }],
      ["Clase IV", 5, "0,50", 2, 8, { db: 6, r: 3 }],
      ["Clase III", 6, "0,60", 3, 10, { db: 6, r: 3 }],
      ["Pre Junior", 6, null, 3, 12, null],
      ["Clase II", 6, null, 3, 12, null],
      ["Clase I-A", 6, null, 3, 12, null],
      ["Clase I-B", 8, null, 4, 15, null],
    ]);
    expect(MEXICO.conjunto.map(({ name, db, cap, de, dc, throws, r }) => [name, db, cap ?? null, de, dc?.join("-"), throws, r])).toEqual([
      ["Conjunto Infantil A", 5, "0,50", 2, "5-8", 1, 1],
      ["Conjunto Infantil B", 6, "0,60", 3, "6-8", 2, 1],
      ["Conjunto Juvenil", 6, null, 3, "6-10", 2, 1],
      ["Conjunto Mayor", 9, null, 4, "9-14", 3, 1],
    ]);
  });

  it("proposes nothing worth more than the class lets, nor more difficulties than it counts", () => {
    for (const who of [...MEXICO_ALONE, ...MEXICO_GROUP]) {
      const level = levelOf(who);
      const { category, kind } = rhythmicOf(who)!;
      const { reqs } = specOf(level, "DB");
      // The last figure of the number is the value, in tenths.
      const most = category.cap ? Number(category.cap.replace(",", ".")) : 9;
      for (const { skills: [id] } of reqs) expect(Number(level.propose![id!]!.slice(-1)) / 10, `${who} ${id}`).toBeLessThanOrEqual(most);
      expect(reqs).toHaveLength(kind === "conjunto" ? Math.min(4, category.db - category.de!) : Math.max(category.db, usualExercises(who).includes("libres") ? category.free!.db : 0));
      expect(new Set(reqs.map(({ code }) => code))).toEqual(new Set(["Salto", "Equilibrio", "Rotación"]));
      // At least so many of each kind, and as many as there have to be of all.
      if (kind === "conjunto") {
        const count = (code: string) => specOf(level, "CJ").reqs.filter((one) => one.code === code).length;
        expect([count("CC") + count("CR") + count("Lanz."), count("DE")], who).toEqual([category.dc![0], category.de]);
      }
    }
  });

  it("counts a risk with free hands only for who competes with them", () => {
    const risks = (who: MacroLevel, exercises: Parameters<typeof levelOf>[1]) => specOf(levelOf(who, exercises), "AP").reqs.filter(({ code }) => code === "R").map(({ skills }) => skills[0]);
    expect(risks("mxi2", ["libres", "cuerda"])).toEqual(["gk-rot", "gk-cuerda-1"]);
    expect(risks("mxi2", ["cuerda"])).toEqual(["gk-cuerda-1"]);
    expect(specOf(levelOf("mxi2", ["libres", "cuerda"]), "DB").gear).toContain("A manos libres, hasta 6");
    expect(specOf(levelOf("mxi2", ["cuerda"]), "DB").gear.join()).not.toMatch(/manos libres/);
    // In Clase V one rotation is enough, and one of the two risks has something of acrobatics.
    expect(risks("mxi1", ["pelota"])).toEqual(["gk-pelota-0"]);
    expect(specOf(levelOf("mxi1", ["pelota"]), "AP").gear.join()).toMatch(/preacrobático, y con una rotación vale 0,20/);
    expect(MEXICO.conjunto.map(({ metres }) => metres)).toEqual([4, 5, 6, 8]);
  });
});

describe("the levels of each country", () => {
  it("are names, ages and scores, never what is asked for", () => {
    for (const [country, programmes] of Object.entries(COUNTRY_LEVELS)) {
      for (const { title, levels, source } of programmes) {
        expect(source.href, title).toMatch(/^https?:\/\//);
        expect(new Set(levels.map(({ name }) => name)).size, title).toBe(levels.length);
        levels.reduce((before, { stage, name }) => (expect(stage, `${country} ${name}`).toBeGreaterThanOrEqual(before), stage), 0);
        for (const one of levels) expect(Object.keys(one).every((key) => ["name", "stage", "ages", "up", "least"].includes(key)), one.name).toBe(true);
      }
    }
    // USA Gymnastics lets no program look at its pages, and its documents are not linked one by one (ADR-0029).
    for (const { source, about } of COUNTRY_LEVELS.US!) {
      expect(source.href).toMatch(/^https:\/\/usagym\.org\//);
      expect(about).toContain("Zaltyko no está afiliado a USA Gymnastics");
    }
  });

  it("has the pyramid of Mexico for 2026 as its document gives it", () => {
    const [levels, xcel, men] = COUNTRY_LEVELS.MX!;
    expect(levels!.levels.map(({ ages }) => ages)).toEqual(["Desde 5 años", "Desde 5 años", "Desde 6 años", "Desde 7 años", "Desde 8 años", "Desde 8 años", "Desde 9 años", "Desde 10 años", "Desde 12 años", "Desde 14 años", "14 y 15 años", "Desde 16 años"]);
    expect(levels!.levels.map(({ least }) => least?.match(/\d+,\d+/g)?.join(" ") ?? null)).toEqual([null, null, "32,00 7,60", "32,00 7,60", "32,00 7,60", "32,00 7,60", "32,00 7,60", "33,00 7,60", "33,00 7,00", "33,00 7,00", null, null]);
    // It says «points», and not that they are to go up. And of Oro it gives two ages that do not agree.
    expect(levels!.levels.every(({ up }) => up === undefined)).toBe(true);
    expect(xcel!.levels.map(({ ages }) => ages?.match(/\d+/)?.[0] ?? null)).toEqual(["6", "6", null, "8", "9"]);
    expect(men!.levels.map(({ ages }) => ages?.match(/\d+/)?.[0])).toEqual(["4", "5", "6", "7", "8", "10", "12", "12", "14", "16"]);
  });

  it("says why there is none, and makes a season of any of them", () => {
    expect(whyNoProgramme("ES", ["gaf"])).toBeNull();
    expect(whyNoProgramme("MX", ["gr"])).toBeNull();
    expect(whyNoProgramme("MX", ["gaf"])).toMatch(/USA Gymnastics/);
    expect(whyNoProgramme("US", ["gr"])).toMatch(/USA Gymnastics/);
    expect(whyNoProgramme("AR", ["gr"])).toMatch(/Todavía no tenemos el programa de Argentina/);
    for (const country of ["MX", "US", "AR", "ES"]) {
      for (const sport of ["gam", "gr"] as const) {
        const draft = firstAnswers({ today: "2026-12-29", country, days: [1, 3, 5], minutes: 120, girls: 8, youngest: 10, sports: [sport] });
        const own = draft.who.startsWith("own-");
        expect(own, `${country} ${sport}`).toBe(whyNoProgramme(country, [sport]) !== null);
        if (own && country !== "AR") expect(isNamed(draft.own, sport, programmesOf(country, [sport]))).toBe(true);
        const { known: _known, wish: _wish, out: _out, more: _more, since: _since, ...macro } = draft;
        const answers = macroAnswersSchema.parse({ ...macro, main: "2027-05-15" });
        expect(buildMacroSeason(answers).plan.tracks.length, `${country} ${sport}`).toBeGreaterThan(5);
      }
    }
  });
});
