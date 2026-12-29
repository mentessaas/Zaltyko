import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { daysBetween, plus } from "@/modules/group-season/domain/dates";
import { ALONE_LEVELS, buildMacroSeason, GROUP_LEVELS, levelOf, macroAnswersFrom, macroAnswersSchema, MEXICO_ALONE, MEXICO_GROUP, usualExercises, type MacroAnswers, type MacroLevel } from "@/modules/group-season/domain/macro/answers";
import { choicesFor } from "@/modules/group-season/domain/macro/code";
import rhythmic from "@/modules/group-season/domain/macro/code-elements-rhythmic.json";
import { lengthOf, macroDay } from "@/modules/group-season/domain/macro/day";
import { dScore } from "@/modules/group-season/domain/macro/macro";
import { sessionsOf, sumsOf } from "@/modules/group-season/domain/macro/micro";
import { appsOf, SKILL, specOf } from "@/modules/group-season/domain/macro/programme";
import { CATEGORIES, RHYTHMIC_APPARATUS } from "@/modules/group-season/domain/macro/programme-rhythmic";
import { macroNotes } from "@/modules/group-season/domain/macro/words";
import { BLOCK_CONTENT_MAX, BLOCKS_MAX, planApparatusBelongsToDiscipline } from "@/modules/session-plans/domain/session-plan";

const alone = (who: MacroLevel) => /^(gr|mx)i/.test(who);
const ALL = [...ALONE_LEVELS, ...GROUP_LEVELS, ...MEXICO_ALONE, ...MEXICO_GROUP] as const;
const group = (who: MacroLevel, change: Partial<MacroAnswers> = {}): MacroAnswers =>
  macroAnswersSchema.parse({
    who,
    programme: "rfeg-2027",
    // The two seasons there are in a year: alone until April, and in a group until November.
    ...(alone(who) ? { from: "2026-09-07", to: "2027-05-08", main: "2027-04-13", meets: [{ date: "2027-03-13", name: "Autonómico" }] } : { from: "2027-05-10", to: "2027-12-10", main: "2027-11-18", meets: [{ date: "2027-10-16", name: "Control" }] }),
    name: "Nacional Base",
    off: alone(who) ? [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }, { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" }] : [{ from: "2027-08-01", to: "2027-08-31", name: "Verano" }],
    days: [1, 3, 5],
    minutes: 120,
    girls: alone(who) ? 8 : 6,
    youngest: (who.startsWith("mxi") ? [8, 10, 11, 13, 15, 14, 16] : who.startsWith("mxc") ? [9, 11, 13, 16] : [8, 9, 10, 12, 14, 16])[Number(who.slice(3)) - 1],
    picks: {},
    controls: [],
    past: [],
    ...change,
  });
function dice(seed: number) {
  return (sides: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  };
}

describe("the Base categories of rhythmic", () => {
  /** By hand from the three documents of the RFEG for 2027, checked by a second reader. */
  it("have the numbers of the RFEG", () => {
    expect(CATEGORIES.individual.map(({ name, born, time, db, cap, da, r, apparatus, cup }) => [name, born, time, db, cap ?? null, da, r, apparatus, cup])).toEqual([
      ["Prebenjamín", "2019", "de 1:00 a 1:15", 5, "0,50", 5, 2, "libres", "cuerda"],
      ["Benjamín", "2018", "de 1:00 a 1:15", 5, "0,60", 6, 2, "libres", "pelota"],
      ["Alevín", "2016 y 2017", "de 1:10 a 1:20", 6, "0,60", 8, 3, "aro", "mazas"],
      ["Infantil", "2014 y 2015", "de 1:15 a 1:30", 6, null, 12, 3, "pelota", "cuerda"],
      ["Cadete", "2012 y 2013", "de 1:15 a 1:30", 6, null, 12, 3, "mazas", "aro"],
      ["Juvenil", "2011 y antes", "de 1:15 a 1:30", 6, null, 12, 3, "aro", "cinta"],
    ]);
    expect(CATEGORIES.conjunto.map(({ name, born, time, db, cap, de, dc, throws, apparatus }) => [name, born, time, db, cap ?? null, de, dc?.join("-"), throws, apparatus])).toEqual([
      ["Prebenjamín", "2019 y 2020", "de 1:45 a 2:00", 5, "0,50", 0, "4-6", 0, "libres"],
      ["Benjamín", "2018 y 2019", "de 1:45 a 2:00", 5, "0,60", 0, "4-7", 0, "libres"],
      ["Alevín", "de 2016 a 2018", "de 1:45 a 2:00", 5, "0,60", 2, "6-8", 2, "pelota"],
      ["Infantil", "de 2014 a 2016", "de 1:45 a 2:00", 6, null, 3, "6-8", 2, "cuerda"],
      ["Cadete", "de 2012 a 2014", "de 2:15 a 2:30", 6, null, 3, "6-10", 2, "aro"],
      ["Juvenil", "2012 y antes", "de 2:15 a 2:30", 6, null, 3, "6-10", 2, "aro"],
    ]);
  });

  it("ask for a jump, a balance and a rotation, and never propose an element worth more than it may be", () => {
    const loop = (id: string, path: string[] = []): boolean => path.includes(id) || (SKILL[id]!.after ?? []).some((one) => loop(one, [...path, id]));
    for (const who of [...ALONE_LEVELS, ...GROUP_LEVELS]) {
      for (const app of RHYTHMIC_APPARATUS) {
        const level = levelOf(who, [app]);
        const { reqs, vd } = specOf(level, "DB");
        expect(new Set(reqs.map(({ code }) => code))).toEqual(new Set(["Salto", "Equilibrio", "Rotación"]));
        for (const { skills } of appsOf(level).flatMap((one) => [...specOf(level, one).reqs])) for (const id of skills) {
          expect(SKILL[id], `${who} ${id}`).toBeDefined();
          expect(loop(id), id).toBe(false);
        }
        for (const { skills: [id] } of reqs) {
          const mine = choicesFor(id!, level);
          expect(mine.map(({ fig }) => fig), `${who} ${id}`).toContain(level.propose![id!]);
          if (vd) expect(mine.every(({ value }) => value <= vd), `${who} ${id}`).toBe(true);
        }
        // With free hands they handle one too, and nobody judges it.
        expect(appsOf(level)).toContain("AP");
        expect(specOf(level, "AP").gear.join(" ").includes("No se juzga"), `${who} ${app}`).toBe(app === "libres");
        expect(level.handles!.includes("Manos libres")).toBe(false);
        // A group has no difficulties of apparatus of its own (requirements, pages 7 to 10).
        if (who.startsWith("grc")) expect(specOf(level, "AP").reqs.every(({ code }) => code === "Base")).toBe(true);
      }
    }
  });

  it("choose from the elements of the library, with their number, value and name", () => {
    const library = JSON.parse(readFileSync("src/modules/element-library/data/fig-rg-2025-2028/body.json", "utf8")) as { elements: Array<{ figReference: string; group: string; valuePoints: number; shortName: string }> };
    expect(rhythmic.rhythmic).toEqual(library.elements.map((one) => [one.figReference, Number(one.group), one.valuePoints.toFixed(2).replace(".", ","), one.shortName]));
  });
});

/** Everything that has to be true of any rhythmic plan, counted from outside. */
function check(answers: MacroAnswers, tag: string): string[] {
  const bad: string[] = [];
  const ok = (fine: unknown, what: string) => void (fine || bad.length > 12 || bad.push(`${tag}: ${what}`));
  const { plan } = buildMacroSeason(answers);
  const { level } = plan.input;
  const apps = appsOf(level).filter((app) => app !== "EJ");
  const live = plan.weeks.filter(({ dates }) => dates.length);
  const days = [...answers.meets.map(({ date }) => date), answers.main];
  const dates = live.flatMap((week) => week.dates);
  for (const week of live) {
    const sessions = sessionsOf(plan, week.n);
    for (const session of sessions) {
      const { date, eve, rehearsal, blocks, strength, art, warm } = session;
      const meet = days.filter((day) => day > date).sort()[0];
      ok(eve === Boolean(meet && daysBetween(date, meet) <= 4 && !dates.some((one) => one > date && one < meet)), `${date} is ${eve ? "" : "not "}the last one`);
      const brief = lengthOf(session) < answers.minutes;
      ok(eve ? lengthOf(session) === Math.min(60, answers.minutes) : !brief || (week.micro === "C" && session.physical <= 10), `${date} lasts ${lengthOf(session)} of ${answers.minutes}`);
      ok(brief === session.checks.some((one) => one.startsWith("Clase corta")) && lengthOf(session) <= answers.minutes, `${date} is short and does not say so`);
      ok(session.care.length === (eve ? 2 : 3) && (session.barre?.length ?? 0) >= 2, `${date} without its prevention or its barre`);
      // Arms, legs and trunk in every class of strength.
      ok(strength.length < 3 || strength[0]!.side === "tests" || strength[0]!.side === "prevencion" || new Set(strength.map(({ name }) => name)).size === strength.length, `${date} the same exercise twice`);
      ok(blocks.length && blocks.every(({ minutes }) => minutes >= 5), `${date} ${blocks.map(({ app, minutes }) => `${app} ${minutes}`)}`);
      ok(new Set(blocks.map(({ app, label }) => `${app} ${label}`)).size === blocks.length, `${date} the same thing twice`);
      ok(warm === 15 && art >= 10, `${date} without its barre`);
      ok(eve || rehearsal || strength.length >= 2, `${date} without strength`);
      ok(!eve || !strength.length, `${date} strength the last day`);
      // The routine, from the first day until they compete.
      ok(week.period === "transitorio" || blocks.some(({ app }) => app === "EJ"), `${date} without the routine`);
      for (const { app, work, full, half, parts = 0, clean = 0, faults } of blocks) {
        ok(app === "EJ" ? full + half + parts > 0 || week.content === "elementos" : work.length, `${date} ${app} empty`);
        ok(work.every(({ sets, reps, names }) => sets >= 2 && sets * reps <= 15 && names.every(Boolean)), `${date} ${app} doses`);
        ok(clean <= full && (!clean || faults === (week.period === "competitivo" ? 3 : 5)), `${date} ${clean} of ${full} clean`);
        ok(full <= 4 && half <= 4 && parts <= 6, `${date} ${full} whole, ${half} halves, ${parts} parts`);
        ok(!full || week.content === "completo", `${date} whole routines too soon`);
      }
      ok(!strength.some(({ side }) => side === "especial") || strength.some(({ side }) => side === "general"), `${date} no general strength`);
    }
    if (sessions.length >= 2 && answers.minutes >= 90) ok(apps.every((app) => sessions.some(({ eve, rehearsal, blocks }) => eve || rehearsal || blocks.some((one) => one.app === app))), `${week.monday} without ${apps}`);
  }
  for (const track of plan.tracks) {
    const start = track.state.findIndex((one) => one === "aprendizaje" || one === "perfeccionamiento");
    if (start < 0) continue;
    ok((SKILL[track.id]!.after ?? []).every((id) => (plan.tracks.find((one) => one.id === id)?.state[start] ?? "listo") === "listo"), `${track.id} before its steps`);
  }
  return bad;
}

describe("the macrocycle of a rhythmic group", () => {
  it.each([1, 2, 3, 4])("keeps every rule, whatever the group (%i)", (seed) => {
    const roll = dice(seed);
    const bad: string[] = [];
    for (let k = 0; k < 45; k += 1) {
      const who = ALL[roll(ALL.length)]!;
      const from = plus("2026-09-01", roll(200));
      const main = plus(from, 50 + roll(230));
      const answers = group(who, {
        from,
        main,
        to: plus(main, roll(40)),
        meets: Array.from({ length: roll(3) }, (_, i) => ({ date: plus(main, -14 - i * 17 - roll(9)), name: "Otra" })).filter(({ date }) => date >= from),
        off: roll(3) ? [{ from: plus(from, 40), to: plus(from, 40 + roll(20)), name: "Vacaciones" }] : [],
        days: [[2], [2, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5, 6]][roll(5)]!,
        minutes: [60, 75, 90, 120, 150, 180, 240][roll(7)]!,
        girls: 1 + roll(24),
        exercises: alone(who) ? RHYTHMIC_APPARATUS.filter(() => roll(3) === 0).slice(0, 4) : [RHYTHMIC_APPARATUS[roll(6)]!],
      });
      bad.push(...check(answers, `${seed}.${k} ${who} ${from} ${main} ${answers.days.length}x${answers.minutes} ${answers.exercises}`));
    }
    expect(bad.slice(0, 12)).toEqual([]);
  });

  it.each(ALL)("makes the routine of %s, then its parts, then the halves and the whole one", (who) => {
    const answers = group(who, who === "mxc4" ? { days: [1, 2, 3, 4, 5], minutes: 180 } : Number(who.slice(3)) > 3 || who === "mxc3" ? { days: [1, 2, 4, 5], minutes: 150 } : {});
    expect(check(answers, who)).toEqual([]);
    const { plan } = buildMacroSeason(answers);
    const live = plan.weeks.filter(({ dates, n }) => dates.length && n <= plan.main);
    // The order of the year, but for the weeks before another competition.
    const order = ["elementos", "enlaces", "medio", "completo"];
    const seen = [...new Set(live.map(({ content }) => content!))];
    expect(seen).toEqual(order.filter((one) => seen.includes(one as (typeof seen)[number])));
    expect(sessionsOf(plan, 0)[0]!.blocks.at(-1)).toMatchObject({ app: "EJ", note: expect.stringMatching(/^Montaje/) });
    // More routines by themselves as the day comes, and fewer elements out of them.
    const minutes = (period: string, app: string) => {
      const blocks = live.filter((week) => week.period === period && week.micro === "O").flatMap(({ n }) => sessionsOf(plan, n).flatMap((one) => one.blocks));
      return blocks.filter((one) => one.app === app).reduce((sum, one) => sum + one.minutes, 0) / blocks.reduce((sum, one) => sum + one.minutes, 0);
    };
    expect(minutes("competitivo", "EJ")).toBeGreaterThan(minutes("general", "EJ") + 0.15);
    // The last week is lighter.
    const volume = (n: number) => sumsOf(plan.input.level, sessionsOf(plan, n)).elements;
    expect(volume(plan.main)).toBeLessThan(Math.max(...live.map(({ n }) => volume(n))) * 0.6);
    // And nearly everything is there by then: what is not is said.
    const late = plan.tracks.filter((track) => track.late);
    // The first classes of Mexico prepare two routines from the start: the high throw with the apparatus may be for the next year.
    expect(late.length, late.map(({ id }) => id).join()).toBeLessThanOrEqual(who === "mxi1" || who === "mxi2" ? 3 : 1);
    if (late.length) expect(macroNotes(buildMacroSeason(answers)).join(" ")).toContain("nada entra en el ejercicio sin un 3");
    expect(dScore(plan, "DB").points).toBeGreaterThan(0.5);
  });

  it("has the three exchanges before the first whole routine, and more time together than alone", () => {
    for (const who of ["grc3", "grc4", "grc5", "grc6"] as const) {
      const { plan } = buildMacroSeason(group(who, Number(who.slice(3)) > 4 ? { days: [1, 2, 4, 5], minutes: 150 } : {}));
      const whole = plan.weeks.findIndex(({ content }) => content === "completo");
      for (const { id, state } of plan.tracks.filter((one) => one.id.startsWith("gc-de"))) expect(state[whole], `${who} ${id}`).toBe("listo");
      expect(plan.tracks.some(({ id }) => id === "gk-rot"), who).toBe(Number(who.slice(3)) < 5);
      for (const { n } of plan.weeks.filter(({ dates, period, micro }) => dates.length && period !== "transitorio" && micro === "O")) {
        for (const { blocks } of sessionsOf(plan, n)) expect(blocks.find(({ app }) => app === "CJ")!.minutes, `${who} ${n}`).toBeGreaterThanOrEqual(20);
      }
      const [first] = sessionsOf(plan, 0);
      for (const one of first!.blocks.flatMap(({ work }) => work).filter(({ code }) => code === "DE")) expect(one.how).toBe("por parejas y a poca distancia");
    }
  });

  it("goes up to the whole routines little by little, with a hard day and an easy one", () => {
    const { plan } = buildMacroSeason(group("gri5", { days: [1, 2, 4, 5], minutes: 150, exercises: ["mazas", "aro"] }));
    const weeks = plan.weeks.filter(({ content, micro, dates }) => content === "completo" && micro === "O" && dates.length === 4).map(({ n }) => sessionsOf(plan, n).map(({ blocks }) => blocks.reduce((sum, { full }) => sum + full, 0)));
    expect(weeks[0]).toEqual([2, 2, 2, 2]);
    expect(weeks[1]).toEqual([4, 2, 4, 2]);
    expect(Math.max(...weeks.flat())).toBeLessThanOrEqual(6);
    expect(weeks.slice(1).every(([hard, easy]) => easy! < hard!)).toBe(true);
  });

  /** A head coach counted them: an easy week had more than the ones beside it, and the one before a competition, more than ever. */
  it("has more in a hard week, less in an easy one, and no more routines just before a competition", () => {
    for (const who of ALL) {
      const { plan } = buildMacroSeason(group(who, { days: [1, 2, 4, 5], minutes: 150 }));
      const weeks = plan.weeks.filter(({ dates, period }) => dates.length === 4 && period !== "transitorio").map((week) => ({ ...week, ...sumsOf(plan.input.level, sessionsOf(plan, week.n)) }));
      for (const period of ["general", "especial", "competitivo"]) {
        const mean = (micro: string) => {
          const all = weeks.filter((one) => one.period === period && one.micro === micro).map(({ elements }) => elements);
          return all.length ? all.reduce((sum, one) => sum + one, 0) / all.length : null;
        };
        const [O, R, CH] = [mean("O"), mean("R"), mean("CH")];
        if (O && R) expect(R, `${who} ${period} easy`).toBeLessThan(O * 0.9);
        if (O && CH) expect(CH, `${who} ${period} hard`).toBeGreaterThan(O);
      }
      weeks.forEach((week, i) => {
        const before = weeks.slice(0, i).reverse().find(({ micro, content }) => micro === "O" && content === "completo");
        if (week.micro === "A" && week.content === "completo" && before) expect(week.full, `${who} ${week.monday}`).toBeLessThanOrEqual(before.full * 1.25);
      });
    }
  });

  it("comes back from a holiday in parts, then in halves, and jumps no higher than the routine lets", () => {
    for (const who of ["gri3", "gri5"] as const) {
      const { plan } = buildMacroSeason(group(who));
      for (const { date } of plan.returns.slice(1)) {
        const week = plan.weeks.findIndex(({ dates }) => dates.includes(date));
        if (!["medio", "completo"].includes(plan.weeks[week]!.content!)) continue;
        const next = [week, week + 1].flatMap((n) => sessionsOf(plan, n)).filter((one) => one.date >= date && !one.eve);
        expect(next[0]!.blocks.filter(({ app }) => app === "EJ").every(({ parts, full, half }) => parts && !full && !half), `${who} ${date}`).toBe(true);
        for (const { blocks, date: day } of next) {
          const soft = blocks.some(({ work }) => work.some(({ how }) => how.includes("sin buscar la altura")));
          expect(soft && blocks.some(({ full }) => full), `${who} ${day}`).toBe(false);
        }
      }
    }
  });

  /** At eight years old it came to eighty-four in a day: more than twice what artistic lets. */
  it.each(ALL)("counts the leaps of %s, to both sides, and never goes over four for each year of age", (who) => {
    for (const change of [{ days: [2, 4], minutes: 90 }, {}, { days: [1, 2, 4, 5, 6], minutes: 180 }]) {
      const answers = group(who, change);
      const { plan } = buildMacroSeason(answers);
      const inWhole = specOf(plan.input.level, "DB").reqs.filter(({ code }) => code === "Salto").length;
      const days = plan.weeks.flatMap(({ n }) => sessionsOf(plan, n));
      for (const { date, blocks, barre = [], strength, landings, limit } of days) {
        expect(limit, date).toBeLessThanOrEqual(answers.youngest * 4);
        expect(landings, date).toBeLessThanOrEqual(limit);
        // By hand, and not with the function that trims them.
        let leaps = 0;
        for (const { work, full, half, parts = 0, clean = 0, note = "" } of blocks) {
          if (!note.endsWith("marcados y sin altura")) leaps += full * inWhole + (half * inWhole) / 2 + parts;
          expect(clean, date).toBeLessThanOrEqual(full);
          for (const { ids, sets, reps, how } of work) if (!how.startsWith("marcado") && /^gj-/.test(SKILL[ids[0]!]!.like ?? ids[0]!)) leaps += sets * reps * (/lado/.test(how) ? 2 : 1);
        }
        for (const { name, dose } of barre) if (name === "Saltos de danza por la diagonal") leaps += Number(dose[0]) * 4;
        expect(landings, date).toBeGreaterThanOrEqual(Math.floor(leaps));
        // With no room for them there is no bounding either.
        if (strength.some(({ name }) => name.startsWith("Zancadas seguidas"))) expect(landings, date).toBeGreaterThan(leaps);
      }
      // And they do leap: what is being learnt is not taken away.
      expect(days.filter(({ landings }) => landings > 0).length / days.length, who).toBeGreaterThan(0.5);
      for (const track of plan.tracks.filter(({ id, kind, state }) => /^gj-/.test(id) && kind === "own" && state.includes("aprendizaje"))) {
        const [first, last] = [track.state.indexOf("aprendizaje"), track.state.lastIndexOf("aprendizaje")];
        const worked = plan.weeks.slice(first, last + 1).some(({ n }) => sessionsOf(plan, n).some(({ blocks }) => blocks.some(({ work }) => work.some(({ ids }) => ids.includes(track.id)))));
        expect(worked, `${who} ${track.id}`).toBe(true);
      }
    }
  });

  it("takes from what they already do before what is being learnt, and stands a list with more leaps than a routine holds", () => {
    const many = Object.entries(rhythmic).flatMap(([, rows]) => (rows as Array<[string, number, string, string]>).filter(([, kind]) => kind === 1).slice(0, 12).map(([fig]) => `gr:DB:${fig}`));
    expect(many).toHaveLength(12);
    const answers = group("own-gr" as MacroLevel, { youngest: 6, days: [1, 2, 4, 5], own: { name: "Liga", stage: 3, five: false }, asks: [...many, "gr:DB:2.101", "gr:DB:3.101"], exercises: ["aro", "pelota"] });
    const { plan } = buildMacroSeason(answers);
    for (const { n } of plan.weeks) {
      for (const { date, landings, limit, blocks } of sessionsOf(plan, n)) {
        expect(landings, date).toBeLessThanOrEqual(limit);
        const leaps = blocks.flatMap(({ work }) => work).filter(({ ids }) => /^gj-/.test(SKILL[ids[0]!]!.like ?? ids[0]!));
        const isNew = ({ phase }: (typeof leaps)[number]) => phase === "aprendizaje" || phase === "perfeccionamiento";
        // One that is being learnt goes under its usual dose only when the others are already at the least.
        if (leaps.some((one) => isNew(one) && one.sets === 2 && one.reps < 4 && !one.how.startsWith("de vuelta") && !one.how.startsWith("vuelta"))) expect(leaps.filter((one) => !isNew(one)).every(({ sets, reps }) => sets <= 2 && reps <= 2), date).toBe(true);
      }
    }
  });

  it("writes the barre with its exercises, always from the floor up", () => {
    const { plan } = buildMacroSeason(group("gri5"));
    const order = ["Pliés", "Battements tendus", "Relevés", "Ondas", "Ronds", "Port de bras", "Développés", "Grands", "Sautés"];
    const seen = new Set<string>();
    for (const { n } of plan.weeks.filter(({ dates, period }) => dates.length && period === "general")) {
      for (const { barre } of sessionsOf(plan, n)) {
        const at = barre!.map(({ name }) => order.findIndex((one) => name.startsWith(one)));
        expect(at[0]).toBe(0);
        expect(at).toEqual([...at].sort((a, b) => a - b));
        barre!.forEach(({ name }) => seen.add(name));
      }
    }
    expect(seen.size).toBe(order.length);
    // The very little ones, without what is held in the air.
    const little = buildMacroSeason(group("gri1")).plan;
    expect(sessionsOf(little, 3).flatMap(({ barre }) => barre!.map(({ name }) => name)).join()).not.toMatch(/Développés|Adagio/);
  });

  it("gives its day to the tests and to the control", () => {
    for (const who of ["gri3", "grc4"] as const) {
      const { plan } = buildMacroSeason(group(who));
      const weeks = plan.weeks.filter(({ controls }) => controls.length);
      expect(weeks.length).toBeGreaterThan(3);
      for (const { n, controls } of weeks) {
        const said = sessionsOf(plan, n).flatMap(({ checks }) => checks).join();
        if (controls.includes("Tests físicos")) {
          expect(said).toContain("Tests físicos");
          expect(sessionsOf(plan, n).filter(({ strength }) => strength.some(({ side }) => side === "tests"))).toHaveLength(1);
        }
        if (controls.includes("Control técnico")) expect(said).toContain("de 0 a 4");
      }
    }
  });

  it("counts a mistake less as the day comes, and more routines that have to be clean", () => {
    const { plan } = buildMacroSeason(group("gri3"));
    const routines = (period: string) =>
      plan.weeks.filter((week) => week.period === period && week.micro === "O" && week.content === "completo").flatMap(({ n }) => sessionsOf(plan, n).flatMap(({ blocks }) => blocks.filter(({ full }) => full)));
    expect(new Set(routines("especial").map(({ faults }) => faults))).toEqual(new Set([5]));
    expect(new Set(routines("competitivo").map(({ faults }) => faults))).toEqual(new Set([3]));
    expect(routines("competitivo").every(({ full, clean }) => clean === Math.max(1, full - 1))).toBe(true);
  });

  it("prepares two routines at once, and changes them without touching the weeks behind", () => {
    const one = group("gri5");
    expect(one.exercises).toEqual(usualExercises("gri5"));
    const both = macroAnswersFrom({ ...one, exercises: ["mazas", "aro"] }, one, "2027-01-13");
    expect(both.past).toEqual([{ until: "2027-01-11", was: { exercises: ["mazas"] } }]);
    expect(macroAnswersSchema.parse(JSON.parse(JSON.stringify(both)))).toEqual(both);
    const season = buildMacroSeason(both);
    const labels = (n: number) => new Set(sessionsOf(season.weeks[n]!.plan, n).flatMap(({ blocks }) => blocks.flatMap(({ label }) => label ?? [])));
    expect([...labels(3)]).toEqual(["Ejercicio de mazas"]);
    expect([...labels(22)].sort()).toEqual(["Ejercicio de aro", "Ejercicio de mazas"]);
  });

  it("reads what was saved before there was rhythmic, and gives artistic no apparatus", () => {
    const { exercises: _none, ...old } = { ...group("gri3"), who: "base4" as const, past: [{ until: "2026-10-05", was: { girls: 9 } }] };
    const read = macroAnswersSchema.parse(old);
    expect(read.exercises).toEqual([]);
    expect(read.past).toEqual([{ until: "2026-10-05", was: { girls: 9 } }]);
  });

  it("goes to the plan of the class: the barre first, and the apparatus of each routine", () => {
    for (const who of [...ALONE_LEVELS, ...GROUP_LEVELS]) {
      const answers = group(who);
      for (const { dates } of buildMacroSeason(answers).weeks.filter(({ n }) => n % 4 === 1)) {
        for (const date of dates.slice(0, 1)) {
          const { plan, session } = macroDay(answers, date, 120)!;
          expect(plan.blocks.length).toBeLessThanOrEqual(BLOCKS_MAX);
          expect(plan.blocks.every(({ content, durationMinutes }) => content && content.length <= BLOCK_CONTENT_MAX && durationMinutes > 0), `${who} ${date}`).toBe(true);
          expect(plan.blocks.reduce((sum, { durationMinutes }) => sum + durationMinutes, 0)).toBe(lengthOf(session));
          expect([...new Set(plan.blocks.map(({ kind }) => kind))].slice(0, 2)).toEqual(["warmup", "choreography"]);
          expect(plan.blocks.every(({ discipline, apparatus }) => planApparatusBelongsToDiscipline(discipline, apparatus)), `${who} ${date}`).toBe(true);
        }
      }
    }
    const { plan } = macroDay(group("gri3"), "2027-02-10", 120)!;
    expect(new Set(plan.blocks.flatMap(({ apparatus }) => apparatus ?? []))).toEqual(new Set(["freehand", "hoop"]));
  });

  it("says that a rest of ten weeks is too long", () => {
    expect(macroNotes(buildMacroSeason(group("gri3", { to: "2027-06-25" }))).join(" ")).toMatch(/Quedan 1\d semanas después de competir/);
    expect(macroNotes(buildMacroSeason(group("gri3"))).join(" ")).not.toContain("después de competir");
  });
});
