import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildMacroSeason, macroAnswersSchema, MEN_LEVELS, withPick, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { choicesFor } from "@/modules/group-season/domain/macro/code";
import men from "@/modules/group-season/domain/macro/code-elements-men.json";
import { macroDay } from "@/modules/group-season/domain/macro/day";
import { dScore } from "@/modules/group-season/domain/macro/macro";
import { sessionsOf } from "@/modules/group-season/domain/macro/micro";
import { appsOf, SKILL, specOf } from "@/modules/group-season/domain/macro/programme";
import { RFEG_GAM, RUNS } from "@/modules/group-season/domain/macro/programme-men";
import { macroHeadline, macroNotes, notYetAt } from "@/modules/group-season/domain/macro/words";

const HOURS = [
  { days: [2, 4, 6], minutes: 120, youngest: 8 },
  { days: [1, 2, 4, 5], minutes: 120, youngest: 10 },
  { days: [1, 2, 4, 5], minutes: 150, youngest: 12 },
  { days: [1, 2, 3, 4, 5], minutes: 150, youngest: 14 },
  { days: [1, 2, 3, 4, 5], minutes: 180, youngest: 16 },
];
const group = (i: number, change: Partial<MacroAnswers> = {}): MacroAnswers =>
  macroAnswersSchema.parse({
    who: MEN_LEVELS[i],
    programme: "rfeg-2027",
    from: "2026-09-07",
    to: "2027-07-31",
    main: "2027-07-15",
    name: "Nacional Base",
    meets: [{ date: "2027-02-20", name: "Control de club" }, { date: "2027-05-07", name: "Autonómico" }],
    off: [
      { from: "2026-12-23", to: "2027-01-07", name: "Navidad" },
      { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" },
    ],
    girls: 6,
    picks: {},
    controls: [],
    past: [],
    ...HOURS[i],
    ...change,
  });

describe("the programme of men's artistic of the RFEG", () => {
  it("is of the same document, pages and levels as the official template of the club", () => {
    const official = JSON.parse(readFileSync("src/modules/skill-levels/data/federation/rfeg-2027/gam.json", "utf8")) as { sourceUrl: string; levels: Array<{ name: string; page: number }> };
    expect(official.sourceUrl).toContain("GAM_PROGRAMA-TECNICO-NIVELES_2027.pdf");
    expect(RFEG_GAM.map(({ name, page }) => [name.replace(" masculina", ""), page])).toEqual(official.levels.map(({ name, page }) => [name, page]));
  });

  it("asks for the six apparatus, four sections of one point and one vault, and every skill it names is there", () => {
    const loop = (id: string, path: string[] = []): boolean => path.includes(id) || (SKILL[id]!.after ?? []).some((one) => loop(one, [...path, id]));
    for (const level of RFEG_GAM) {
      expect(appsOf(level)).toEqual(["FX", "PH", "SR", "VT", "PB", "HB"]);
      for (const app of appsOf(level)) {
        const { reqs, bonus, each } = specOf(level, app);
        if (app !== "VT") expect([app, reqs.map(({ code }) => code), each]).toEqual([app, ["S1", "S2", "S3", "S4"], 1]);
        for (const id of [...reqs.flatMap(({ skills }) => skills), ...bonus.flatMap((one) => one.id ?? [])]) {
          expect(SKILL[id], `${level.id} ${id}`).toBeDefined();
          expect(loop(id), id).toBe(false);
          if (SKILL[id]!.pick) expect(choicesFor(id, level).map(({ fig }) => fig), id).toContain(level.propose?.[id] ?? SKILL[id]!.fig);
        }
      }
      // Coming down is always something that is learnt.
      for (const app of ["SR", "PB", "HB"] as const) expect(specOf(level, app).reqs[3]!.skills.some((id) => SKILL[id]!.out), `${level.id} ${app}`).toBe(true);
    }
    for (const id of RUNS.flat()) expect(SKILL[id], id).toBeDefined();
  });

  it("chooses the vaults of the library, with their number, value and name", () => {
    const library = JSON.parse(readFileSync("src/modules/element-library/data/fig-mag-2025-2028/vault.json", "utf8")) as { elements: Array<{ figReference: string; valuePoints: number; shortName: string }> };
    expect(men.vault_men.map(([fig, , value, name]) => [fig, value, name])).toEqual(library.elements.map((one) => [one.figReference, one.valuePoints.toFixed(2).replace(".", ","), one.shortName]));
  });
});

describe("the macrocycle of a men's group", () => {
  it.each(MEN_LEVELS.map((who, i) => [who, i] as const))("brings what %s asks for by the national championship", (_, i) => {
    const { plan } = buildMacroSeason(group(i));
    expect(plan.tracks.filter(({ late }) => late).map(({ id }) => id)).toEqual([]);
    // Four points on each apparatus, and the vault: five with the salto, or what the Code gives.
    expect(appsOf(plan.input.level).map((app) => dScore(plan, app).points)).toEqual(i < 2 ? [4, 4, 4, expect.any(Number), 4, 4] : [4, 4, 4, null, 4, 4]);
    const live = plan.weeks.filter(({ dates }) => dates.length > 1);
    for (const week of live) {
      const sessions = sessionsOf(plan, week.n);
      // Never the floor, the vault and the pommel horse on the same day, which is what the wrists ask for.
      for (const { date, eve, rehearsal, blocks } of sessions) {
        const apps = blocks.map(({ app }) => app);
        if (!eve && !rehearsal) expect(["FX", "VT", "PH"].every((app) => apps.includes(app as "FX")), `${date} ${apps.join()}`).toBe(false);
        // Four circles in a row have the one, the two and the three inside: they are not drilled again on their own.
        const circles = blocks.flatMap(({ work }) => work.filter(({ phase }) => phase !== "aprendizaje" && phase !== "perfeccionamiento").flatMap(({ ids }) => ids.filter((id) => RUNS[0]!.includes(id))));
        expect(new Set(circles).size, `${date} ${circles.join()}`).toBeLessThanOrEqual(1);
        expect(blocks.every(({ work }) => work.every(({ names }) => names.every(Boolean)))).toBe(true);
      }
    }
    // There is no dance in men's.
    expect(live.every(({ n }) => sessionsOf(plan, n).every(({ rehearsal, art }) => rehearsal || art === 0))).toBe(true);
  });

  it("competes with the dismount they have while the new one is not there", () => {
    const season = buildMacroSeason(group(1, { from: "2027-04-05", meets: [], off: [] }));
    const last = season.plan.weeks.filter(({ dates, n }) => dates.length && n < season.plan.main).at(-1)!;
    const rings = sessionsOf(season.plan, last.n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "SR"));
    expect(rings.flatMap(({ without }) => without)).toContain("Salida de mortal atrás en plancha");
    expect(rings.flatMap(({ work }) => work.flatMap(({ names }) => names)).some((name) => /^Salida (por detrás|de mortal atrás agrupado)/.test(name))).toBe(true);
  });

  it("says what is lost, and when they are already too old for the level", () => {
    const season = buildMacroSeason(group(1, { from: "2027-04-05", meets: [], off: [], youngest: 13 }));
    expect(macroHeadline(season, "2027-04-06")).toMatch(/^Base 2 masculina: \d+ de 21 requisitos a tiempo$/);
    const notes = macroNotes(season).join(" ");
    expect(notes).toContain("Sin ellos se pierde el punto de su sección");
    expect(notes).toContain("En Base 2 masculina se compite hasta los 11 años que se cumplen ese año, y el más pequeño tiene 13. Por edad les toca Base 3 masculina.");
    expect(macroNotes(buildMacroSeason(group(0))).join(" ")).not.toContain("se compite hasta");
  });

  it("goes to the plan of the class with its six apparatus and its physical part", () => {
    const answers = group(2);
    const { plan } = macroDay(answers, "2027-01-14", 150)!;
    const kinds = plan.blocks.map(({ kind }) => kind);
    expect(kinds).toEqual(expect.arrayContaining(["warmup", "technique", "conditioning", "flexibility"]));
    expect(kinds).not.toContain("choreography");
    const apparatus = new Set(["2027-01-14", "2027-01-15"].flatMap((date) => macroDay(answers, date, 150)!.plan.blocks.flatMap((block) => block.apparatus ?? [])));
    expect([...apparatus].sort()).toEqual(["floor", "high_bar", "parallel_bars", "pommel_horse", "rings", "vault"]);
    expect(plan.blocks.filter(({ apparatus: one }) => one).every(({ discipline }) => discipline === "gam")).toBe(true);
  });

  it("goes up its ladders: nothing turns over from a bar before the trampoline, and no salto dismount for who is eight", () => {
    const first = buildMacroSeason(group(0)).plan;
    // The first level: what goes before, and the day of the salto is hers to say.
    expect(first.tracks.some(({ id }) => id === "msr-mortal" || id === "mhb-mortal")).toBe(false);
    expect(first.tracks.some(({ id }) => id === "mfx-cama")).toBe(true);
    for (const id of ["msr-mortal", "mhb-mortal", "mpb-mortal", "mfx-mortal-at"]) expect(SKILL[id]!.after, id).toContain("mfx-cama");
    for (const id of ["msr-doble-foso", "mhb-doble"]) expect(SKILL[id]!.after, id).toContain("mfx-cama-doble");
    expect(SKILL["msr-doble"]!.after).toEqual(["msr-doble-foso"]);
    expect([SKILL["mvt-mortal-ext"]!.after, SKILL["mvt-mortal-carp"]!.after, SKILL["mfx-pirueta"]!.after]).toEqual([["mvt-mortal-carp"], ["mvt-mortal-ag"], ["mfx-media-pirueta"]]);
    expect(SKILL["mvt-fig2"]!.after).toContain("mvt-lateral");
    // With their usual hours, the second level and the ones above have nothing asked for left out but the longest run on the horse.
    for (const i of [1, 2, 3, 4]) expect(buildMacroSeason(group(i)).plan.tracks.filter(({ late }) => late).map(({ id }) => id).filter((id) => !id.startsWith("mph-")), `Base ${i + 1}`).toEqual([]);
  });

  it("competes with the vault that they have, and lands few doubles", () => {
    const { plan } = buildMacroSeason(group(1));
    const n = plan.weeks.findIndex(({ meets }) => meets.some(({ name }) => name === "Control de club"));
    const vaults = sessionsOf(plan, n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "VT").flatMap(({ work }) => work.flatMap(({ ids }) => ids)));
    expect(plan.tracks.find(({ id }) => id === "mvt-paloma")!.state[n]).not.toBe("listo");
    expect(vaults.length).toBeGreaterThan(0);
    expect(vaults).not.toContain("mvt-paloma");
    const last = buildMacroSeason(group(4)).plan;
    for (const week of last.weeks.filter(({ dates }) => dates.length)) {
      for (const { blocks, date } of sessionsOf(last, week.n)) {
        for (const { ids, sets, reps } of blocks.flatMap(({ work }) => work)) if (ids.includes("msr-doble")) expect(sets * reps, date).toBeLessThanOrEqual(6);
      }
    }
  });

  it("does not start a step towards something that will not be there", () => {
    const { plan } = buildMacroSeason(group(2));
    const states = (id: string) => new Set(plan.tracks.find((one) => one.id === id)!.state);
    expect(states("mhb-molino")).toEqual(new Set(["espera"]));
    // It is only the way to the change from the giants.
    expect(states("mhb-cambio")).toEqual(new Set(["espera"]));
    expect(states("mfx-cama-doble")).toEqual(new Set(["espera"]));
  });

  it("says before a competition what is not there yet, and how not to lose the whole section", () => {
    const { plan } = buildMacroSeason(group(2, { meets: [{ date: "2027-02-20", name: "Control" }] }));
    const n = plan.weeks.findIndex(({ meets }) => meets.some(({ name }) => name === "Control"));
    expect(notYetAt(plan, n)).toMatch(/^Para ese día aún no están: .*Caballo con arcos, S\d.*\. Presenta la sección con lo que ya les sale/);
    expect(notYetAt(plan, plan.main)).toBe(plan.tracks.some(({ late }) => late) ? expect.any(String) : null);
  });

  it("starts another vault from its own mark", () => {
    const answers = withPick(group(3), "mvt-fig2", "207", "2027-01-13");
    expect(answers.picks).toEqual({ "mvt-fig2": "207" });
    expect(buildMacroSeason(answers).plan.tracks.find(({ id }) => id === "mvt-fig2")).toMatchObject({ fig: "207", value: "2,00", said: "Paloma mortal agrupado" });
    // One of women's is not one of theirs.
    expect(macroAnswersSchema.parse({ ...group(3), picks: { "mvt-fig2": "1.21" } }).picks).toEqual({});
  });
});
