import { describe, expect, it } from "vitest";

import { readAnswers } from "@/modules/group-season/domain/answers";
import { buildMacroSeason, bytesOf, macroAnswersFrom, macroAnswersSchema, weekAt, withMark, withPick, withRoutines, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import codeElements from "@/modules/group-season/domain/macro/code-elements.json";
import { RFEG_BASE, SKILL } from "@/modules/group-season/domain/macro/programme";
import { givenRoutine } from "@/modules/group-season/domain/routines/compulsory";
import { EASIER, EL, FREE_APPS, POINTS, risky, same, VAULTS, type Free } from "@/modules/group-season/domain/routines/elements";
import { broken } from "@/modules/group-season/domain/routines/follow";
import { choices, ideas, without } from "@/modules/group-season/domain/routines/ideas";
import { markOfLine, trackOf } from "@/modules/group-season/domain/routines/marks";
import { RULES, type Step } from "@/modules/group-season/domain/routines/rules";
import { changeRoutines, linesOf, LINES_IN_ROUTINE, type SavedRoutines } from "@/modules/group-season/domain/routines/saved";
import { round, score, shortExercise } from "@/modules/group-season/domain/routines/score";
import { blocksOf, readLines, startOf, vaultsOf, writeLines } from "@/modules/group-season/domain/routines/start";
import { kept, today } from "@/modules/group-season/domain/routines/today";
import { checksOf } from "@/modules/group-season/domain/routines/words";

const LEVELS = ["B6", "B7", "B8", "B9", "B10"];
const whoOf = (level: string) => `base${level.slice(1)}` as MacroAnswers["who"];
const start = (level: string, app: Free) => startOf({ who: whoOf(level), picks: {} }, app);
const lines = (app: Free, text: string) => readLines(app, text);
const always = () => true;
const LIBRARY = { UB: "uneven_bars", BB: "beam", FX: "floor" } as const;
type Listed = Record<string, Array<[fig: string, group: number, value: string, name: string]>>;
const listed = codeElements as unknown as Listed;

describe("the elements of the routines", () => {
  it("have the number and the value of the library", () => {
    for (const app of FREE_APPS) {
      for (const el of Object.values(EL[app])) if (el.fig) expect(listed[LIBRARY[app]]!.find(([fig]) => fig === el.fig)?.[2], `${app} ${el.id} ${el.name}`).toBe(el.value);
    }
    for (const { fig, group, points } of VAULTS) expect(listed.vault!.find((one) => one[0] === fig)?.slice(1, 3), fig).toEqual([group, points.toFixed(2).replace(".", ",")]);
  });

  it("know what comes before each one, and it never asks for more", () => {
    for (const app of FREE_APPS) {
      for (const [id, before] of Object.entries(EASIER[app])) {
        for (const other of before.split(" ")) {
          const [el, easier] = [EL[app][id]!, EL[app][other]!];
          const what = `${app} ${id} → ${other}`;
          expect([Boolean(el), Boolean(easier)], what).toEqual([true, true]);
          expect((easier.value ?? "") <= el.value!, what).toBe(true);
          expect(easier.tags.has("vuelo") && !el.tags.has("vuelo"), what).toBe(false);
          expect(easier.tags.has("mortal") && !el.tags.has("mortal"), what).toBe(false);
        }
      }
    }
  });
});

describe("the D of a routine, as a judge counts it", () => {
  // Made by hand from the page of each level: requirements, eight elements, connections and bonuses.
  const BY_HAND: Record<string, Record<Free, number>> = {
    B6: { UB: 2.6, BB: 3.4, FX: 3 },
    B7: { UB: 2.8, BB: 3.2, FX: 3 },
    B8: { UB: 3.1, BB: 3.2, FX: 3.3 },
    B9: { UB: 3, BB: 3.6, FX: 3.3 },
    B10: { UB: 3.2, BB: 3.3, FX: 2.9 },
  };
  it("is the one made by hand, and what we propose meets its level and can be done", () => {
    for (const level of LEVELS) {
      for (const app of FREE_APPS) {
        const one = score(level, app, start(level, app));
        expect([one.d, one.neutral, broken(app, start(level, app))], `${level} ${app}`).toEqual([BY_HAND[level]![app], [], null]);
      }
    }
  });

  it("counts eight, never more than five of one kind, and the short exercise is the one of the juniors", () => {
    // FIG, Help Desk of August 2026, page 10: ten of acrobatics and one of dance are six for the D, and not a short exercise.
    const ten = ["4.107", "4.108", "4.109", "5.201", "5.202", "5.204", "5.208", "4.208", "4.209", "3.101", "6.104"].map((id) => ({ id }));
    const one = score("B9", "BB", ten);
    expect([one.counted.length, one.performed, one.neutral.some(({ kind }) => kind === "corto")]).toEqual([6, 11, false]);
    expect([7, 6, 5, 4, 3, 2, 1, 0].map(shortExercise)).toEqual([0, 0, 4, 6, 6, 8, 8, 10]);
  });

  it("on floor counts nothing acrobatic after the last line, and says what the FIG would do with only one", () => {
    expect(score("B6", "FX", lines("FX", "1.101+1.205+1.107 3.106+3.107+5.101 p-540 3.105+3.105b+x-ext+x-rueda")).dv).toBe(0.9);
    const only = score("B6", "FX", start("B6", "FX"));
    expect([only.acroLines, only.d, only.strict]).toEqual([1, 3, 2.9]);
    expect(score("B7", "FX", start("B7", "FX")).strict).toBeNull();
  });

  it("sees each requirement only where it is", () => {
    const met = (level: string, app: Free, text: string) => score(level, app, lines(app, text)).reqs.map(({ lines: at }) => Boolean(at));
    // The same leap twice, one on the spot first, a stop inside, no split, a stretched jump: not the series.
    expect(met("B6", "FX", "1.101+1.101+1.205")[0]).toBe(false);
    expect(met("B6", "FX", "1.107+1.101+1.205")[0]).toBe(false);
    expect(met("B6", "BB", "2.101+2.202 2.112")[1]).toBe(false);
    expect(met("B6", "BB", "2.110+2.211+2.112")[1]).toBe(false);
    expect(met("B6", "BB", "2.101+2.202+x-ext")[1]).toBe(false);
    // A roll is not the acrobatic element, and from Base 7 it does for the turn.
    expect(met("B6", "BB", "4.107 4.203")[2]).toBe(false);
    expect(met("B7", "BB", "4.203")).toEqual([false, false, false, true]);
    // The third one has to be different from the two of the requirement before.
    expect(met("B7", "BB", "4.107 5.204")).toEqual([false, true, false, false]);
    // Base 8 asks for a change of the Code, and going round on the soles and jumping is not one (RFEG 11).
    expect(met("B8", "UB", "1.101+2.201+c-5.108")[2]).toBe(false);
  });

  it("gives connections, bonuses and repeated elements what they are worth", () => {
    expect(score("B9", "BB", lines("BB", "2.305+2.302")).connections.map(({ points }) => points)).toEqual([0.1]);
    expect(score("B9", "BB", lines("BB", "2.202+2.203+2.305")).connections.map(({ text }) => text)).toEqual(["Serie de tres, B + B + C"]);
    // Three of the same root, and a repeated one also counts for them (Help Desk, page 60).
    expect(score("B9", "UB", lines("UB", "5.308+5.308+5.308+5.207")).dv).toBe(0.3);
    // The circle at 45° and the one to handstand are the same element.
    expect(score("B7", "UB", lines("UB", "1.101+2.101+2.305+p-quinta")).repeated).toEqual([3]);
  });

  it("says the same as the season of each level: requirements, bonuses and highest value", () => {
    for (const level of RFEG_BASE.slice(5)) {
      for (const app of FREE_APPS) {
        const [spec, rules] = [level.spec[app], RULES[level.id]![app]];
        const value = /[A-D]/.exec(spec.vd!)![0];
        expect([rules.bonus.length, app === "FX" ? rules.max.acro : rules.max.otro], `${level.name} ${app}`).toEqual([spec.bonus.length, value]);
        if (spec.reqs.some(({ code }) => code === "R1")) expect(rules.reqs.map(({ code }) => code)).toEqual(spec.reqs.map(({ code }) => code).filter((code) => /^R\d/.test(code)));
      }
    }
  });
});

describe("whether a line can go after the one before", () => {
  const stops = (app: Free, text: string) => broken(app, lines(app, text))?.n ?? null;
  it("on bars, by the bar, the position and the grip", () => {
    expect(stops("UB", "1.101+p-45+p-pisar+1.104+3.201+6.104")).toBe(4);
    expect(stops("UB", "1.101+2.101+6.104")).toBe(2);
    expect(stops("UB", "1.101+p-45+p-pisar+1.104+6.104")).toBe(4);
    expect(stops("UB", "1.101+2.101+c-5.108+1.104+2.101+3.201+3.206+6.108")).toBe(6);
    expect(stops("UB", "1.104+2.101+3.201t+2.305+6.104")).toBe(3);
    expect(stops("UB", "1.104+2.101+3.201+6.104")).toBeNull();
    expect(stops("UB", "x-subir+2.101+c-5.108+x-subir+p-45+6.104")).toBeNull();
  });
  it("on floor and beam, by the way she is going", () => {
    expect([stops("FX", "3.106+3.105b+5.101"), stops("FX", "3.105+5.101"), stops("FX", "3.106+3.107+4.101"), stops("FX", "3.106+3.107+5.201+4.101")]).toEqual([1, 1, 2, null]);
    expect([stops("BB", "5.202+5.201"), stops("BB", "4.203+5.204"), stops("BB", "4.107+6.204"), stops("BB", "4.109+5.312")]).toEqual([1, 1, 1, 1]);
    expect([stops("BB", "4.108+5.204"), stops("BB", "4.107+6.104"), stops("BB", "5.204+5.312")]).toEqual([null, null, null]);
  });
});

describe("what raises the D, and what to do the day that something is not ready", () => {
  it("gives what it says, one step at a time, and never over what she does not do yet", () => {
    for (const level of LEVELS) {
      for (const app of FREE_APPS) {
        const steps = start(level, app);
        for (const idea of ideas(level, app, steps, always, 9)) {
          const what = `${level} ${app} ${idea.kind} ${idea.id}`;
          expect([round(score(level, app, idea.steps).d - score(level, app, steps).d), broken(app, idea.steps)], what).toEqual([idea.gain, null]);
          const [before] = (EASIER[app][idea.id] ?? "").split(" ");
          expect(!before || steps.some(({ id }) => id === before) || steps.some(({ id }) => id === idea.id), what).toBe(true);
        }
      }
    }
    const steps = start("B9", "FX");
    const twist = (sure: (n: number) => boolean) => ideas("B9", "FX", steps, sure, 9).some(({ id }) => id === "5.301");
    expect([twist(always), twist((n) => steps[n]!.id !== "5.201b")]).toEqual([true, false]);
  });

  it("any line that fails, whatever the mark, leaves a routine that can be done, and nobody tries what is a risk", () => {
    for (const level of LEVELS) {
      for (const app of FREE_APPS) {
        const steps = start(level, app);
        steps.forEach(({ id }, n) => {
          for (const mark of [0, 1, 2]) {
            const day = today(level, app, steps, new Map([[n, mark]]));
            const what = `${level} ${app} ${n + 1} ${id} with ${mark}`;
            // Without any way to change bar there is nothing to mend, and it says so.
            if (day.stuck) expect(EL[app][id]!.cls, what).toBe("cambio");
            else expect(broken(app, kept(day.steps, day.gone)), what).toBeNull();
            expect(day.steps.some((step, k) => step.id === id && !day.tries.has(k) && !day.gone.has(k)), what).toBe(false);
            expect([...day.tries].some((k) => day.steps[k]!.id === id) && (mark < 2 || risky(EL[app][id]!)), what).toBe(false);
            expect(day.score.counted.some((k) => day.tries.has(k) || day.gone.has(k)), what).toBe(false);
            if (!day.changes.some(({ how }) => how === "vale")) expect(day.score.d, what).toBeLessThanOrEqual(score(level, app, steps).d);
          }
        });
      }
    }
  });

  it("says how it is mended", () => {
    const how = (level: string, app: Free, id: string, mark: number) => {
      const steps = start(level, app);
      return today(level, app, steps, new Map([[steps.findIndex((step) => step.id === id), mark]])).changes.map((change) => [change.n + 1, change.how, change.id]);
    };
    // An easier one that keeps the requirement; the pullover for the kip; both giants with half a turn, or none; a roll for the turn.
    expect(how("B8", "FX", "5.201", 2)).toEqual([[6, "cambia", "5.101c"]]);
    expect(how("B8", "UB", "1.104", 1)).toEqual([[5, "cambia", "x-subir"]]);
    expect(how("B9", "UB", "3.201t", 2)).toEqual([[8, "fuera", null], [9, "enlace", null]]);
    expect(how("B7", "BB", "3.101", 1)).toEqual([[6, "vale", "4.203"]]);
    // The mount is tried with a 2; the back salto off the beam is not.
    expect(how("B6", "BB", "1.201", 2)).toEqual([[1, "intenta", null]]);
    expect(how("B6", "BB", "6.104", 2)).toEqual([[9, "fuera", null]]);
    // Without the handspring, the front salto is still done with a run (RFEG 11).
    expect(today("B7", "FX", start("B7", "FX"), new Map([[7, 2]])).score.d).toBe(2.4);
  });

  it("tells what is lost with each line, and when it leaves a short exercise", () => {
    const bars = start("B6", "UB");
    expect(bars.map((_, n) => without("B6", "UB", bars, n))).toEqual([
      { d: -0.6, short: 4 }, { d: -0.6, short: 4 }, { d: -0.6, short: 4 }, { d: 0, short: 0 },
      { d: -0.6, short: 4 }, { d: -0.6, short: 4 }, { d: 0, short: 0 }, { d: -0.1, short: 4 },
    ]);
  });
});

describe("any routine at all", () => {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  it("adds up, whatever she puts in it", () => {
    for (let i = 0; i < 6000; i += 1) {
      const level = LEVELS[random(5)]!;
      const app = FREE_APPS[random(3)]!;
      const pool = [...new Set(Object.values(EL[app]).map(({ cls }) => cls))].flatMap((cls) => choices(level, app, cls));
      const steps: Step[] = Array.from({ length: 1 + random(14) }, () => ({ id: pool[random(pool.length)]!.id, ...(random(2) ? { link: true } : {}) }));
      const one = score(level, app, steps);
      const el = (n: number) => EL[app][steps[n]!.id]!;
      const extras = [...one.connections, ...one.bonus].reduce((sum, { points }) => sum + points, 0);
      if (one.d !== round(one.rc + one.dv + extras)) throw new Error(`${level} ${app}: ${writeLines(steps)}`);
      expect(one.dv).toBe(round(one.counted.reduce((sum, n) => sum + POINTS[el(n).value!], 0)));
      expect(one.counted.length).toBeLessThanOrEqual(8);
      expect(one.rc).toBeLessThanOrEqual(0.5 * (RULES[level]![app].most ?? 4));
      expect(one.counted.some((n, k) => one.counted.slice(k + 1).some((m) => same(el(n), el(m))))).toBe(false);
      if (app !== "UB") expect(Math.max(one.acro, one.dance)).toBeLessThanOrEqual(5);
      if (i % 12) continue;
      const failing = random(steps.length);
      const day = today(level, app, steps, new Map([[failing, random(3)]]));
      expect(day.score.counted.some((k) => day.tries.has(k) || day.gone.has(k))).toBe(false);
    }
  });

  it("say one thing about each line however many are not ready, also with none left", () => {
    // Found in a cold reading: on bars, a line that she tried went out too, and was told both.
    const bars = start("B7", "UB");
    const at = (name: RegExp) => bars.findIndex(({ id }) => name.test(EL.UB[id]!.name));
    const two = today("B7", "UB", bars, new Map([[at(/^Quinta a 45/), 1], [at(/^Olímpico/), 2]]));
    expect(two.changes.map(({ n }) => n).filter((n, k, all) => all.indexOf(n) !== k)).toEqual([]);
    expect(two.changes.length).toBeGreaterThan(1);
    for (let k = 0; k < 1500; k += 1) {
      const [level, app] = [LEVELS[random(5)]!, FREE_APPS[random(3)]!];
      const steps = start(level, app);
      const day = today(level, app, steps, new Map(steps.flatMap((_, n) => (random(2) ? [] : [[n, random(3)] as const]))));
      expect(new Set(day.changes.map(({ n }) => n)).size, `${level} ${app}`).toBe(day.changes.length);
      const there = kept(day.steps, day.gone);
      expect(() => checksOf(level, app, there, score(level, app, there), (n) => n + 1)).not.toThrow();
    }
    for (const app of FREE_APPS) {
      const none = today("B6", app, [start("B6", app).at(-1)!], new Map([[0, 0]]));
      expect(checksOf("B6", app, kept(none.steps, none.gone), none.score, (n) => n + 1).some(({ how }) => how === "mal")).toBe(true);
    }
  });
});

const OFF = [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }];
const answers = (level: string, change: Partial<MacroAnswers> = {}): MacroAnswers => ({
  who: whoOf(level), programme: "rfeg-2027", from: "2026-09-07", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [],
  off: OFF, days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 12, picks: {}, exercises: [], own: null, asks: [], controls: [], past: [], ...change,
});
const again = (one: MacroAnswers) => macroAnswersSchema.parse(JSON.parse(JSON.stringify(one)));

describe("the routines of a group, kept with its season", () => {
  it("writes each one in a line and reads the same", () => {
    for (const level of LEVELS) for (const app of FREE_APPS) expect(readLines(app, writeLines(start(level, app)))).toEqual(start(level, app));
    expect(readLines("BB", "1.201=2 2.101=0+2.202 no-está 4.107+")).toEqual([{ id: "1.201", mark: 2 }, { id: "2.101", link: true, mark: 0 }, { id: "2.202" }, { id: "4.107" }]);
  });

  it("keeps what she changes, of her level only, and drops what is no longer understood", () => {
    const base = answers("B6");
    const mine = start("B6", "BB").filter(({ id }) => id !== "4.107");
    const saved = again(withRoutines(base, changeRoutines(base, { app: "BB", lines: mine })));
    expect([linesOf(saved, "BB"), linesOf(saved, "FX")]).toEqual([mine, start("B6", "FX")]);
    expect(again({ ...saved, who: "base7" }).routines).toBeUndefined();
    expect(again(withRoutines(saved, changeRoutines(saved, { app: "BB", lines: null }))).routines).toBeUndefined();
    const odd = { who: "base6", free: { BB: "9.999 1.201", UB: "x" }, vault: "a" } as SavedRoutines;
    expect(again({ ...base, routines: odd }).routines).toEqual({ who: "base6", free: { BB: "1.201" } });
    expect(readAnswers({ ...base, routines: { who: "base6", gymnast: "Alma" } })).toBeNull();
    expect(readAnswers({ ...base, routines: { who: "base6", free: { BB: "1.201 <b>" } } })).toBeNull();
    const long = Array.from({ length: 60 }, () => "4.107").join(" ");
    expect(linesOf(again({ ...base, routines: { who: "base6", free: { BB: long } } }), "BB")).toHaveLength(LINES_IN_ROUTINE);
  });

  it("stays when the data of the season change, does not change its plan, and always fits in the table", () => {
    const full = answers("B8", { controls: Array.from({ length: 300 }, (_, i) => ({ on: `2026-${10 + Math.floor(i / 100)}-${String(1 + (i % 28)).padStart(2, "0")}`, marks: { [`k${i}`]: 3 } })) });
    const heavy = { who: "base8", free: Object.fromEntries(FREE_APPS.map((app) => [app, Array.from({ length: LINES_IN_ROUTINE }, () => Object.keys(EL[app]).at(-1)).join(" ")])) } as SavedRoutines;
    expect(bytesOf(withRoutines(full, heavy))).toBeLessThan(15_500);
    expect(withRoutines(full, heavy).routines).toEqual(heavy);
    const base = answers("B8");
    const mine = withRoutines(base, changeRoutines(base, { app: "FX", lines: start("B8", "FX").slice(0, 3) }));
    const changed = macroAnswersFrom({ ...mine, girls: 9 }, mine, "2027-02-03");
    expect([changed.routines, changed.past.length]).toEqual([mine.routines, 1]);
    expect(macroAnswersFrom(mine, base, "2027-02-03").past).toEqual([]);
    expect(buildMacroSeason(mine).weeks.map(({ content }) => content)).toEqual(buildMacroSeason(base).weeks.map(({ content }) => content));
  });

  it("starts with the elements that she chose in the season, when they fit", () => {
    expect(startOf(answers("B6", { picks: { "bb-entrada-b": "1.210" } }), "BB")[0]!.id).toBe("1.210");
    expect(startOf(answers("B6", { picks: { "ub-salida": "6.108" } }), "UB").at(-1)!.id).toBe("6.108");
    expect(vaultsOf(answers("B6", { picks: { "vt-g1": "1.03" } })).map(({ id }) => id)).toContain("1.03");
  });

  it("takes from the season how each element is, and it is said once for both", () => {
    const day = "2027-01-20";
    const base = answers("B7");
    const at = (one: MacroAnswers) => {
      const season = buildMacroSeason(one);
      return { plan: season.plan, week: weekAt(season, day) };
    };
    const quinta = { id: "p-quinta" };
    const { plan } = at(base);
    expect(trackOf(plan, "UB", "p-quinta")?.id).toBe("quinta");
    const marked = at(withMark(base, "quinta", 4, day));
    // The mark counts from the week after, as in the season.
    expect(markOfLine(marked.plan, "UB", quinta, marked.week)).toBe(Math.floor(marked.plan.tracks.find(({ id }) => id === "quinta")!.mark[marked.week]! + 0.001));
    const chosen = at(withPick(base, "bb-giro-g3", "3.207", day));
    expect([trackOf(chosen.plan, "BB", "3.207")?.id, trackOf(chosen.plan, "BB", "3.101")]).toEqual(["bb-giro-g3", undefined]);
    expect(markOfLine(plan, "BB", { id: "2.112", mark: 1 }, 0)).toBe(1);
    expect(markOfLine(plan, "BB", { id: "2.112" }, 0)).toBe(3);
  });
});

describe("the compulsory routines, Base 1 to 5", () => {
  const ready = () => 4;
  it("have the requirements of the programme, in its order, and names for all of it", () => {
    for (const level of RFEG_BASE.slice(0, 5)) {
      for (const app of FREE_APPS) {
        const one = givenRoutine(answers(level.id), app, ready);
        expect(one.blocks.map(({ block }) => block.code)).toEqual(level.spec[app].reqs.map(({ code }) => code));
        expect([one.d, one.now, one.blocks.some(({ problem }) => problem)], `${level.name} ${app}`).toEqual([2, 2, false]);
        for (const { block, parts } of one.blocks) {
          expect(parts.map(({ skill }) => skill)).toEqual(level.spec[app].reqs.find(({ code }) => code === block.code)!.skills);
          for (const { elements } of parts) for (const { name, from, id } of elements) expect([name.length > 2, !from.length || from.includes(id)], `${level.name} ${id}`).toEqual([true, true]);
        }
        for (const { parts } of blocksOf(level, app)) for (const { slots } of parts) for (const { from } of slots) for (const id of from) expect(Boolean(EL[app][id] ?? SKILL[id]), id).toBe(true);
      }
    }
  });

  it("give what the page of the level gives, and take away what does not come out", () => {
    const four = answers("B4", { routines: { who: "base4", given: { UB: { joins: true }, BB: { order: [0, 2, 1, 3, 4, 5], picks: { "R2.0.0": "bb-vert2s" } } } } });
    const saved = again(four);
    expect(saved.routines).toEqual(four.routines);
    expect(givenRoutine(saved, "UB", ready).d).toBe(2.3);
    const beam = givenRoutine(saved, "BB", (skill) => (skill === "bb-vert10" ? 2 : 3));
    expect([beam.d, beam.now, beam.blocks.map(({ block }) => block.code)]).toEqual([2.3, 1.5, ["Entrada", "R2", "R1", "R3", "R4", "Salida"]]);
    // The same jump twice is not a series, and a flic-flac is not something to try.
    const twice = again(answers("B4", { routines: { who: "base4", given: { BB: { picks: { "R1.0.0": "2.110" } } } } }));
    expect(givenRoutine(twice, "BB", ready)).toMatchObject({ d: 1.5 });
    const floor = givenRoutine(answers("B4"), "FX", () => 2);
    expect(floor.blocks.map(({ risk }) => risk)).toEqual([false, false, true, true]);
    // The mount goes first and the dismount last.
    expect(again(answers("B4", { routines: { who: "base4", given: { BB: { order: [1, 0, 2, 3, 4, 5] } } } })).routines).toBeUndefined();
    expect(vaultsOf(answers("B4")).map(({ d }) => d)).toEqual([2, 2.5]);
    expect(vaultsOf(answers("B1"))).toHaveLength(1);
  });
});
