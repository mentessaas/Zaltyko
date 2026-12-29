import { describe, expect, it } from "vitest";

import { firstAnswers } from "@/modules/group-season/domain/answers";
import { buildMacroSeason, isOurs, macroAnswersSchema, writtenOf } from "@/modules/group-season/domain/macro/answers";
import { isNamed, programmesOf } from "@/modules/group-season/domain/macro/country-levels";
import { whyNoProgramme } from "@/modules/group-season/domain/macro/countries";
import { FIG_MANUAL, FIG_YOUNGEST, figClassAt, figClasses } from "@/modules/group-season/domain/macro/fig-classes";
import { ownLevel, placeOf, startingAsks, writtenApps, writtenFor } from "@/modules/group-season/domain/macro/own";
import { SKILL, specOf } from "@/modules/group-season/domain/macro/programme";
import { APP_WORDS, appWord, macroNotes } from "@/modules/group-season/domain/macro/words";
import { apparatusOf } from "@/modules/club-events/domain/competition";

/** Read by hand in the three manuals of the age group programme of the FIG, edition 1, 2021. */
describe("the classes of the International Federation", () => {
  it("have the ages and the pages of its manuals", () => {
    expect(figClasses("gaf").map(({ id, from, page }) => [id, from, page])).toEqual([["P1", 7, 35], ["P2", 9, 47], ["P3", 9, 28], ["P4", 12, 29], ["HP3", 11, 30], ["HP4", 13, 31]]);
    expect(figClasses("gam").map(({ id, from, page }) => [id, from, page])).toEqual([["P1", 8, 34], ["P2", 10, 44], ["P3", 10, 28], ["P4", 13, 29], ["HP3", 12, 30], ["HP4", 14, 31]]);
    expect(figClasses("gr").map(({ id, from }) => [id, from])).toEqual([["HP2", 9], ["HP3", 11], ["HP4", 13]]);
    expect(figClasses("gr", true).map(({ id, from }) => [id, from])).toEqual([["P1", 7], ["P2", 9], ["HP3", 11], ["HP4", 13]]);
    expect(FIG_YOUNGEST).toEqual({ gaf: 7, gam: 8, gr: 7 });
  });

  it("say something of every apparatus that a club writes, and are the guide of its level", () => {
    for (const sport of ["gaf", "gam", "gr"] as const) {
      for (const five of sport === "gr" ? [false, true] : [false]) {
        for (let stage = 0; stage < 10; stage += 1) {
          const { id, asks, both } = figClassAt(sport, stage, five);
          const level = ownLevel(sport, { name: "Nivel 7", stage, five }, startingAsks(sport, stage, five), ["aro"]);
          for (const app of writtenApps(sport)) expect(specOf(level, app).guide, `${sport} ${stage} ${app}`).toBe(`En su clase ${id}, la FIG pide ${asks[app]}.${both ? " Hay, además, un ejercicio obligatorio." : ""}`);
          expect(Boolean(both), `${sport} ${id}`).toBe(sport !== "gr" && id.startsWith("HP"));
          if (sport === "gr") expect(specOf(level, "EJ").guide).toMatch(/pasos de danza/);
          if (five) expect(specOf(level, "CJ").guide).toMatch(/colaboraciones/);
        }
      }
    }
    // Alone, two of each group; the five at once, one of each, and four in the last class.
    for (let stage = 0; stage < 10; stage += 1) {
      const groups = (five: boolean) => startingAsks("gr", stage, five).map((id) => id.split(":")[2]![0]).join("");
      expect([groups(false), groups(true)]).toEqual(["112233", stage < 6 ? "123" : "1123"]);
    }
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((stage) => figClassAt("gaf", stage).id)).toEqual(["P1", "P1", "P2", "P2", "P3", "P3", "P4", "P4", "HP3", "HP4"]);
  });

  /** What each class asks for, looked for by its name in the list with which a level like it begins. */
  it("are covered by the lists, requirement by requirement", () => {
    const has = (sport: "gaf" | "gam", stage: number, app: string, what: RegExp, times = 1) => {
      const names = startingAsks(sport, stage).filter((id) => placeOf(id, sport) === app).map((id) => SKILL[id]!.name);
      expect(names.filter((name) => what.test(name)).length, `${sport} ${stage} ${app} ${what}: ${names.join(", ")}`).toBeGreaterThanOrEqual(times);
    };
    const DANCE = /salto|zancada|sissone|serie de danza|gato|lobo|fouetté/i;
    const DOWN = /salida|poltrón|flyaway|mortal|a caer de pie|en el extremo|wende|de salida/i;
    // P1 and P2, that are compulsory exercises on one bar.
    has("gaf", 1, "UB", /subir/i); has("gaf", 1, "UB", /impulso atrás a la horizontal/i); has("gaf", 1, "UB", /vuelta atrás al apoyo/i); has("gaf", 1, "UB", /vuelos/i);
    has("gaf", 3, "VT", /paloma/i); has("gaf", 3, "UB", /kippe/i); has("gaf", 3, "UB", /vuelta atrás al apoyo/i); has("gaf", 3, "BB", /zancada/i); has("gaf", 3, "BB", /rueda/i); has("gaf", 3, "FX", /360/); has("gaf", 3, "FX", /paloma/i); has("gaf", 3, "FX", /flic/i);
    has("gam", 1, "PH", /molinos/i); has("gam", 1, "SR", /vela/i); has("gam", 1, "SR", /vuelos/i); has("gam", 1, "PB", /ángulo/i); has("gam", 1, "HB", /vuelta atrás al apoyo/i); has("gam", 1, "FX", /spagat/i);
    has("gam", 3, "VT", /paloma/i); has("gam", 3, "HB", /kippe/i); has("gam", 3, "HB", /½ giro/); has("gam", 3, "SR", /dislocación adelante/i); has("gam", 3, "FX", /balanza/i); has("gam", 3, "FX", /flic/i);
    for (const stage of [4, 5, 6, 7, 8, 9]) {
      has("gaf", stage, "UB", /banda|balanceo y vuelo a la alta|ray/i); has("gaf", stage, "UB", DOWN);
      has("gaf", stage, "BB", DANCE, 2); has("gaf", stage, "BB", /giro/i); has("gaf", stage, "BB", /rueda|arco|flic/i); has("gaf", stage, "BB", DOWN);
      has("gaf", stage, "FX", DANCE, 2); has("gaf", stage, "FX", /mortal/i);
      has("gam", stage, "FX", /mortal(es)? adelante|paloma/i); has("gam", stage, "FX", /mortal atrás|pirueta/i); has("gam", stage, "FX", /molino|quinta|balanza|pino|olímpico/i);
      has("gam", stage, "PH", /molino/i); has("gam", stage, "PH", /tijera/i); has("gam", stage, "PH", DOWN);
      has("gam", stage, "SR", /ángulo|plancha|pino/i); has("gam", stage, "SR", /dislocación|subida|vuelo/i); has("gam", stage, "SR", DOWN);
      has("gam", stage, "PB", DOWN); has("gam", stage, "PB", /kippe larga|moy|felga/i); has("gam", stage, "PB", /balanceo atrás|pino/i);
      has("gam", stage, "HB", /kippe|molino/i); has("gam", stage, "HB", DOWN);
    }
    for (const stage of [4, 5]) has("gaf", stage, "UB", /kippe/i);
    has("gam", 7, "PB", /pino, 2 s/i);
    has("gaf", 8, "UB", /stalder|quinta/i); has("gaf", 8, "FX", /mortal adelante/i); has("gaf", 8, "FX", /mortal atrás/i);
    has("gaf", 8, "BB", /flic/i); has("gaf", 9, "BB", /flic/i, 2);
    // The half turn of the long swing, a circle on the same bar, and two circles on one pommel.
    for (const stage of [6, 7, 8, 9]) has("gaf", stage, "UB", /medio giro/i);
    for (const stage of [4, 5]) has("gaf", stage, "UB", /vuelos amplios|vuelo adelante/i);
    for (const stage of [6, 7, 8]) has("gaf", stage, "UB", /quinta/i);
    has("gaf", 9, "UB", /vuelta libre/i);
    for (const stage of [8, 9]) has("gam", stage, "PH", /en un arco/i);
    for (const stage of [6, 7, 8, 9]) has("gam", stage, "SR", /plancha/i);
    for (const stage of [8, 9]) has("gam", stage, "SR", /fuerza al pino/i);
  });
});

describe("the names of the apparatus", () => {
  it("are the ones of the events between clubs in Mexico, and the ones of Spain where nothing else is known", () => {
    const names = (apps: ReadonlyArray<keyof typeof APP_WORDS>) => apps.map((app) => appWord(app, "MX"));
    expect(names(["VT", "UB", "BB", "FX"])).toEqual(apparatusOf("gaf", "MX"));
    expect(names(["FX", "PH", "SR", "VT", "PB", "HB"])).toEqual(apparatusOf("gam", "MX"));
    for (const country of ["ES", "US", "constructor", null, undefined]) expect(appWord("BB", country)).toBe("Barra");
  });
});

describe("a club whose programme is not here", () => {
  it.each(["AR", "CO", "CL", "FR", "JP"])("chooses among the classes of the FIG (%s)", (country) => {
    for (const sport of ["gaf", "gam", "gr"] as const) {
      const programmes = programmesOf(country, [sport]);
      expect(programmes).toHaveLength(sport === "gr" ? 2 : 1);
      expect(programmes.every(({ source }) => source.href === FIG_MANUAL[sport])).toBe(true);
      expect(whyNoProgramme(country, [sport])).not.toMatch(/tú|Mientras/);
    }
    const draft = firstAnswers({ today: "2026-12-29", country, days: [1, 3, 5], minutes: 120, girls: 8, youngest: 10, sports: ["gam"] });
    expect(draft).toMatchObject({ who: "own-gam", own: { name: "Clase P1", stage: 1, five: false }, asks: startingAsks("gam", 1) });
    expect(isNamed(draft.own, "gam", programmesOf(country, ["gam"]))).toBe(true);
  });
  it("and the ones of Spain, or of nowhere, do not see them", () => {
    expect(programmesOf("ES", ["gaf", "gam", "gr"])).toEqual([]);
    expect(programmesOf(null, ["gaf", "gam", "gr"])).toEqual([]);
    expect(programmesOf("US", ["gaf"]).every(({ title }) => !/FIG/.test(title))).toBe(true);
  });
});

describe("a list that the club has made its own", () => {
  const own = { name: "Nivel 7", stage: 5, five: false };
  const ours = startingAsks("gaf", 5);
  const theirs = [...ours.filter((id) => id !== "imp-45"), "gaf:BB:3.201"];
  const saved = (asks: readonly string[], more: object = {}) => ({ who: "own-gaf", own, asks, ...more });

  it("is offered to the next group of the same level, and only when it was changed", () => {
    expect(isOurs("gaf", own, [...ours].reverse())).toBe(true);
    expect(writtenOf("Nivel 7 tarde", saved(ours))).toBeNull();
    const list = writtenOf("Nivel 7 tarde", saved([...theirs, "gam:FX:I.80", "nada"]))!;
    expect(list).toEqual({ group: "Nivel 7 tarde", sport: "gaf", own, asks: theirs });
    expect(writtenFor("gaf", own, [list])?.asks).toEqual(theirs);
    for (const other of [{ ...own, name: "Nivel 8" }, { ...own, stage: 6 }, { ...own, five: true }]) expect(writtenFor("gaf", other, [list])).toBeUndefined();
    expect(writtenFor("gam", own, [list])).toBeUndefined();
    for (const broken of [null, {}, saved([]), saved(theirs, { who: "base1" }), saved(theirs, { own: null }), saved(theirs, { own: { ...own, stage: 99 } })]) expect(writtenOf("X", broken)).toBeNull();
  });

  it("is what the first season of another group begins with", () => {
    const first = { name: "Nivel 3", stage: 0, five: false };
    const asks = ["f-vad", ...startingAsks("gam", 0).filter((id) => id !== "f-vad" && id !== "f-pino")];
    const draft = firstAnswers({ today: "2026-12-29", country: "US", days: [1, 3], minutes: 90, girls: 8, youngest: 9, sports: ["gam"], written: [{ group: "Otro", sport: "gam", own: first, asks }] });
    expect(draft).toMatchObject({ own: first, asks });
  });

  it("warns when they are younger than the FIG recommends to compete", () => {
    const notes = (youngest: number) =>
      macroNotes(
        buildMacroSeason(
          macroAnswersSchema.parse({
            who: "own-gaf", programme: "rfeg-2027", from: "2026-08-24", to: "2027-05-28", main: "2027-05-08", name: "State", meets: [], off: [], days: [2, 4], minutes: 90, girls: 8, youngest, picks: {},
            own: { name: "Nivel 1", stage: 0, five: false }, asks: startingAsks("gaf", 0), exercises: [], controls: [], past: [],
          })
        )
      ).join();
    expect(notes(5)).toContain("La Federación Internacional recomienda no competir antes de los 7 años, y la más pequeña tiene 5.");
    expect(notes(7)).not.toMatch(/recomienda no competir/);
  });
});
