import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { daysBetween, mondayOf, plus, weekday } from "@/modules/group-season/domain/dates";
import { choicesFor } from "@/modules/group-season/domain/macro/code";
import list from "@/modules/group-season/domain/macro/code-elements.json";
import {
  ANSWERS_BYTES_MOST,
  BASE_LEVELS,
  buildMacroSeason,
  bytesOf,
  endingMarks,
  macroAnswersFrom,
  macroAnswersSchema,
  withMark,
  withPick,
  type MacroAnswers,
} from "@/modules/group-season/domain/macro/answers";
import { lengthOf, macroDay } from "@/modules/group-season/domain/macro/day";
import { buildMacro, dScore, partsOf, phaseOf, type Macro, type MacroInput, type Period } from "@/modules/group-season/domain/macro/macro";
import { FLIES, landingsOf, sessionsOf, sumsOf } from "@/modules/group-season/domain/macro/micro";
import { APPS, appsOf, RFEG_BASE, SKILL, skillsOf, specOf, type Level } from "@/modules/group-season/domain/macro/programme";
import { RFEG_GAM } from "@/modules/group-season/domain/macro/programme-men";
import { BLOCK_CONTENT_MAX, BLOCKS_MAX } from "@/modules/session-plans/domain/session-plan";

const OFF = [
  { from: "2026-10-12", to: "2026-10-12", name: "Fiesta" },
  { from: "2026-12-07", to: "2026-12-08", name: "Puente" },
  { from: "2026-12-23", to: "2027-01-07", name: "Navidad" },
  { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" },
];
/** A group of each level, with the hours it usually has. */
const usual = (i: number, change: Partial<MacroInput> = {}): MacroInput => ({
  levels: RFEG_BASE,
  level: RFEG_BASE[i]!,
  from: "2026-09-07",
  to: "2027-07-16",
  youngest: 7 + i,
  girls: 6,
  meets: [
    { date: "2027-02-20", name: "Control de club", kind: "control" },
    { date: "2027-05-08", name: "Autonómico", kind: "control" },
    { date: "2027-06-21", name: "Nacional Base", kind: "principal" },
  ],
  days: i < 2 ? [2, 4] : i < 3 ? [1, 3, 5] : i < 5 ? [1, 2, 4, 5] : [1, 2, 3, 4, 5],
  minutes: i < 3 ? 120 : i < 7 ? 150 : 180,
  off: OFF,
  marks: {},
  controls: [],
  picks: {},
  ...change,
});
const base4: MacroAnswers = {
  who: "base4",
  programme: "rfeg-2027",
  from: "2026-09-07",
  to: "2027-07-16",
  main: "2027-06-21",
  name: "Nacional Base",
  meets: [{ date: "2027-02-20", name: "Control de club" }, { date: "2027-05-08", name: "Autonómico" }],
  off: OFF,
  days: [1, 2, 4, 5],
  minutes: 150,
  girls: 6,
  youngest: 10,
  picks: {},
  exercises: [], own: null, asks: [],
  controls: [],
  past: [],
};

/** Always the same ones, and really different: mulberry32. */
function dice(seed: number) {
  return (sides: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  };
}
/** What breaks a rule, said with the group it happens in. */
function rules() {
  const bad = new Set<string>();
  return { bad, ok: (fine: unknown, what: string) => void (fine || bad.size > 12 || bad.add(what)) };
}

describe("the programme of the RFEG", () => {
  it("has the ten Base levels, with the four apparatus and every skill it names", () => {
    const { bad, ok } = rules();
    const loop = (id: string, path: string[] = []): boolean => path.includes(id) || (SKILL[id]!.after ?? []).some((one) => loop(one, [...path, id]));
    expect(RFEG_BASE.map(({ name, page }) => [name, page])).toEqual(Array.from({ length: 10 }, (_, i) => [`Base ${i + 1}`, i + 5]));
    for (const level of RFEG_BASE) {
      for (const app of APPS) {
        const { reqs, comp = [], bonus } = specOf(level, app);
        for (const id of [...reqs.flatMap(({ skills }) => skills), ...comp, ...bonus.flatMap((one) => one.id ?? [])]) {
          ok(SKILL[id], `${level.id}: ${id} does not exist`);
          ok(!loop(id), `${id} needs itself`);
          ok(!SKILL[id]!.pick || choicesFor(id, level).some(({ fig }) => fig === (level.propose?.[id] ?? SKILL[id]!.fig)), `${level.id}: ${id} proposes what cannot be chosen`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  });

  it("is of the same document, page and levels as the official template of the club", () => {
    const official = JSON.parse(readFileSync("src/modules/skill-levels/data/federation/rfeg-2027/gaf.json", "utf8")) as { documentDate: string; levels: Array<{ name: string; page: number }> };
    expect(official.documentDate).toBe("2026-10-14");
    expect(official.levels.map(({ name, page }) => [name.replace("Nivel ", ""), page])).toEqual(RFEG_BASE.map(({ name, page }) => [name, page]));
  });

  it("chooses from the elements of the library, with their number, value and name", () => {
    for (const [app, all] of Object.entries(list)) {
      const library = JSON.parse(readFileSync(`src/modules/element-library/data/fig-wag-2025-2028/${app}.json`, "utf8")) as {
        elements: Array<{ figReference: string; group: string; valueLetter?: string; valuePoints?: number; shortName: string }>;
      };
      const value = (one: (typeof library.elements)[number]) => one.valueLetter ?? one.valuePoints!.toFixed(2).replace(".", ",");
      expect(all).toEqual(library.elements.map((one) => [one.figReference, Number(one.group), value(one), one.shortName]));
    }
  });
});

/** Everything that has to be true of any plan, counted from outside. */
function check(input: MacroInput, tag: string, ok: (fine: unknown, what: string) => void): { macro: Macro; load: Record<string, number[]> } {
  const macro = buildMacro(input);
  const day = input.meets.find(({ kind }) => kind === "principal")!.date;
  const live = macro.weeks.filter((week) => week.dates.length || week.meets.length);
  const order = ["general", "especial", "competitivo", "transitorio"];
  ok(live.every((week) => week.period && week.micro && week.content && week.meso !== undefined), `${tag}: a week without its kind`);
  ok(live.every((week, i) => !i || order.indexOf(week.period!) >= order.indexOf(live[i - 1]!.period!)), `${tag}: periods out of order`);
  ok(!macro.weeks.some(({ dates }) => dates.includes(day)), `${tag}: trains on the day`);
  ok(!macro.weeks[macro.main]!.dates.some((date) => date > day), `${tag}: trains after the day, that week`);
  ok(macro.weeks.filter(({ dates }) => dates.some((date) => date >= plus(day, -3) && date < day)).every(({ micro }) => micro === "C"), `${tag}: the three days before are not easy (${weekday(day)})`);
  for (const track of macro.tracks) {
    const start = track.state.findIndex((one) => one === "aprendizaje" || one === "perfeccionamiento");
    ok(track.state.length === macro.weeks.length, `${tag}: ${track.id} without all its weeks`);
    if (start < 0) continue;
    ok((SKILL[track.id]!.after ?? []).every((one) => (macro.tracks.find(({ id }) => id === one)?.state[start] ?? "listo") === "listo"), `${tag}: ${track.id} before its steps`);
    ok(macro.weeks[start]!.micro === "O" && macro.weeks[start]!.period !== "competitivo", `${tag}: ${track.id} starts in a week ${macro.weeks[start]!.micro}`);
    // What the level asks for goes first on its apparatus.
    if (track.kind === "own" || track.kind === "step" || track.app === "FX") continue;
    const waiting = macro.tracks.filter((one) => one.app === track.app && (one.kind === "own" || one.kind === "step") && one.state[start] === "espera" && one.state.slice(0, start).every((state) => state === "espera"));
    ok(!waiting.some((one) => (SKILL[one.id]!.after ?? []).every((id) => (macro.tracks.find((other) => other.id === id)?.state[start] ?? "listo") === "listo")), `${tag}: ${track.id} before ${waiting[0]?.id}`);
  }
  const lives = macro.weeks.filter((week) => week.dates.length && week.period !== "transitorio");
  ok(!lives.some((week, i) => i && !week.rest && week.micro === "R" && lives[i - 1]!.micro === "R"), `${tag}: two weeks to recover in a row`);
  ok(!macro.weeks.some(({ controls, sunday }) => controls.includes("Tests físicos") && input.meets.some(({ date }) => date > sunday && daysBetween(sunday, date) < 21)), `${tag}: physical tests just before competing`);
  // From outside: how many times each apparatus has been done since ten days or more without class.
  const dates = macro.weeks.flatMap((week) => week.dates);
  const back = (date: string) => dates.filter((one, i) => one <= date && (!i || daysBetween(dates[i - 1]!, one) >= 10)).at(-1)!;
  const done = new Map<string, number>();
  const drilled = new Map<string, string>();
  const totals: number[] = [];
  const nextMeet = (date: string) => input.meets.map((meet) => meet.date).filter((one) => one > date).sort()[0];
  const load: Record<string, number[]> = {};
  for (const week of macro.weeks.filter(({ dates }) => dates.length)) {
    const sessions = sessionsOf(macro, week.n);
    const parts = partsOf(macro, week.period as Period);
    const working = sessions.filter(({ eve }) => !eve);
    const apps = appsOf(input.level);
    /** The last class: ten minutes on each apparatus, or five when there is no time. */
    const short = 20 + apps.length * (input.minutes >= 20 + apps.length * 10 ? 10 : 5);
    (load[week.period!] ??= []).push(sumsOf(input.level, sessions).elements / week.dates.length);
    ok(parts.F + parts.T + parts.A === 100, "the parts do not add up");
    ok(!macro.tracks.some((track) => track.kind === "next" && ["medio", "completo"].includes(phaseOf(macro, track, week.n) ?? "")), `${tag}: the next level inside the routine`);
    for (const session of sessions) {
      const { eve, rehearsal, landings, limit, blocks, physical, strength } = session;
      const at = `${tag}: ${session.date}`;
      const away = daysBetween(back(session.date), session.date);
      const meet = nextMeet(session.date);
      ok(eve === Boolean(meet && daysBetween(session.date, meet) <= 4 && !dates.some((date) => date > session.date && date < meet)), `${at} is ${eve ? "" : "not "}the last one before competing`);
      ok(limit <= landingsOf(input.youngest) * (away < 7 ? 0.31 : away < 14 ? 0.46 : away < 21 ? 0.61 : 1) + 1, `${at} a limit of ${limit} after ${away} days`);
      ok(landings <= limit + 1, `${at} ${landings} landings of ${limit}`);
      ok(!eve || !input.meets.some(({ date }) => date === plus(session.date, 1)) || !blocks.some(({ full, half }) => full || half), `${at} routines the day before`);
      // In the week of a competition, the third class and the ones near the day are shorter: and it is said.
      const brief = lengthOf(session) < input.minutes;
      ok(eve ? lengthOf(session) === short : lengthOf(session) === input.minutes || (brief && week.micro === "C" && session.physical <= 10), `${at} lasts ${lengthOf(session)}`);
      ok(brief === session.checks.some((one) => one.startsWith("Clase corta")), `${at} is ${brief ? "" : "not "}short and does not say so`);
      ok(session.care.length === (eve ? 2 : 3), `${at} without its prevention`);
      ok(blocks.every(({ minutes }) => minutes >= 5), `${at} an apparatus without time`);
      ok(new Set(blocks.map(({ app }) => app)).size === blocks.length, `${at} the same apparatus twice`);
      ok(eve || rehearsal ? blocks.length === apps.length && !strength.length : blocks.length >= 2 && physical >= 10 && strength.length >= 2, `${at} apparatus or strength missing`);
      for (const { work } of blocks) for (const { ids, how } of work) if (how !== "progresión, sin recepción") ids.forEach((id) => drilled.set(id, session.date));
      for (const { app, without, full, half } of blocks) {
        if (app === "VT" || !(full || half)) continue;
        const cold = macro.tracks.filter(({ id, app: of, kind, state, said }) => of === app && kind === "own" && state[week.n] === "listo" && SKILL[id]!.impact && SKILL[id]!.family === "acro" && !without.includes(said) && !(drilled.has(id) && daysBetween(drilled.get(id)!, session.date) <= 7));
        ok(!cold.length, `${at} ${cold[0]?.id} in the routine without having been drilled`);
      }
      for (const { app, work, full, half, pending } of blocks) {
        ok(work.length || full || half || pending.length, `${at} ${app} empty`);
        ok(work.every(({ sets, names }) => sets >= (eve ? 1 : 2) && sets <= 8 && names.every(Boolean)), `${at} ${app} sets`);
        ok(app === "VT" || work.every(({ ids, sets, reps }) => !ids.some((id) => SKILL[id]!.impact) || sets * reps <= 12), `${at} ${app} too many falls`);
        ok(app !== "VT" || work.reduce((sum, { sets, ids }) => sum + sets * ids.length, 0) <= 16, `${at} too many vaults`);
        ok(!work.some(({ kind }) => kind === "next") || week.content === "elementos" || week.content === "enlaces", `${at} the next level beside routines`);
        ok(app === "VT" || !(eve || week.micro === "C") || !work.some(({ phase }) => phase === "aprendizaje" || phase === "perfeccionamiento"), `${at} something not ready in the week of a competition`);
        const times = (done.get(`${app} ${back(session.date)}`) ?? 0) + 1;
        done.set(`${app} ${back(session.date)}`, times);
        if (away >= 14 || times > 2) continue;
        ok(!full && !work.some(({ ids }) => ids.some((id) => FLIES.test(id))), `${at} ${app} flies or does whole routines just back`);
        ok(!work.some(({ ids, phase }) => (phase === "aprendizaje" || phase === "perfeccionamiento") && ids.some((id) => SKILL[id]!.impact)), `${at} ${app} learns to land just back`);
      }
    }
    const landed = sessions.reduce((sum, { landings }) => sum + landings, 0);
    ok(landed <= Math.max(landingsOf(input.youngest), 1.35 * Math.max(0, ...totals.slice(-3))) + sessions.length * 6 + 1, `${tag}: ${week.monday} ${landed} landings after ${totals.slice(-3)}`);
    totals.push(landed);
    // SOURCED: none the day before, and near the day two of strength at most.
    ok(week.micro !== "C" || sessions.filter(({ strength }) => strength.some(({ side }) => side === "general" || side === "especial")).length <= 2, `${tag}: ${week.monday} too much strength near the day`);
    for (const { date, strength, stretch, physical } of sessions) {
      if (!strength.some(({ side }) => side === "especial")) continue;
      const many = (side: string) => strength.filter((one) => one.side === side).length;
      ok(many("general") >= 1 && many("general") <= 4, `${tag}: ${date} ${many("general")} general exercises`);
      ok(new Set(strength.map(({ name }) => name)).size === strength.length, `${tag}: ${date} the same exercise twice`);
      ok(strength.every(({ dose }) => /^\d+ × \d+( s| m)?(, cada lado)?$|^\d+ subidas?$|^\d+ min$/.test(dose)), `${tag}: ${date} a dose that is not one: ${strength.map(({ dose }) => dose)}`);
      ok(physical < 15 || strength.length >= 3, `${tag}: ${date} ${strength.length} exercises in ${physical} minutes`);
      ok(stretch.every(({ dose }) => /^[23] × (30|15|5|8|10) s$/.test(dose)), `${tag}: ${date} stretches ${stretch.map(({ dose }) => dose)}`);
    }
    if (working.length >= 2 && sessions.reduce((sum, { blocks }) => sum + blocks.length, 0) >= apps.length) ok(apps.every((app) => sessions.some(({ blocks }) => blocks.some((one) => one.app === app))), `${tag}: ${week.monday} an apparatus missing`);
    if (working.length >= 4) ok(sessions.filter(({ blocks }) => blocks.some(({ app }) => app === "VT")).length >= 2, `${tag}: ${week.monday} one day of vault`);
  }
  return { macro, load };
}

describe("the macrocycle of any group, counted from outside", () => {
  it.each([1, 2, 3, 4, 5, 6].flatMap((seed) => (["femenina", "masculina"] as const).map((sport) => [seed, sport] as const)))("keeps every rule, whatever the group (%i, %s)", (seed, sport) => {
    const roll = dice(seed);
    const { bad, ok } = rules();
    const levels: readonly Level[] = sport === "femenina" ? RFEG_BASE : RFEG_GAM;
    for (let k = 0; k < 70; k += 1) {
      const level = levels[roll(levels.length)]!;
      const from = plus("2026-09-01", roll(130));
      // From a competition in a few days to one in ten months.
      const main = plus(from, k % 5 ? 60 + roll(240) : roll(40));
      const input: MacroInput = {
        levels,
        level,
        from,
        to: plus(main, roll(40)),
        youngest: 3 + roll(16),
        girls: 1 + roll(24),
        picks: Object.fromEntries(skillsOf(level).flatMap(({ id }) => { const all = choicesFor(id, level); return all.length && roll(3) === 0 ? [[id, all[roll(all.length)]!.fig]] : []; })),
        meets: [
          { date: main, name: "P", kind: "principal" },
          ...Array.from({ length: roll(4) }, () => ({ date: plus(main, -1 - roll(90)), name: "C", kind: "control" as const })).filter(({ date }) => date >= from),
        ],
        days: [[6], [2, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 7]][roll(6)]!,
        minutes: [60, 75, 90, 120, 150, 180, 240][roll(7)]!,
        off: roll(8) ? OFF : [{ from: "2026-09-01", to: "2027-08-31", name: "Obras" }],
        marks: Object.fromEntries(skillsOf(level).filter(() => roll(4) === 0).map(({ id }) => [id, roll(5)])),
        controls: Array.from({ length: roll(3) }, () => ({ on: plus(from, roll(200)), marks: Object.fromEntries(skillsOf(level).filter(() => roll(6) === 0).map(({ id }) => [id, roll(5)])) })),
      };
      check(input, `${level.id} ${from} ${main} ${input.days.length}x${input.minutes}`, ok);
    }
    expect([...bad]).toEqual([]);
  }, 30_000);

  it.each(BASE_LEVELS.map((who, i) => [who, i] as const))("gives %s a year that goes up, lets go before the day and arrives", (_, i) => {
    const { bad, ok } = rules();
    const input = usual(i);
    const { macro, load } = check(input, input.level.id, ok);
    const volume = (n: number) => sumsOf(input.level, sessionsOf(macro, n));
    const mean = (all: readonly number[]) => (all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0);
    const weeks = macro.weeks.filter(({ dates }) => dates.length);
    if (i < 8) {
      ok(macro.reqs.every(({ late }) => !late), "something does not arrive with the hours of its level");
      const top = Math.max(...weeks.map(({ n }) => volume(n).elements));
      ok(volume(macro.main - 1).elements <= top * 0.65, "the last week is not lighter");
      // With two or three sessions a week there is little to take off: only the week of the day.
      if (input.days.length > 3) ok(mean(load.competitivo!) < Math.max(...load.especial!) * 0.95, "the competitive period is not lighter");
      const full = (micro: string) => mean(weeks.filter((week) => week.period === "competitivo" && week.micro === micro && week.dates.length === input.days.length).map(({ n }) => volume(n).full));
      ok(full("O") > full("A") && full("A") >= full("C"), "whole routines do not go down towards the day");
      for (const week of weeks) {
        const before = macro.weeks[week.n - 1];
        if (week.micro !== "R" || week.period === "transitorio" || !before || before.micro === "C" || before.rest || before.dates.length !== week.dates.length) continue;
        ok(volume(week.n).elements <= volume(before.n).elements * 0.75, `${week.monday} recovers with as much as the week before`);
      }
      for (const { date } of input.meets) ok(weeks.some((week) => week.sunday < date && week.content === "completo"), `${date} without whole routines before`);
    }
    // What is being learnt is trained nearly every week.
    for (const { id, state } of macro.tracks) {
      const app = macro.tracks.find((one) => one.id === id)!.app;
      const back = (n: number) => [0, 1].some((k) => macro.weeks[n - k]?.rest) || n < 2;
      // Not the weeks in which that apparatus has no class, nor what lands when they have just come back.
      const learning = weeks.filter((week) => !(SKILL[id]!.impact && back(week.n)) && sessionsOf(macro, week.n).some(({ blocks }) => blocks.some((one) => one.app === app)) && (state[week.n] === "aprendizaje" || state[week.n] === "perfeccionamiento") && week.period !== "competitivo" && week.period !== "transitorio");
      const trained = learning.filter(({ n }) => sessionsOf(macro, n).some(({ blocks }) => blocks.some(({ work }) => work.some(({ ids }) => ids.includes(id)))));
      ok(learning.length < 3 || trained.length >= learning.length * 0.5, `${id} gets better in ${learning.length} weeks and is trained in ${trained.length}`);
    }
    // In the last month nothing that they already do is left out of the routines.
    if (i < 8) {
      for (const week of weeks.filter(({ n }) => n <= macro.main && n > macro.main - 5)) {
        const ready = new Set(macro.tracks.filter(({ state }) => state[week.n] === "listo").map(({ said }) => said));
        for (const { date, blocks } of sessionsOf(macro, week.n)) for (const { app, without } of blocks) ok(!without.some((name) => ready.has(name)), `${date} ${app} without ${without.filter((name) => ready.has(name))}`);
      }
    }
    // What was not in the rehearsal does not come in that week, neither in the routine nor by itself.
    for (const week of weeks.filter(({ micro }) => micro === "A")) {
      const rehearsal = sessionsOf(macro, week.n).find((one) => one.rehearsal);
      for (let n = week.n + 1; rehearsal && macro.weeks[n]?.micro === "C"; n += 1) {
        for (const { date, blocks } of sessionsOf(macro, n)) {
          const vaults = (of: typeof blocks) => of.filter(({ app }) => app === "VT").flatMap(({ work }) => work.flatMap(({ names }) => names));
          ok(vaults(blocks).every((name) => vaults(rehearsal.blocks).includes(name)), `${date} vaults ${vaults(blocks)}, and the rehearsal was with ${vaults(rehearsal.blocks)}`);
          for (const { app, without, half, full, work } of blocks.filter((one) => one.app !== "VT")) {
            for (const name of rehearsal.blocks.find((one) => one.app === app)!.without) {
              ok(!(half || full) || without.includes(name), `${date} ${name} in the routine, and it was not in the rehearsal`);
              ok(!work.some(({ names, code }) => names.includes(name) && code !== "Salida"), `${date} ${name} drilled, and it was not in the rehearsal`);
            }
          }
        }
      }
    }
    // Nobody competes without having trained a dismount.
    for (const app of ["UB", "BB"] as const) {
      const spec = input.level.spec[app];
      if (!spec.comp && !spec.reqs.some(({ code }) => code === "Salida")) continue;
      ok(weeks.some((week) => week.period === "competitivo" && sessionsOf(macro, week.n).some(({ blocks }) => blocks.some((one) => one.app === app && one.work.some(({ code }) => code === "Salida")))), `${app}: no dismount before the day`);
    }
    // The last vault, at most four days before; and at least half of the special period, with weeks to work in.
    const vaults = weeks.filter(({ n }) => n <= macro.main).flatMap(({ n }) => sessionsOf(macro, n)).filter(({ blocks }) => blocks.some(({ app }) => app === "VT"));
    if (input.days.length > 3) ok(vaults.at(-1)!.date >= plus("2027-06-21", -4), `last vault on ${vaults.at(-1)!.date}`);
    const middle = weeks.filter(({ monday }) => monday >= "2027-01-11" && monday <= "2027-04-26");
    ok(middle.filter(({ micro }) => micro === "O" || micro === "CH").length >= middle.length / 2, `too many easy weeks: ${middle.map(({ micro }) => micro).join("-")}`);
        // A dismount is trained every week that there are routines, if there is time for two days or more.
    for (const week of weeks.filter(({ content, dates }) => (content === "medio" || content === "completo") && dates.length > 1)) {
      const sessions = sessionsOf(macro, week.n);
      for (const app of ["UB", "BB"] as const) {
        const spec = input.level.spec[app];
        if (!spec.comp && !spec.reqs.some(({ code }) => code === "Salida")) continue;
        const blocks = sessions.filter(({ eve }) => !eve).flatMap((session) => session.blocks.filter((one) => one.app === app));
        // In the month after a holiday the landings are few, and what is not drilled is out of the routine.
        if ([0, 1, 2, 3, 4].some((k) => macro.weeks[week.n - k]?.rest) || week.micro === "C" || !blocks.length) continue;
        ok(blocks.some(({ work }) => work.some(({ code }) => code === "Salida")), `${week.monday} ${app} without its dismount`);
      }
    }
    expect([...bad]).toEqual([]);
  });

  it("adds up the D score of what arrives, and leaves out what does not", () => {
    const macro = buildMacro(usual(3));
    expect(APPS.map((app) => dScore(macro, app).points)).toEqual([2.5, 2, 2, 2]);
    expect(APPS.reduce((sum, app) => sum + dScore(macro, app).bonus, 0)).toBeCloseTo(0.3);
    const late = buildMacro(usual(3, { from: "2027-05-24", days: [2] }));
    expect(late.tracks.some((track) => track.late)).toBe(true);
    expect(APPS.reduce((sum, app) => sum + dScore(late, app).points!, 0)).toBeLessThan(8.5);
    // Where she composes the routine there is no number to promise.
    expect(dScore(buildMacro(usual(9)), "FX")).toMatchObject({ rc: 0, points: null });
  });
});

describe("the season of a group that competes", () => {
  const today = "2027-01-13";
  const now = mondayOf(today);
  const shape = (answers: MacroAnswers, before: string) => {
    const { weeks } = buildMacroSeason(answers);
    return weeks.filter(({ monday }) => monday < before).map(({ plan, ...week }) => ({ ...week, sessions: sessionsOf(plan, week.n) }));
  };
  const until = buildMacroSeason(base4).weeks.findIndex(({ monday }) => monday === now);

  it("goes on from what she marks, and never changes the weeks behind", () => {
    const marked = withMark(withMark(base4, "fx-flic1", 3, today), "fx-quinta", 0, today);
    expect(marked.controls).toEqual([{ on: today, marks: { "fx-flic1": 3, "fx-quinta": 0 } }]);
    expect(shape(marked, now)).toEqual(shape(base4, now));
    const { plan } = buildMacroSeason(marked);
    expect(plan.tracks.find(({ id }) => id === "fx-flic1")!.state[until]).toBe("listo");
    expect(plan.tracks.find(({ id }) => id === "fx-quinta")!.mark[until]).toBe(0);
    expect(plan.tracks.find(({ id }) => id === "fx-quinta")!.late).not.toBe(buildMacroSeason(base4).plan.tracks.find(({ id }) => id === "fx-arco")?.late ?? true);
  });

  it("opens again what no longer comes out", () => {
    const { plan } = buildMacroSeason(withMark(base4, "bb-rol", 1, today));
    const { state } = plan.tracks.find(({ id }) => id === "bb-rol")!;
    expect(state[until - 1]).toBe("listo");
    expect(state[until]).not.toBe("listo");
    expect(state.slice(until).some((one) => one === "aprendizaje" || one === "perfeccionamiento")).toBe(true);
  });

  it("keeps what is behind as it was when the data changes, and goes on from what there is", () => {
    const changed = macroAnswersFrom({ ...base4, days: [2, 4], minutes: 90, main: "2027-05-30", meets: [] }, base4, today);
    expect(changed.past).toEqual([{ until: now, was: { days: [1, 2, 4, 5], minutes: 150, main: "2027-06-21", meets: base4.meets } }]);
    expect(macroAnswersSchema.safeParse(changed).success).toBe(true);
    expect(shape(changed, now)).toEqual(shape(base4, now));
    const season = buildMacroSeason(changed);
    expect(season.weeks.filter(({ monday }) => monday >= now).every(({ dates }) => dates.every((date) => [2, 4].includes(weekday(date))))).toBe(true);
    const before = buildMacroSeason(base4).plan;
    for (const { id, mark } of season.plan.tracks) {
      const then = before.tracks.find((one) => one.id === id);
      if (then) expect(mark[until], id).toBeCloseTo(then.mark[until]!);
    }
    // A second change in the same week is the same change, and going back leaves nothing.
    const again = macroAnswersFrom({ ...changed, girls: 9 }, changed, plus(now, 5));
    expect(again.past).toEqual([{ until: now, was: { ...changed.past[0]!.was, girls: 6 } }]);
    expect(macroAnswersFrom({ ...base4, past: again.past }, again, today).past).toEqual([]);
    // One in another week goes on top, and the two behind stay.
    const later = "2027-02-24";
    const third = macroAnswersFrom({ ...changed, who: "base3" }, changed, later);
    expect(third.past).toHaveLength(2);
    expect(shape(third, mondayOf(later))).toEqual(shape(changed, mondayOf(later)));
    expect(buildMacroSeason(third).plan.input.level.id).toBe("B3");
  });

  it("keeps what is behind when the holidays ahead change, and when she tries one element and goes back", () => {
    const more = { from: "2027-02-01", to: "2027-02-14", name: "Obras" };
    for (const off of [[...OFF, more], OFF.slice(0, 3), []]) {
      const changed = macroAnswersFrom({ ...base4, off }, base4, today);
      expect(shape(changed, now)).toEqual(shape(base4, now));
      expect(changed.past).toEqual([{ until: now, was: { off: OFF } }]);
    }
    let answers = withPick({ ...base4, who: "base8" }, "vt-fig", "1.02", "2026-09-08");
    answers = withMark(withMark(answers, "vt-fig", 2, "2026-10-06"), "vt-fig", 3, "2026-11-10");
    const there = withPick(answers, "vt-fig", "1.21", today);
    const back = withPick(there, "vt-fig", "1.02", today);
    expect(back.controls).toEqual(answers.controls);
    for (const one of [there, back]) expect(shape(one, now)).toEqual(shape(answers, now));
  });

  it("does not leave half way what they were learning when the data change", () => {
    for (const [today, change] of [["2026-10-20", { girls: 9 }], ["2026-12-27", { off: [...OFF, { from: "2027-04-05", to: "2027-04-05", name: "Fiesta" }] }], ["2027-02-03", { minutes: 140 }]] as const) {
      const before = buildMacroSeason(base4).plan;
      const after = buildMacroSeason(macroAnswersFrom({ ...base4, ...change, off: "off" in change ? [...change.off] : base4.off }, base4, today)).plan;
      const n = before.weeks.findIndex(({ monday }) => monday === mondayOf(today));
      const learning = before.tracks.filter(({ state }) => state[n] === "aprendizaje" || state[n] === "perfeccionamiento");
      expect(learning.length, today).toBeGreaterThan(1);
      for (const { id } of learning) {
        const { state } = after.tracks.find((one) => one.id === id)!;
        for (const k of [n, n + 1, n + 2]) expect(state[k], `${id} in week ${k + 1}, changed on ${today}`).not.toBe("espera");
      }
    }
  });

  it("whatever she does in the year, one thing after another, the weeks behind stay", () => {
    const { bad, ok } = rules();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const roll = dice(seed);
      let answers: MacroAnswers = { ...base4, who: BASE_LEVELS[roll(10)]! };
      let date = "2026-09-20";
      for (let k = 0; k < 9; k += 1) {
        date = plus(date, 1 + roll(24));
        const monday = mondayOf(date);
        const { tracks } = buildMacroSeason(answers).plan;
        const track = tracks[roll(tracks.length)]!;
        const choices = choicesFor(track.id, buildMacroSeason(answers).plan.input.level);
        const change = (form: Partial<MacroAnswers>) => macroAnswersFrom({ ...answers, ...form }, answers, date);
        const next = [
          () => withMark(answers, track.id, roll(5), date),
          () => (choices.length ? withPick(answers, track.id, choices[roll(choices.length)]!.fig, date) : withMark(answers, track.id, 3, date)),
          () => change({ days: [[1, 3], [2, 4, 6], [1, 2, 3, 4, 5]][roll(3)]! }),
          () => change({ off: [...answers.off.slice(roll(3)), { from: plus(date, 10), to: plus(date, 10 + roll(20)), name: "Sin clase" }] }),
          () => change({ who: BASE_LEVELS[roll(10)]!, youngest: 6 + roll(9) }),
          () => change({ main: plus("2027-05-20", roll(50)), meets: roll(2) ? [] : [{ date: "2027-03-13", name: "Otra" }] }),
        ][roll(6)]!();
        const what = `${seed}.${k} ${date}`;
        ok(macroAnswersSchema.safeParse(next).success, `${what}: cannot be saved`);
        ok(JSON.stringify(shape(next, monday)) === JSON.stringify(shape(answers, monday)), `${what}: what is behind changed`);
        answers = next;
      }
    }
    expect([...bad]).toEqual([]);
  }, 30_000);

  it("does not change the vault until she says so: the one before stays beside it", () => {
    const vaults = (answers: MacroAnswers, monday: string) => {
      const { weeks } = buildMacroSeason(answers);
      const one = weeks.find((week) => week.monday === monday)!;
      return sessionsOf(one.plan, one.n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "VT").map(({ work, unseen }) => ({ names: work.flatMap(({ names }) => names), unseen })));
    };
    const [old, fresh] = ["Paloma a caer de espaldas", "Medio con repulsión a caer de pie"];
    for (const { names, unseen } of vaults(base4, "2027-05-24")) {
      expect(names).toContain(old);
      expect(unseen).toEqual(names.includes(fresh) ? [fresh] : []);
    }
    expect(vaults(base4, "2027-05-24").some(({ names }) => names.includes(fresh))).toBe(true);
    for (const { names, unseen } of vaults(withMark(base4, "medio-pie", 3, "2027-05-04"), "2027-05-24")) {
      expect(names).toEqual([fresh]);
      expect(unseen).toEqual([]);
    }
  });

  it("asks her to see what the plan takes for learnt before it goes in a routine", () => {
    const week = (answers: MacroAnswers) => {
      const { weeks } = buildMacroSeason(answers);
      const one = weeks.find(({ monday }) => monday === "2027-05-24")!;
      return sessionsOf(one.plan, one.n).flatMap(({ blocks }) => blocks.filter(({ app }) => app === "FX").flatMap(({ unseen }) => unseen));
    };
    expect(week(base4)).toContain("Flic-flac atrás desde una pierna");
    expect(week(withMark(base4, "fx-flic1", 3, "2027-05-04"))).not.toContain("Flic-flac atrás desde una pierna");
    // Also when the data changed after it was learnt.
    expect(week(macroAnswersFrom({ ...base4, girls: 9 }, base4, "2027-05-04"))).toContain("Flic-flac atrás desde una pierna");
  });

  it("has nothing behind to keep before it starts, or when the season is moved", () => {
    expect(macroAnswersFrom({ ...base4, days: [2] }, base4, "2026-09-01").past).toEqual([]);
    expect(macroAnswersFrom({ ...base4, days: [2] }, base4, "2026-09-10").past).toEqual([]);
    expect(macroAnswersFrom({ ...base4, from: "2027-01-11", days: [2] }, base4, today).past).toEqual([]);
    // What no longer fits is left aside, and the plan is there.
    const odd = { ...base4, from: "2027-01-11", past: [{ until: "2026-11-02", was: { days: [3] } }, { until: "2027-02-01", was: { main: "2026-12-01", days: [6] } }] };
    expect(buildMacroSeason(odd).weeks).toHaveLength(buildMacroSeason({ ...odd, past: [] }).weeks.length);
  });

  it("starts another element of the Code from its own mark, and the one before stays behind", () => {
    const answers = withMark({ ...base4, who: "base6" }, "bb-giro-g3", 3, "2026-10-06");
    const picked = withPick(answers, "bb-giro-g3", "3.201", today);
    expect(picked.picks).toEqual({ "bb-giro-g3": "3.201" });
    expect(shape(picked, now)).toEqual(shape(answers, now));
    const track = (one: MacroAnswers) => buildMacroSeason(one).plan.tracks.find(({ id }) => id === "bb-giro-g3")!;
    expect(track(answers)).toMatchObject({ fig: "3.101", state: expect.arrayContaining(["listo"]) });
    expect(track(picked)).toMatchObject({ fig: "3.201", value: "B", g: 4 });
    expect(track(picked).mark[until]).toBeLessThan(3);
    // Chosen in the first week, there is nothing behind.
    expect(withPick(withMark({ ...base4, who: "base6" }, "bb-giro-g3", 3, "2026-09-08"), "bb-giro-g3", "3.201", "2026-09-08")).toMatchObject({ controls: [], past: [] });
  });

  it("ends with marks for the next season", () => {
    const marks = endingMarks(base4);
    expect(marks["fx-flic1"]).toBe(3);
    expect(Object.values(marks).every((mark) => Number.isInteger(mark) && mark > 0 && mark < 4)).toBe(true);
  });

  it("says what is wrong with the answers, and drops what the programme does not know", () => {
    const wrong = (change: Partial<MacroAnswers>) => macroAnswersSchema.safeParse({ ...base4, ...change }).error?.issues[0]?.message;
    expect(wrong({})).toBeUndefined();
    expect(wrong({ main: "2027-08-01" })).toBe("Ese día queda fuera de la temporada.");
    expect(wrong({ meets: [{ date: "2027-06-21", name: "Otra" }] })).toBe("Las demás competiciones van antes de la principal.");
    expect(wrong({ meets: [{ date: "2027-05-08", name: "Una" }, { date: "2027-05-08", name: "Otra" }] })).toBe("Hay dos competiciones el mismo día.");
    expect(wrong({ minutes: 45 })).toBe("Para competir hace falta al menos una hora de clase.");
    expect(wrong({ days: [1, 1] })).toBe("Hay un día repetido.");
    const read = macroAnswersSchema.parse({
      ...base4,
      picks: { "bb-giro-g3": "9.999", nada: "1.101", __proto__: "1" },
      controls: [{ on: today, marks: { toString: 2, "fx-flic1": 2 } }, { on: today, marks: { nada: 1 } }],
    });
    expect(read.picks).toEqual({});
    expect(read.controls).toEqual([{ on: today, marks: { "fx-flic1": 2 } }]);
  });

  it("always fits in the table, however much she marks", () => {
    let answers = base4;
    const ids = skillsOf(RFEG_BASE[3]!).map(({ id }) => id);
    for (let k = 0; k < 300; k += 1) for (let i = 0; i < 6; i += 1) answers = withMark(answers, ids[(k + i) % ids.length]!, (k + i) % 5, plus(base4.from, k));
    expect(bytesOf(answers)).toBeLessThanOrEqual(ANSWERS_BYTES_MOST);
    expect(macroAnswersSchema.safeParse(answers).success).toBe(true);
    // What she marked last is there.
    expect(answers.controls.at(-1)!.on).toBe(plus(base4.from, 299));
  });
});

describe("the session of a day in the plan of its class", () => {
  it("has the minutes of the session, in parts that can be saved", () => {
    const { bad, ok } = rules();
    for (const [i, who] of BASE_LEVELS.entries()) {
      const { days, minutes, youngest } = usual(i);
      const answers: MacroAnswers = { ...base4, who, days: [...days], minutes, youngest };
      for (const week of buildMacroSeason(answers).weeks) {
        for (const date of week.dates.slice(0, 2)) {
          const { plan, session, other } = macroDay(answers, date, minutes)!;
          const at = `${who} ${date}`;
          ok(plan.blocks.length <= BLOCKS_MAX, `${at}: ${plan.blocks.length} parts`);
          ok(plan.blocks.every(({ content, durationMinutes }) => content && content.length <= BLOCK_CONTENT_MAX && durationMinutes > 0), `${at}: a part that cannot be saved`);
          ok(plan.blocks.reduce((sum, { durationMinutes }) => sum + durationMinutes, 0) === lengthOf(session), `${at}: the minutes do not add up`);
          ok(session.blocks.every(({ work }) => work.every(({ names }) => names.every((name) => plan.blocks.some(({ content }) => content.includes(name))))), `${at}: something is missing in the plan`);
          ok(other === (session.eve ? 60 : null), `${at}: ${other}`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  }, 30_000);

  it("has nothing to say of a day without class, and says when the class does not last the same", () => {
    expect(macroDay(base4, "2027-01-13", 150)).toBeNull();
    expect(macroDay(base4, "2026-12-28", 150)).toBeNull();
    expect(macroDay(base4, "2028-01-14", 150)).toBeNull();
    const day = macroDay(base4, "2027-01-14", 120)!;
    expect(day).toMatchObject({ kind: "macro", level: "Base 4", title: "Microciclo 19, ordinario", other: 150 });
    expect(day.plan.focus).toBe("Macrociclo. Microciclo 19, ordinario. Preparatorio general");
    expect(day.plan.blocks.map(({ kind }) => kind)).toEqual(expect.arrayContaining(["warmup", "technique", "choreography", "conditioning", "flexibility"]));
  });
});
