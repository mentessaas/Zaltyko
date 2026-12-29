import { describe, expect, it } from "vitest";

import { buildMacroSeason, macroAnswersFrom, macroAnswersSchema, OWN_LEVELS, sportOfWho, withAsk, withMark, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { lengthOf, macroDay } from "@/modules/group-season/domain/macro/day";
import { LIBRARY } from "@/modules/group-season/domain/macro/library";
import { sessionsOf } from "@/modules/group-season/domain/macro/micro";
import { broughtBy, knownAs, placeOf, startingAsks, writtenApps } from "@/modules/group-season/domain/macro/own";
import { SKILL, specOf, type Sport } from "@/modules/group-season/domain/macro/programme";
import { SLOW } from "@/modules/group-season/domain/macro/starts";
import { macroHeadline, macroNotes } from "@/modules/group-season/domain/macro/words";
import { BLOCK_CONTENT_MAX, BLOCKS_MAX } from "@/modules/session-plans/domain/session-plan";

const SPORTS = ["gaf", "gam", "gr"] as const;
const STAGES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** A club of the United States: the season from August, and the state meet in March. */
const season = (sport: Sport, stage: number, change: object = {}): MacroAnswers =>
  macroAnswersSchema.parse({
    who: `own-${sport}`, programme: "rfeg-2027", from: "2026-08-24", to: "2027-05-28", main: "2027-05-08", name: "Regional", meets: [{ date: "2027-03-20", name: "State" }],
    off: [{ from: "2026-12-24", to: "2027-01-03", name: "Winter break" }], days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 8 + Math.floor(stage / 2), picks: {},
    own: { name: "Nivel 7", stage, five: false }, asks: startingAsks(sport, stage), exercises: sport === "gr" ? ["aro"] : [], controls: [], past: [], ...change,
  });
function dice(seed: number) {
  return (sides: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  };
}

describe("any element of the library, in a season", () => {
  it("has its steps, and none of them goes round in circles", () => {
    expect(LIBRARY).toHaveLength(1440);
    const loop = (id: string, path: string[] = []): boolean => path.includes(id) || (SKILL[id]!.after ?? []).some((one) => loop(one, [...path, id]));
    for (const { id, sport, app, fig } of LIBRARY) {
      expect(SKILL[id], id).toMatchObject({ fig });
      expect(SKILL[SKILL[id]!.like!], id).toBeDefined();
      for (const step of SKILL[id]!.after ?? []) expect(SKILL[step], `${id} after ${step}`).toBeDefined();
      expect(loop(id), id).toBe(false);
      expect(placeOf(knownAs(id), sport), id).toBe(app);
    }
  });

  it("is the same one that the season already knew, when it did", () => {
    expect(["gaf:UB:1.101", "gaf:FX:5.101", "gam:HB:IV.25", "gaf:BB:5.202"].map(knownAs)).toEqual(["kippe", "fx-mortal", "mhb-mortal", "gaf:BB:5.202"]);
    // And the numbers that the programmes name are all in the library.
    const numbers = new Set(LIBRARY.map(({ fig }) => fig));
    for (const [id, { fig }] of Object.entries(SKILL)) for (const one of fig?.split(/ [+/] /) ?? []) expect(numbers.has(one), `${id} ${one}`).toBe(true);
  });
});

/** What has to be true of any plan of a level written by a club. */
function check(answers: MacroAnswers, tag: string): string[] {
  const bad: string[] = [];
  const ok = (fine: unknown, what: string) => void (fine || bad.length > 12 || bad.push(`${tag}: ${what}`));
  const { plan } = buildMacroSeason(answers);
  for (const track of plan.tracks) {
    const start = track.state.findIndex((one) => one === "aprendizaje" || one === "perfeccionamiento");
    if (start < 0) continue;
    ok((SKILL[track.id]!.after ?? []).every((id) => (plan.tracks.find((one) => one.id === id)?.state[start] ?? "listo") === "listo"), `${track.id} before its steps`);
  }
  for (const week of plan.weeks.filter(({ dates }) => dates.length)) {
    for (const session of sessionsOf(plan, week.n)) {
      ok(lengthOf(session) <= answers.minutes && session.blocks.length, `${session.date} ${lengthOf(session)} minutes`);
      ok(session.blocks.every(({ work, full, half, parts }) => work.length || full || half || parts), `${session.date} with nothing to do`);
      ok(session.sport === "gr" || session.landings <= session.limit, `${session.date} lands ${session.landings} of ${session.limit}`);
      ok(session.blocks.every(({ work }) => work.every(({ names, sets, reps }) => names.every(Boolean) && sets * reps > 0)), `${session.date} without names`);
    }
  }
  return bad;
}

describe("a level that the club writes", () => {
  it.each(SPORTS)("begins with a list of ours, short and of its own sport (%s)", (sport) => {
    for (const stage of STAGES) {
      const asks = startingAsks(sport, stage);
      for (const app of writtenApps(sport)) {
        const mine = asks.filter((id) => placeOf(id, sport) === app);
        expect(mine.length, `${sport} ${stage} ${app}`).toBeGreaterThan(0);
        expect(mine.length, `${sport} ${stage} ${app}`).toBeLessThanOrEqual(app === "BB" ? 7 : 6);
        // They compete with one vault, and may have another one on its way.
        if (app === "VT" && stage > 1) expect(mine.length, `${sport} ${stage}`).toBeLessThanOrEqual(mine.some((id) => SLOW.has(id)) ? 2 : 1);
      }
      expect(asks.every((id) => !SKILL[id]!.pick && !SKILL[id]!.open)).toBe(true);
      expect(check(season(sport, stage), `${sport} ${stage}`)).toEqual([]);
    }
    // Each level has its own.
    expect(new Set(STAGES.map((stage) => startingAsks(sport, stage).join())).size).toBe(STAGES.length);
  });

  const steps = (id: string): string[] => (SKILL[id]!.after ?? []).flatMap((one) => [one, ...steps(one)]);
  it("asks for the way in before any vault, and for the straight salto before the ones that twist", () => {
    const vaults = (what: (one: (typeof LIBRARY)[number]) => boolean) => LIBRARY.filter((one) => one.sport === "gaf" && one.app === "VT" && what(one));
    const roundOff = vaults(({ group, name }) => group > 3 || name.startsWith("Rondada"));
    expect(roundOff.length).toBeGreaterThan(30);
    for (const { id } of roundOff) expect(steps(id), id).toEqual(expect.arrayContaining(["vt-paloma", "fx-flic"]));
    for (const { id } of vaults(({ group }) => group === 3)) expect(steps(id), id).toEqual(expect.arrayContaining(["vt-lateral", "fx-mortal"]));
    for (const { id } of vaults(({ fig }) => /^1\.2[1-4]$/.test(fig))) expect(steps(id), id).toContain("vt-medio");
    for (const id of ["gaf:FX:5.201", "gaf:FX:5.301", "gaf:BB:6.204"]) expect(steps(id), id).toContain("fx-plancha");
    for (const { id, fig } of LIBRARY.filter(({ sport, app, group }) => sport === "gaf" && app === "BB" && group === 6)) expect(steps(id), fig).toContain("fx-mortal");
    expect(steps("gaf:BB:2.110")).not.toContain("bb-serie-a");
  });

  /** A head coach read the ten steps and turned back what turned over in the air without having been taught. */
  it("takes for done only what a list before has asked for, or the way to it", () => {
    for (const sport of ["gaf", "gam"] as const) {
      for (const stage of STAGES.slice(1)) {
        const asked = new Set(STAGES.slice(0, stage).flatMap((one) => startingAsks(sport, one)).flatMap((id) => [id, ...steps(id)]));
        const { plan } = buildMacroSeason(season(sport, stage));
        expect(plan.tracks.filter(({ id, state }) => state[0] === "listo" && !asked.has(id)).map(({ id }) => id), `${sport} ${stage}`).toEqual([]);
      }
      // The first salto is on the floor or on the trampoline, and not from an apparatus.
      const first = (what: (id: string) => boolean) => STAGES.findIndex((stage) => startingAsks(sport, stage).some(what));
      const salto = (app: RegExp) => first((id) => app.test(placeOf(id, sport) ?? "") && /mortal atrás/i.test(SKILL[id]!.name));
      if (sport === "gaf") expect(salto(/BB|UB/)).toBeGreaterThan(salto(/FX/));
      else for (const app of [/SR/, /HB/, /PB/]) expect(steps(startingAsks("gam", salto(app)).find((id) => app.test(placeOf(id, "gam")!) && /mortal atrás/i.test(SKILL[id]!.name))!)).toContain("mfx-cama");
    }
    // One leap by itself before two in a row, giants after the cast to handstand, and one salto forward before two.
    const at = (sport: "gaf" | "gam", id: string) => STAGES.findIndex((stage) => startingAsks(sport, stage).includes(id));
    expect(at("gaf", "gaf:BB:2.110")).toBeLessThan(at("gaf", "bb-serie-a"));
    expect(at("gam", "mhb-kippe-pino")).toBeLessThan(at("gam", "mhb-molino"));
    expect(at("gam", "mfx-paloma-mortal")).toBeLessThan(at("gam", "mfx-2mortales"));
  });

  it("has nearly everything in time with the hours that a group like that trains", () => {
    const HOURS = [[2, 90], [2, 90], [3, 150], [3, 150], [4, 150], [4, 150], [4, 180], [5, 180], [5, 180], [5, 180]] as const;
    for (const sport of SPORTS) {
      for (const stage of STAGES) {
        const [days, minutes] = HOURS[stage]!;
        const { plan } = buildMacroSeason(season(sport, stage, { days: [1, 2, 4, 5, 6].slice(0, days), minutes }));
        const late = plan.tracks.filter((one) => one.kind === "own" && one.late).map(({ id }) => id);
        expect(late.length, `${sport} ${stage}`).toBeLessThanOrEqual(1);
        expect(late.filter((id) => !SLOW.has(id)), `${sport} ${stage}`).toEqual([]);
        // And beside it, one that is ready to compete with.
        for (const { id, app } of plan.tracks.filter((one) => late.includes(one.id) && (one.app === "VT" || SKILL[one.id]!.out))) {
          expect(plan.tracks.some((one) => one.app === app && one.id !== id && one.kind === "own" && !one.late && (app === "VT" || SKILL[one.id]!.out)), `${sport} ${stage} beside ${id}`).toBe(true);
        }
      }
    }
  });

  /** A head coach read the first ones and turned them down: nothing to get down with, no leap, a horse with only its dismount, and nothing new in the year. */
  it("begins with all that a routine has, something new on every apparatus, and nearly all of it in time", () => {
    const has = (asks: readonly string[], sport: "gaf" | "gam", app: string, what: RegExp) => asks.filter((id) => placeOf(id, sport) === app).some((id) => what.test(SKILL[id]!.name));
    const DOWN = /salida|poltrón|flyaway|mortal|a caer de pie|en el extremo|wende/i;
    for (const stage of STAGES) {
      const women = startingAsks("gaf", stage);
      const men = startingAsks("gam", stage);
      for (const app of ["UB", "BB"]) expect(has(women, "gaf", app, DOWN), `${stage} ${app} dismount`).toBe(true);
      for (const app of ["PH", "SR", "PB", "HB"]) expect(has(men, "gam", app, DOWN), `${stage} ${app} dismount`).toBe(true);
      for (const app of ["BB", "FX"]) {
        expect(has(women, "gaf", app, /salto|zancada|sissone|split|serie de danza/i), `${stage} ${app} leap`).toBe(true);
        expect(has(women, "gaf", app, /giro/i), `${stage} ${app} turn`).toBe(true);
      }
      expect(has(men, "gam", "PH", /molino|tijera/i), `${stage} horse`).toBe(true);
      for (const sport of ["gaf", "gam"] as const) {
        const { plan } = buildMacroSeason(season(sport, stage, { minutes: 180 }));
        const own = plan.tracks.filter(({ kind }) => kind === "own");
        expect(own.filter(({ late }) => late).length / own.length, `${sport} ${stage} late`).toBeLessThanOrEqual(0.25);
        for (const app of writtenApps(sport).filter((one) => one !== "VT")) expect(own.some((one) => one.app === app && one.state[0] !== "listo"), `${sport} ${stage} ${app} new`).toBe(true);
      }
    }
  });

  it("competes with the vault they do, and never with a drill onto the back once they have one", () => {
    for (const stage of [4, 5, 6, 7, 8, 9]) {
      const { plan } = buildMacroSeason(season("gaf", stage));
      for (const { n } of plan.weeks.filter(({ micro, dates }) => dates.length && (micro === "A" || micro === "C"))) {
        const vaults = sessionsOf(plan, n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "VT").flatMap(({ work }) => work.flatMap(({ names }) => names)));
        expect(vaults.length, `${stage} ${n}`).toBeGreaterThan(0);
        expect(vaults.join(), `${stage} ${n}`).not.toMatch(/caer de espaldas|rodillas/);
        // While the new one is only there by the plan, the last one of the lists before, and not the first one that they learnt.
        if (stage > 5) expect(vaults, `${stage} ${n}`).not.toContain("Paloma");
      }
    }
    const men = buildMacroSeason(season("gam", 8, { minutes: 180 })).plan;
    const week = men.weeks.filter(({ micro, dates }) => dates.length && micro === "C").at(-1)!;
    expect(sessionsOf(men, week.n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "VT").flatMap(({ work }) => work.flatMap(({ names }) => names)))).not.toContain("Paloma");
  });

  it("does few of what is hard strength: a press to handstand is not done ten times", () => {
    const doses = [3, 5, 7, 9].flatMap((stage) => {
      const { plan } = buildMacroSeason(season("gam", stage, { minutes: 180 }));
      return plan.weeks.flatMap(({ n }) => sessionsOf(plan, n).flatMap(({ strength }) => strength.filter(({ name }) => /^Subida a (pino|fuerza)/.test(name)).map(({ dose }) => Number(dose.match(/× (\d+)/)?.[1]))));
    });
    expect(doses.length).toBeGreaterThan(10);
    expect(Math.max(...doses)).toBeLessThanOrEqual(5);
  });

  it("opens also with an element that is no longer in the library", () => {
    const answers = { ...season("gaf", 4), who: "base4" as const, own: null, asks: ["gaf:BB:9.999"], past: [{ until: "2026-10-12", was: { asks: ["gaf:BB:8.888"] } }] };
    expect(() => buildMacroSeason(answers)).not.toThrow();
  });

  it("says when a competition comes just after a holiday", () => {
    const near = season("gaf", 4, { off: [{ from: "2027-03-01", to: "2027-03-12", name: "Vacaciones" }] });
    expect(macroNotes(buildMacroSeason(near))).toEqual(expect.arrayContaining([expect.stringMatching(/^State, el 20 de marzo, cae a 8 días de volver de Vacaciones\. /)]));
    expect(macroNotes(buildMacroSeason(season("gaf", 4))).join()).not.toMatch(/días de volver/);
    // And of a list of hers nobody says what a federation takes off.
    expect(macroNotes(buildMacroSeason(near)).join()).not.toMatch(/1,00|2,00/);
  });

  it.each([1, 2, 3])("makes a plan of whatever she writes (%i)", (seed) => {
    const roll = dice(seed);
    const bad: string[] = [];
    for (let k = 0; k < 40; k += 1) {
      const sport = SPORTS[roll(3)]!;
      const stage = roll(10);
      const asks = writtenApps(sport).flatMap((app) => {
        const all = LIBRARY.filter((one) => one.sport === sport && one.app === app);
        return Array.from({ length: 1 + roll(6) }, () => all[roll(all.length)]!.id);
      });
      const answers = season(sport, stage, { asks, days: [[2], [2, 4], [1, 3, 5], [1, 2, 3, 4, 5]][roll(4)], minutes: [60, 90, 120, 180][roll(4)], girls: 1 + roll(15), own: { name: "Liga", stage, five: sport === "gr" && roll(2) === 1 } });
      bad.push(...check(answers, `${seed}.${k} ${sport} ${stage} ${answers.days.length}x${answers.minutes}`));
    }
    expect(bad.slice(0, 12)).toEqual([]);
  });

  it("is hers: its name, its list, and nothing of a federation", () => {
    for (const who of OWN_LEVELS) {
      const sport = sportOfWho(who);
      const answers = season(sport, 4);
      const { plan } = buildMacroSeason(answers);
      expect(plan.input.level).toMatchObject({ name: "Nivel 7", own: true });
      expect(macroHeadline(buildMacroSeason(answers), "2026-10-01")).toMatch(/^Nivel 7/);
      expect(plan.tracks.filter(({ kind }) => kind === "next" || kind === "bonus")).toEqual([]);
      const said = JSON.stringify([writtenApps(sport).map((app) => specOf(plan.input.level, app)), macroDay(answers, "2026-10-06", 150)!.plan]);
      expect(said).not.toMatch(/RFEG|Nacional Base|\bB\d\b/);
      const day = macroDay(answers, "2026-10-06", 150)!.plan;
      expect(day.blocks.length).toBeLessThanOrEqual(BLOCKS_MAX);
      expect(day.blocks.every(({ content }) => content && content.length <= BLOCK_CONTENT_MAX)).toBe(true);
    }
  });

  it("says what is missing, and drops what is of another sport", () => {
    const read = macroAnswersSchema.safeParse({ ...season("gaf", 3), asks: startingAsks("gaf", 3).filter((id) => placeOf(id, "gaf") !== "BB") });
    expect(read.error?.issues.map(({ message }) => message)).toEqual(["Falta qué pide el nivel en barra."]);
    expect(macroAnswersSchema.safeParse({ ...season("gaf", 3), own: null }).error?.issues[0]?.message).toBe("Pon el nombre del nivel.");
    const mixed = season("gam", 3, { asks: [...startingAsks("gam", 3), "gaf:BB:3.101", "kippe", "nada"] });
    expect(mixed.asks).toEqual(startingAsks("gam", 3));
  });

  it("brings from before what is below on the scale, and not what she asks for", () => {
    expect(broughtBy("gaf", 0)).toEqual([]);
    for (const sport of ["gaf", "gam"] as const) expect(broughtBy(sport, 5).map(({ id }) => id)).toEqual(["Antes 0", "Antes 1", "Antes 2", "Antes 3", "Antes 4"]);
    // In rhythmic a year counts once: what a group brings to the risks is what the categories of ours below it say.
    const risk = (stage: number) => buildMacroSeason(season("gr", stage)).plan.tracks.find(({ id }) => id.startsWith("gk-aro"))!.mark[0];
    expect([0, 1, 2, 4, 6].map(risk)).toEqual([1, 1, 1.5, 1.5, 2]);
    // What the points before begin with, and of no federation: nothing that was asked for in one has to be learnt again in the next one.
    for (const sport of SPORTS) {
      for (const stage of STAGES.slice(1)) {
        const { plan } = buildMacroSeason(season(sport, stage));
        const before = new Set(STAGES.slice(0, stage).flatMap((one) => startingAsks(sport, one)));
        const older = new Set(STAGES.slice(0, stage - 1).flatMap((one) => startingAsks(sport, one)));
        const learnt = plan.tracks.filter(({ id, state }) => before.has(id) && state[0] !== "listo");
        // Only what was begun the year before and takes longer than one: it goes on from where it was.
        expect(learnt.filter(({ id }) => !SLOW.has(id) || older.has(id)).map(({ id }) => id), `${sport} ${stage}`).toEqual([]);
        expect(learnt.every(({ mark }) => mark[0]! >= 1), `${sport} ${stage}`).toBe(true);
      }
    }
  });
});

describe("what she adds to the programme of a federation", () => {
  const base4 = macroAnswersSchema.parse({
    who: "base4", programme: "rfeg-2027", from: "2026-09-07", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [], off: [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }],
    days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 10, picks: {}, controls: [], past: [],
  });
  it("goes in from this week, with its steps, and does not touch what the programme asks for", () => {
    const today = "2026-10-14";
    const more = withAsk(base4, "gaf:BB:5.202", true, today);
    expect(more.asks).toEqual(["gaf:BB:5.202"]);
    expect(more.past).toEqual([{ until: "2026-10-12", was: { asks: [] } }]);
    const [was, is] = [buildMacroSeason(base4).plan, buildMacroSeason(more).plan];
    const extra = is.tracks.filter(({ kind }) => kind === "extra");
    expect(extra.map(({ id }) => id)).toContain("gaf:BB:5.202");
    expect(is.reqs.map(({ code, late }) => [code, late])).toEqual(was.reqs.map(({ code, late }) => [code, late]));
    // It is trained, and it is not a part of the routine that is judged.
    const worked = is.weeks.flatMap(({ n }) => sessionsOf(is, n).flatMap(({ blocks }) => blocks.flatMap(({ work }) => work))).filter(({ ids }) => ids.includes("gaf:BB:5.202"));
    if (extra.find(({ id }) => id === "gaf:BB:5.202")!.state.includes("aprendizaje")) expect(worked.length).toBeGreaterThan(0);
    expect(worked.every(({ code, phase }) => code === "Tuyo" && phase !== "completo" && phase !== "medio")).toBe(true);
    // And out again, as if nothing.
    expect(withAsk(more, "gaf:BB:5.202", false, today)).toMatchObject({ asks: [], past: [] });
  });

  it("does not put in what the programme already asks for, and keeps her marks", () => {
    const today = "2026-10-14";
    const more = withAsk(base4, "gaf:UB:1.101", true, today);
    expect(more.asks).toEqual(["kippe"]);
    expect(buildMacroSeason(more).plan.tracks.filter(({ id }) => id === "kippe")).toHaveLength(1);
    const turn = LIBRARY.find(({ sport, app, group, value }) => sport === "gaf" && app === "BB" && group === 3 && value === "B")!.id;
    const marked = withMark(withAsk(base4, turn, true, today), turn, 2, today);
    expect(macroAnswersSchema.parse(JSON.parse(JSON.stringify(marked))).controls).toEqual([{ on: today, marks: { [turn]: 2 } }]);
    expect(macroAnswersFrom(marked, marked, "2026-11-04")).toMatchObject({ asks: [turn] });
  });
});
