/**
 * The macrocycle of a group that competes (docs/producto/temporada-del-grupo.md): backwards from its main competition,
 * from what its programme asks for. Pure: same answers, same plan.
 *
 * SOURCED marks what comes from a document that was opened; OURS, what is only a proposal. The page says the same.
 */
import { daysBetween, mondayOf, plus, weekday } from "../dates";
import { elementOf, lengthOf } from "./code";
import { appsOf, closureOf, SKILL, skillsOf, specOf, sportOf, type App, type Level, type Skill, type Sport } from "./programme";
import { HER_CALL } from "./programme-men";

export type Period = "general" | "especial" | "competitivo" | "transitorio";
/** Ordinario, choque, aproximación, competitivo, recuperación. */
export type MicroType = "O" | "CH" | "A" | "C" | "R";
export type Content = "elementos" | "enlaces" | "medio" | "completo" | "activo";
export type Phase = "aprendizaje" | "perfeccionamiento" | "consolidacion" | "enlace" | "medio" | "completo";
/** Where an element is at the beginning of a week. */
export type State = "espera" | "aprendizaje" | "perfeccionamiento" | "listo";

export interface Meet {
  date: string;
  name: string;
  kind: "principal" | "control";
}
/** What she marked on one day, on the FIG scale from 0 to 4. */
export interface Control {
  on: string;
  marks: Readonly<Record<string, number>>;
}
export interface MacroInput {
  /** The programme, from the first level to the last. */
  levels: readonly Level[];
  level: Level;
  from: string;
  to: string;
  meets: readonly Meet[];
  off: ReadonlyArray<{ from: string; to: string; name: string }>;
  /** 1 Monday … 7 Sunday. */
  days: readonly number[];
  minutes: number;
  girls: number;
  youngest: number;
  /** What there is when this plan begins. The rest is taken from the levels before. */
  marks: Readonly<Record<string, number>>;
  controls: readonly Control[];
  /** The number in the Code of what she chose where the programme leaves it open. */
  picks: Readonly<Record<string, string>>;
  /** The data changed that Monday, with the season already going: what is behind belongs to the plan before. */
  since?: string;
  /** What had been learnt by then, by the plan and not by her mark. */
  foreseen?: readonly string[];
  /** Of a level that the club writes: the levels of ours that stand for what they bring from before. */
  brought?: readonly Level[];
  /** What she adds to the programme, from the library. */
  extras?: ReadonlyArray<{ id: string; app: App }>;
  /** What they were in the middle of: it goes on, and does not wait for its turn again. */
  going?: readonly string[];
}

export interface Week {
  n: number;
  monday: string;
  sunday: string;
  /** Days with class. */
  dates: string[];
  /** Name of the holiday when there is no class. */
  off?: string;
  period?: Period;
  meso?: number;
  micro?: MicroType;
  content?: Content;
  /** Weeks without class just before it. */
  rest?: number;
  load: number;
  intensity: number;
  meets: Meet[];
  controls: string[];
}
export interface Meso {
  n: number;
  name: string;
  period: Period;
  weeks: number[];
}
export interface Track {
  app: App;
  id: string;
  /** What the programme calls it. */
  name: string;
  /** The element itself: the one of the Code when there is one to choose. */
  said: string;
  fig?: string;
  value?: string;
  g: number;
  /** Asked for by this level, a step missing before it, what the value of the routine needs, a bonus, what she adds, or of the next level. */
  kind: "own" | "step" | "option" | "bonus" | "extra" | "next";
  /** Of each week: where it is, and its mark when the week begins. */
  state: State[];
  mark: number[];
  /** Asked for, and not at 3 out of 4 by the main competition. */
  late: boolean;
}
export interface Macro {
  input: MacroInput;
  /** Its place in the programme. */
  rank: number;
  /** How far on they are, from 0 to 9: the hours, the volume and the doses come from it. */
  stage: number;
  weeks: Week[];
  mesos: Meso[];
  tracks: Track[];
  reqs: Array<{ app: App; code: string; skills: readonly string[]; late: boolean; open: boolean }>;
  /** Week of the main competition. */
  main: number;
  /** Weeks with something to do up to it. */
  lead: readonly number[];
  hours: number;
  /** What this level judges, asked for or chosen. */
  shown: ReadonlySet<string>;
  /** What gives a bonus by itself, and not on the way to one. */
  bonuses: ReadonlySet<string>;
  /** What the levels before already asked for. */
  past: ReadonlySet<string>;
  /** First class of the season, and the ones after ten days or more without any. */
  returns: ReadonlyArray<{ date: string; long: boolean }>;
}

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** OURS. Where a level is on the scale of the ten of women's artistic. */
const stageOf = (level: Level, rank: number) => level.stage ?? rank;
/** OURS. Elements for each hour of apparatus. SOURCED as a ceiling: 172 at 11 and 12 years with 21 h (Nanu and Savu: 1,726 in 600 minutes). */
export const rateOf = (stage: number) => [50, 50, 55, 60, 65, 70, 75, 75, 80, 80][stage]!;
/**
 * Physical, technical and artistic by period. Women's, SOURCED from Base 4 on (Nanu and Savu, 2015, 11–12 years); OURS below: more technique
 * and less dance. Men's: there is no dance; physical and technical add up to what the Russian standard gives (order 1136, 2025), and OURS how
 * they move from one period to the next. Rhythmic: OURS, with less physical and more routines towards the day, which is the way that Law, Côté
 * and Ericsson (2007) and Laffranchi (2005) go.
 */
export function partsOf({ stage, input }: { stage: number; input: { level: Pick<Level, "sport" | "group"> } }, period: Period): { F: number; T: number; A: number } {
  const pro = stage >= 3;
  if (sportOf(input.level) === "gam") {
    return {
      general: { F: 45, T: 55, A: 0 },
      especial: pro ? { F: 35, T: 65, A: 0 } : { F: 40, T: 60, A: 0 },
      competitivo: { F: 30, T: 70, A: 0 },
      transitorio: { F: 50, T: 50, A: 0 },
    }[period];
  }
  // Five together need more time with the apparatus in their hands, and it comes out of the barre.
  if (sportOf(input.level) === "gr" && input.level.group) {
    return { general: { F: 30, T: 50, A: 20 }, especial: { F: 25, T: 60, A: 15 }, competitivo: { F: 20, T: 70, A: 10 }, transitorio: { F: 30, T: 45, A: 25 } }[period];
  }
  if (sportOf(input.level) === "gr") {
    return { general: { F: 30, T: 45, A: 25 }, especial: { F: 25, T: 55, A: 20 }, competitivo: { F: 20, T: 65, A: 15 }, transitorio: { F: 30, T: 45, A: 25 } }[period];
  }
  return {
    general: pro ? { F: 40, T: 40, A: 20 } : { F: 35, T: 55, A: 10 },
    especial: pro ? { F: 30, T: 50, A: 20 } : { F: 30, T: 60, A: 10 },
    competitivo: { F: 20, T: 70, A: 10 },
    transitorio: { F: 40, T: 45, A: 15 },
  }[period];
}
/** OURS: how much each kind of week has of the full load. Their order is sourced (Cano and Moreira, 2014). */
const LOAD: Record<MicroType, number> = { O: 0.85, CH: 1, A: 0.65, C: 0.45, R: 0.55 };
/** OURS. Weeks from zero to 3 out of 4, by how long the element is, with the hours of its level. */
export const WEEKS = [0, 4, 8, 13, 20] as const;
/** OURS. Hours a week with which a level goes at that pace: with fewer it takes longer. */
export const usualHours = (stage: number) => [4, 4.5, 6, 7.5, 9, 10, 12, 14, 15, 16][stage]!;
/** OURS. Long elements at once in each apparatus, and acrobatic ones in all. */
const MOST: Record<Sport, Partial<Record<App, number>>> = {
  gaf: { VT: 1, UB: 2, BB: 2, FX: 2 },
  // On the floor there is no dance beside it, and on the rings and both bars supporting, hanging and swinging do not get in each other's way.
  gam: { VT: 2, FX: 4, PH: 2, SR: 3, PB: 3, HB: 3 },
  // The body and the handling are worked every day, a little of each thing.
  gr: { DB: 4, AP: 4, CJ: 6, EJ: 2 },
};
const mostAcro = (stage: number, sport: Sport) => [3, 3, 5, 5, 5, 6, 6, 6, 6, 6][stage]! + (sport === "gam" ? 3 : 0);
/** OURS. How many that turn over begin in the same week: with six apparatus, one more. */
const beginMost = (sport: Sport) => (sport === "gam" ? 3 : 2);
/** Ready for a competition at home (FIG Age Group, page 92). */
export const READY = 3;

const live = (week: Week | undefined): week is Week => Boolean(week && (week.dates.length || week.meets.length));
const holds = (week: Week, date: string) => date >= week.monday && date <= week.sunday;
/** The next week with something to do, forwards or backwards. */
function step(weeks: readonly Week[], n: number, by: 1 | -1): number {
  let k = n + by;
  while (weeks[k] && !live(weeks[k])) k += by;
  return weeks[k] ? k : -1;
}

function weeksOf(input: MacroInput, principal: Meet): Week[] {
  const weeks: Week[] = [];
  const holiday = (date: string) => input.off.find((one) => date >= one.from && date <= one.to);
  const days = [...input.days].sort((a, b) => a - b);
  for (let monday = mondayOf(input.from); monday <= input.to; monday = plus(monday, 7)) {
    const sunday = plus(monday, 6);
    const meets = input.meets.filter(({ date }) => date >= monday && date <= sunday);
    const all = days.map((day) => plus(monday, day - 1)).filter((date) => date >= input.from && date <= input.to);
    // Nobody trains on the day, and after the main one the week is over.
    const dates = all.filter(
      (date) => !holiday(date) && !meets.some((one) => one.date === date) && !(meets.includes(principal) && date > principal.date)
    );
    weeks.push({
      n: weeks.length,
      monday,
      sunday,
      dates,
      ...(dates.length || meets.length ? {} : { off: all.map(holiday).find(Boolean)?.name ?? "Sin clase" }),
      load: 0,
      intensity: 0,
      meets,
      controls: [],
    });
  }
  weeks.forEach((week, i) => {
    let gap = 0;
    for (let j = i - 1; j >= 0 && !live(weeks[j]); j -= 1) gap += 1;
    if (live(week) && gap && gap < i) week.rest = gap;
  });
  return weeks;
}

/** OURS. Ten days without class is a holiday for the body, whatever weeks they fall in. */
const BREAK = 10;
function returnsOf(weeks: readonly Week[]): Macro["returns"] {
  const dates = weeks.flatMap((week) => week.dates);
  return dates.flatMap((date, i) => {
    const gap = i ? daysBetween(dates[i - 1]!, date) : Infinity;
    return gap >= BREAK ? [{ date, long: gap >= 28 }] : [];
  });
}
/** Days since they came back, and whether they had been a month or more away. */
export function backAt({ returns }: Pick<Macro, "returns">, date: string): { days: number; long: boolean } {
  const last = [...returns].reverse().find((one) => one.date <= date);
  return last ? { days: daysBetween(last.date, date), long: last.long } : { days: Infinity, long: false };
}

/** Cut in blocks of about four weeks, and never through a holiday. */
function cut(run: readonly number[], weeks: readonly Week[]): number[][] {
  const runs: number[][] = [];
  for (const n of run) {
    const last = runs.at(-1);
    if (last && !weeks[n]!.rest) last.push(n);
    else runs.push([n]);
  }
  const out = runs
    .flatMap((all) => {
      const parts = Math.max(1, Math.round(all.length / 4));
      const size = all.length / parts;
      return Array.from({ length: parts }, (_, i) => all.slice(Math.round(i * size), Math.round((i + 1) * size)));
    })
    .filter(({ length }) => length);
  for (let i = 0; i < out.length; i += 1) {
    if (out[i]!.length > 1 || out.length === 1) continue;
    const to = i ? i - 1 : 1;
    out[to] = i ? [...out[to]!, ...out[i]!] : [...out[i]!, ...out[to]!];
    out.splice(i, 1);
    i -= 1;
  }
  return out;
}

export function buildMacro(input: MacroInput): Macro {
  const { level, levels } = input;
  const rank = levels.indexOf(level);
  const stage = stageOf(level, rank);
  const principal = input.meets.find(({ kind }) => kind === "principal")!;
  const weeks = weeksOf(input, principal);
  const train = weeks.filter(live).map(({ n }) => n);
  const main = weeks.findIndex(({ meets }) => meets.includes(principal));
  const lead = train.filter((n) => n <= main);
  const after = train.filter((n) => n > main);

  // ---------- Periods. SOURCED: general, 60 to 70 % of the preparatory period for who is starting (Cano and Moreira). OURS: the competitive one.
  // In rhythmic it is longer: the routines are repeated whole, and there are more competitions (Laffranchi, 2005: 40 % in a national team).
  const rhythmic = sportOf(level) === "gr";
  const competing = clamp(Math.round(lead.length * (rhythmic ? 0.25 : 0.2)), Math.min(3, lead.length), rhythmic ? 10 : 8);
  const preparing = lead.length - competing;
  const general = Math.round(preparing * (stage >= 5 ? 0.6 : 0.65));
  const runs: Record<Period, number[]> = {
    general: lead.slice(0, general),
    especial: lead.slice(general, preparing),
    competitivo: lead.slice(preparing),
    transitorio: after,
  };
  const mesos: Meso[] = [];
  const open = (period: Period, name: string, of: number[]) => {
    for (const n of of) Object.assign(weeks[n]!, { period, meso: mesos.length });
    mesos.push({ n: mesos.length, name, period, weeks: of });
  };
  const generals = cut(runs.general, weeks);
  generals.forEach((of, i) =>
    open("general", i === 0 ? "Introductorio" : i === generals.length - 1 && i > 1 ? "Básico estabilizador" : "Básico desarrollador", of)
  );
  const specials = cut(runs.especial, weeks);
  specials.forEach((of, i) => open("especial", i === specials.length - 1 ? "Preparatorio de control" : "Básico estabilizador", of));
  const lasts = runs.competitivo.slice(-Math.min(3, Math.max(1, competing - 2)));
  const before = runs.competitivo.slice(0, competing - lasts.length);
  if (before.length) open("competitivo", "Precompetitivo", before);
  if (lasts.length) open("competitivo", "Competitivo", lasts);
  if (after.length) open("transitorio", "Recuperación", after);

  // ---------- Weeks. SOURCED: the kinds and their patterns. OURS: the seven days before a competition are C, the seven before those A, and one to recover after a control.
  const kind = new Map<number, MicroType>();
  for (const meet of [...input.meets].sort((a, b) => Number(a.kind === "principal") - Number(b.kind === "principal"))) {
    const n = weeks.findIndex((week) => holds(week, meet.date));
    if (n < 0) continue;
    const near = weekday(meet.date) <= 3 ? step(weeks, n, -1) : n;
    kind.set(n, "C");
    if (near >= 0) {
      kind.set(near, "C");
      const earlier = step(weeks, near, -1);
      if (earlier >= 0 && kind.get(earlier) !== "C") kind.set(earlier, "A");
    }
    if (meet.kind === "control") {
      const next = step(weeks, n, 1);
      if (next >= 0 && next < main - 1 && !kind.has(next)) kind.set(next, "R");
    }
  }
  for (const { name, weeks: of } of mesos) {
    of.forEach((n, i) => {
      const week = weeks[n]!;
      // Not when a holiday or another easy week is just ahead: there would be too few to work in.
      const easySoon = [1, 2].some((k) => weeks[n + k] && (!live(weeks[n + k]) || kind.get(n + k) === "R" || kind.get(n + k) === "C"));
      const easyBefore = weeks[step(weeks, n, -1)]?.micro === "R" || [1, 2].some((k) => weeks[n - k]?.rest);
      const ends = i === of.length - 1 && of.length > 2 && name !== "Precompetitivo" && !easySoon && !easyBefore;
      const shock = name === "Básico desarrollador" && stage >= 3 && i === of.length - 2;
      week.micro = kind.get(n) ?? (name === "Recuperación" || (week.rest ?? 0) >= 2 || ends ? "R" : shock ? "CH" : "O");
    });
  }
  // Never five weeks in a row without an easy one.
  let row = 0;
  for (const n of lead) {
    const week = weeks[n]!;
    if (week.micro === "R" || week.micro === "C" || week.rest) row = 0;
    else if ((row += 1) > 4 && !kind.has(n) && !["R", "C"].includes(weeks[step(weeks, n, 1)]?.micro ?? "")) {
      week.micro = "R";
      row = 0;
    }
  }

  // ---------- Elements, links, halves, routines (Sands, 2022). Before every control there are routines, whatever the period.
  const full = specials.at(-1)?.[0] ?? runs.competitivo[0]!;
  // SOURCED: in rhythmic the routine is made first, then come its parts, and then halves and whole ones (Laffranchi, 2005).
  const half = runs.especial[rhythmic ? 0 : Math.floor(runs.especial.length / 3)] ?? full;
  const linked = rhythmic ? (generals[1]?.[0] ?? runs.especial[0]) : runs.especial[0];
  for (const n of train) {
    weeks[n]!.content = n > main ? "activo" : n >= full ? "completo" : n >= half ? "medio" : n >= (linked ?? full) ? "enlaces" : "elementos";
  }
  for (const meet of input.meets.filter((one) => one.kind === "control")) {
    let k = weeks.findIndex((week) => holds(week, meet.date));
    for (let i = 0; i < 5 && k >= 0; i += 1) {
      const week = weeks[k]!;
      if (k < full && week.content !== "completo") week.content = i < 2 ? "completo" : "medio";
      k = step(weeks, k, -1);
    }
  }
  let seen = false;
  for (const n of lead) {
    const week = weeks[n]!;
    if (week.content === "completo") seen = true;
    else if (seen) week.content = "medio";
  }

  // SOURCED: intensity 50, 60, 70 and 80 % from one period to the next (Nanu and Savu).
  for (const n of train) {
    const week = weeks[n]!;
    const period = week.period!;
    const run = runs[period];
    const along = run.length > 1 ? run.indexOf(n) / (run.length - 1) : 1;
    const easy = week.micro === "R" && period !== "transitorio";
    const base = { general: 50 + 10 * along, especial: 60 + 10 * along, competitivo: 75 + 5 * along, transitorio: 40 }[period];
    week.intensity = Math.round((base + (easy ? -10 : week.micro === "CH" ? 5 : 0)) / 5) * 5;
    // OURS: it grows from two thirds after the summer, and the competitive period has less.
    const grow = { general: 0.65 + 0.35 * Math.min(1, run.indexOf(n) / 8), especial: 1, competitivo: 0.85, transitorio: 0.7 }[period];
    week.load = Math.round(100 * LOAD[week.micro!] * grow * (week.rest && period !== "transitorio" ? 0.8 : 1));
  }

  // ---------- Controls. OURS when; the tests are the ones of the FIG manual, and never in the three weeks before a competition nor in the one after.
  const farFromMeets = ({ monday, dates }: Week) => dates.length > 0 && !input.meets.some(({ date }) => date >= plus(monday, -7) && date < plus(monday, 28));
  const testsBy = (n: number) => {
    let k = n;
    while (weeks[k] && !farFromMeets(weeks[k]!)) k -= 1;
    if (weeks[k] && n - k <= 6 && !weeks[k]!.controls.includes("Tests físicos")) weeks[k]!.controls.push("Tests físicos");
  };
  for (const { weeks: of, name, n } of mesos) {
    if (name === "Recuperación" || name === "Competitivo") continue;
    const spot = weeks[[...of].reverse().find((k) => weeks[k]!.micro === "R" && weeks[k]!.dates.length) ?? of.at(-1)!]!;
    if (n > 0 || of.length > 1) spot.controls.push("Control técnico");
    if (n === 0) testsBy(of[0]!);
    else if (of.includes(runs.general.at(-1) ?? -1) || of.includes(runs.especial.at(-1) ?? -1)) testsBy(spot.n);
  }

  const returns = returnsOf(weeks);
  const learning = learn(input, { rank, stage, weeks, lead, main, full, closing: runs.competitivo[0] ?? main, returns });
  const by = new Map(learning.tracks.map((track) => [track.id, track]));
  const reqs = appsOf(level).flatMap((app) =>
    specOf(level, app).reqs
      // Of two vaults to choose from, one is enough.
      .filter(({ code }) => !(app === "VT" && code === "b"))
      .map(({ code, skills }) => ({
        app,
        code,
        skills,
        open: skills.some((id) => SKILL[id]!.open),
        late: skills.some((id) => by.get(id)!.late),
      }))
  );
  return { input, rank, stage, weeks, mesos, ...learning, reqs, main, lead, returns, hours: (input.days.length * input.minutes) / 60 };
}

interface Year {
  rank: number;
  stage: number;
  weeks: readonly Week[];
  lead: readonly number[];
  main: number;
  /** First week of whole routines, and first one of the competitive period. */
  full: number;
  closing: number;
  returns: Macro["returns"];
}

/** What is worked on an apparatus that is not the one it is asked for on: where its steps belong. */
const PLACED: ReadonlyArray<readonly [string, App]> = [
  ["bb-", "BB"],
  ["fx-", "FX"],
  ["f-", "FX"],
  ["mfx-", "FX"],
  ["mph-", "PH"],
  ["msr-", "SR"],
  ["mpb-", "PB"],
  ["mhb-", "HB"],
  ["gj-", "DB"],
  ["gb-", "DB"],
  ["gr-", "DB"],
  ["ga-", "AP"],
  ["gk-", "AP"],
  ["gs-", "EJ"],
  ["gc-", "CJ"],
];
const rhythmicPick = (id: string) => SKILL[id]!.pick?.from === "rhythmic";
const isVault = (id: string) => /^m?vt-|:VT:/.test(id);

/** What there is to learn, in which order, and how each thing goes week by week. */
function learn(input: MacroInput, { rank: place, stage, weeks, lead, main, full, closing, returns }: Year): Pick<Macro, "tracks" | "past" | "shown" | "bonuses"> {
  const { level, levels } = input;
  const lower = input.brought ?? levels.slice(0, place);
  // In rhythmic the lists of a level of the club come on top of the categories of ours: each year is counted once.
  const rank = sportOf(level) === "gr" ? lower.filter((one) => !one.own).length : lower.length;
  const apps = appsOf(level);
  const start = Math.max(0, input.since ? weeks.findIndex(({ sunday }) => sunday >= input.since!) : 0);
  const dated = input.controls.filter(({ on }) => !input.since || on >= input.since).sort((a, b) => (a.on < b.on ? -1 : 1));
  const first = dated.filter(({ on }) => on <= weeks[start]!.sunday);
  const given: Record<string, number> = Object.assign({}, input.marks, ...first.map(({ marks }) => marks));

  const own = new Map<string, App>(skillsOf(level).map(({ id, app }) => [id, app]));
  const extra = new Map<string, App>(apps.flatMap((app) => (specOf(level, app).comp ?? []).map((id) => [id, app] as const)));
  const secondsOf = (of: Level) => (of.spec.VT?.reqs ?? []).filter(({ code }) => code === "b").flatMap(({ skills }) => skills);
  /** The vault worth more was to choose: whoever comes from below may not have it. */
  const optional = new Set(lower.flatMap(secondsOf));
  const past = closureOf(
    lower
      .flatMap((one) => [...skillsOf(one).map(({ id }) => id), ...appsOf(one).flatMap((app) => specOf(one, app).comp ?? [])])
      .filter((id) => !optional.has(id))
      // The vault of the Code is another one each year. In men's, what comes before it stays.
      .flatMap((id) => (!(SKILL[id]!.pick && isVault(id)) ? [id] : id.startsWith("mvt-") ? SKILL[id]!.after! : []))
  );
  // In rhythmic the routine is a new one each year: its elements, its steps, its risks and what the five do together.
  for (const id of [...past]) if (rhythmicPick(id) || /^g[sc]-|^gk-.*-/.test(id)) past.delete(id);
  // The dismounts of the level just before were being learnt: they are not taken for done.
  const compOf = (of: Level | undefined) => (of ? appsOf(of).flatMap((app) => specOf(of, app).comp ?? []) : []);
  const older = new Set(lower.slice(0, -1).flatMap(compOf));
  const fresh = new Set(compOf(lower.at(-1)).filter((id) => !older.has(id)));
  const figKey = (id: string, fig: string) => `${id.slice(0, 2)}${fig}`;
  const pastFigs = new Set([
    ...[...past].flatMap((id) => (SKILL[id]!.fig ? [figKey(id, SKILL[id]!.fig!)] : [])),
    ...lower.flatMap((one) => Object.entries(one.propose ?? {}).map(([id, fig]) => figKey(id, fig))),
  ]);
  const seen = (id: string) => skillAs(id, level, input.picks[id]);
  /** In men's, the bonus of one level is what the next one asks for: who comes to it has already tried. */
  const tried = new Set(sportOf(level) === "gam" ? apps.flatMap((app) => lower.at(-1)?.spec[app]?.bonus.flatMap(({ id }) => id ?? []) ?? []).filter((id) => rank !== 1 || !HER_CALL.has(id)) : []);
  /** And what comes before that was on its way: what turns over is not taken for so good. */
  const nearly = closureOf(tried);

  /** OURS: what whoever comes to this level brings, until she marks it. */
  const usual = (id: string): number => {
    const skill = seen(id);
    const hers = Boolean(input.picks[id]);
    // The rotations of the risks and of the collaborations are looked at again at the beginning of each year.
    if ((id === "gk-rot" && rank < 4) || (id === "mvt-lateral" && past.has(id))) return 2;
    if (fresh.has(id) && !hers) return 1;
    if (past.has(id) && !hers) return READY;
    // The element that she picks may be one that they already do.
    if (skill.pick && skill.fig && pastFigs.has(figKey(id, skill.fig))) return READY;
    if (skill.by?.some((one) => past.has(one))) return READY;
    // The first level turns over on the trampoline, and leaves the dismount for later.
    if (rank === 1 && [...HER_CALL].some((one) => SKILL[one]!.after!.at(-1) === id)) return 2;
    if (optional.has(id) || tried.has(id)) return 1;
    if (nearly.has(id)) return skill.family === "acro" ? 1 : 2;
    // OURS. Another apparatus each year, and hands that have already held others.
    if (rank > 0 && id.startsWith("ga-")) return skill.g === 1 ? (rank > 1 ? READY : 2) : rank > 1 ? 2 : 1;
    // What the five do together and the dance steps are new ones each year: exchanges are begun in pairs, and steps without the music.
    if (/^g[cs]-/.test(id)) return id.startsWith("gc-de") || !rank ? 1 : 1.4;
    if (rank > 0 && (rhythmicPick(id) || id.startsWith("gk-"))) return rank > 3 ? 2 : rank > 1 ? 1.5 : 1;
    if (rank === 0) return id.startsWith("f-") || skill.g === 1 ? 2 : 1;
    return id.startsWith("f-") ? 2 : 0;
  };
  const markOf = (id: string) => given[id] ?? usual(id);

  // ---------- What there is to learn
  const want = new Map<string, { app: App; kind: Track["kind"] }>();
  const appOf = (id: string, near: App): App => {
    const placed = PLACED.find(([start]) => id.startsWith(start))?.[1];
    return placed && apps.includes(placed) ? placed : near;
  };
  const add = (id: string, app: App, kind: Track["kind"]) => {
    if (want.has(id)) return;
    if (markOf(id) < READY && !SKILL[id]!.open) {
      for (const one of SKILL[id]!.after ?? []) if (!own.has(one) && markOf(one) < READY) add(one, appOf(one, app), kind === "own" ? "step" : kind);
    }
    want.set(id, { app, kind });
  };
  const seconds = new Set(secondsOf(level));
  own.forEach((app, id) => !seconds.has(id) && add(id, app, "own"));
  seconds.forEach((id) => add(id, "VT", "option"));
  extra.forEach((app, id) => add(id, app, "option"));
  const bonuses = new Set<string>();
  const ahead = new Set<string>();
  for (const app of apps) {
    for (const { id } of specOf(level, app).bonus) {
      if (!id || own.has(id)) continue;
      if (rank === 0 && HER_CALL.has(id)) {
        const before = SKILL[id]!.after!.at(-1)!;
        ahead.add(before);
        add(before, appOf(before, app), "bonus");
        continue;
      }
      bonuses.add(id);
      add(id, app, "bonus");
    }
  }
  for (const { id, app } of input.extras ?? []) if (!own.has(id)) add(id, app, "extra");
  // In rhythmic the next category has other apparatus: it waits for its own season.
  const up = sportOf(level) === "gr" ? undefined : levels[place + 1];
  /** The vault that the next level proposes, when it is another one. */
  const later = (id: string) => (up?.propose?.[id] && level.propose?.[id] !== up.propose[id] ? up.propose[id] : undefined);
  for (const { id, app } of up ? skillsOf(up) : []) {
    const steps = SKILL[id]!.after ?? [];
    if (rank === 0 && HER_CALL.has(id)) continue;
    if (!want.has(id) && markOf(id) < READY && !SKILL[id]!.open && steps.every((one) => markOf(one) >= READY || want.has(one))) want.set(id, { app, kind: "next" });
  }

  const now = new Map<string, number>();
  const tracks = [...want].map(([id, { app, kind }]): Track => {
    const fig = kind === "next" ? later(id) : undefined;
    const skill = fig ? skillAs(id, level, fig) : seen(id);
    now.set(id, SKILL[id]!.open ? READY : fig && !(id in given) ? (pastFigs.has(figKey(id, fig)) ? READY : 0) : markOf(id));
    return { app, id, name: SKILL[id]!.name, said: skill.said, fig: skill.fig, value: skill.value, g: skill.g, kind, state: [], mark: [], late: false };
  });
  const by = new Map(tracks.map((track) => [track.id, track]));
  const isReady = (id: string) => (now.get(id) ?? READY) >= READY;
  const weeksLeft = ({ id, g }: Track) => (WEEKS[g]! * Math.max(0, READY - now.get(id)!)) / READY;
  /** How much hangs from it: the longest chain goes first. */
  const chain = new Map<string, number>();
  const depth = (track: Track): number => {
    if (!chain.has(track.id)) {
      chain.set(track.id, 0);
      chain.set(track.id, weeksLeft(track) + Math.max(0, ...tracks.filter(({ id }) => SKILL[id]!.after?.includes(track.id)).map(depth)));
    }
    return chain.get(track.id)!;
  };
  tracks.forEach(depth);

  // ---------- Week by week
  const firstNew = lead[Math.min(2, lead.length - 1)]!;
  const pace = ({ micro, dates }: Week) =>
    (micro === "R" || micro === "C" ? 0.5 : 1) * clamp((dates.length * input.minutes) / 60 / usualHours(stage), 0.1, 1.15);
  const order = ({ kind, g }: Track) => (kind === "next" ? (g === 4 ? 1.5 : 3) : kind === "bonus" ? (g === 1 ? 0.5 : 2) : kind === "option" ? 1 : kind === "extra" ? 0.8 : 0);
  const long = ({ g }: Track) => g >= 2;
  const dance = ({ id }: Track) => SKILL[id]!.family === "danza";
  const acro = (track: Track) => SKILL[track.id]!.family === "acro" && long(track);
  const inLead = new Set(lead);
  let going: Track[] = tracks.filter(({ id }) => input.going?.includes(id));
  let begun = 0;
  /** In the first seven days back nothing starts and nothing gets harder. */
  const settling = ({ dates }: Week) => dates.some((date) => backAt({ returns }, date).days < 7);
  /** First week with halves or whole routines from there on. */
  const routinesFrom = (n: number) => lead.find((k) => k >= n && (weeks[k]!.content === "medio" || weeks[k]!.content === "completo")) ?? main;
  /** Weeks until it is there, with everything that goes before it. */
  const need = (id: string): number => {
    const track = by.get(id);
    return !track || isReady(id) ? 0 : weeksLeft(track) + Math.max(0, ...(SKILL[id]!.after ?? []).map(need));
  };
  const goals = tracks.filter(({ id, kind }) => (kind === "bonus" && (bonuses.has(id) || ahead.has(id))) || (kind === "option" && (extra.has(id) || seconds.has(id)))).map(({ id }) => ({ id, all: closureOf([id]) }));
  /** With the pace of a normal week, what it is for is there before the whole routines begin. A step towards something that will not be there is not worth starting. */
  const arrives = (track: Track, week: Week) => {
    const weeks = lead.filter((k) => k >= week.n && k < full).length * Math.min(1, pace(week));
    return goals.some(({ id, all }) => all.has(track.id) && weeks >= need(id));
  };

  /** SOURCED: nothing new until the step before has a 3 (FIG, page 92). OURS: how many at once, and nothing new once there are whole routines. */
  const canStart = (track: Track, week: Week): boolean => {
    const beside = going.filter(({ app }) => app === track.app);
    const alike = beside.filter((one) => dance(one) === dance(track) && long(one) === long(track));
    // On floor there is room for one more if it does not land, and it does not count with the rest.
    const quiet = ({ app, id }: Track) => app === "FX" && !SKILL[id]!.impact;
    if (alike.length >= (long(track) && !dance(track) ? MOST[sportOf(level)][track.app]! + Number(quiet(track)) : sportOf(level) === "gr" ? 3 : 2)) return false;
    const hard = going.filter((one) => acro(one) && !quiet(one)).length;
    if (acro(track) && ((week.n < firstNew && !track.id.startsWith("f-")) || (!quiet(track) && hard >= mostAcro(stage, sportOf(level))) || begun >= beginMost(sportOf(level)))) return false;
    if (track.kind === "own" || track.kind === "step" || track.kind === "extra") return true;
    // What the level asks for goes first on that apparatus, then a dismount that is missing, then a bonus, and then the next level.
    const waiting = tracks.filter(({ id, app }) => app === track.app && !isReady(id) && !going.some((one) => one.id === id));
    if (waiting.some(({ kind }) => kind === "own" || kind === "step")) return false;
    // If it cannot be there before the whole routines, it is for the summer: they compete with the one they have.
    if (track.kind === "option") return arrives(track, week);
    if (track.app !== "VT" && waiting.some(({ kind }) => kind === "option")) return false;
    if (track.kind === "bonus") return arrives(track, week);
    // One at a time on each apparatus, so that it has its turn every week. And fewer than four weeks of something are not worth starting.
    if (beside.some(({ kind }) => kind === "next")) return false;
    return week.period === "general" && lead.indexOf(week.n) >= 6 && !waiting.some(({ kind }) => kind === "option") && lead.filter((k) => k >= week.n && k < routinesFrom(week.n)).length >= 4;
  };

  for (const week of weeks) {
    const { n } = week;
    const works = n >= start && inLead.has(n);
    if (n > start) for (const { marks } of dated.filter(({ on }) => on > weeks[n - 1]!.sunday && on <= week.sunday)) for (const [id, mark] of Object.entries(marks)) if (by.has(id) && !SKILL[id]!.open) now.set(id, mark);
    going = going.filter(({ id }) => !isReady(id));
    if (n >= closing) going = [];
    // With routines to do, the next level waits for the summer.
    if (week.content && week.content !== "elementos" && week.content !== "enlaces") going = going.filter(({ kind }) => kind !== "next");
    begun = 0;
    // Only in an ordinary week: not when it is hard, nor easy, nor when they have just come back.
    if (works && n < full && week.micro === "O" && (!settling(week) || lead.indexOf(n) < 2)) {
      const ready = tracks.filter((track) => !isReady(track.id) && !going.includes(track) && (SKILL[track.id]!.after ?? []).every(isReady));
      for (const track of ready.sort((a, b) => order(a) - order(b) || depth(b) - depth(a))) {
        if (!canStart(track, week)) continue;
        going.push(track);
        if (acro(track)) begun += 1;
      }
    }
    const still = n > start && (week.micro === "CH" || !week.dates.length || settling(week));
    for (const track of tracks) {
      const mark = now.get(track.id)!;
      track.mark.push(mark);
      const real = mark >= READY ? "listo" : !going.includes(track) ? "espera" : mark < READY / 2 ? "aprendizaje" : "perfeccionamiento";
      track.state.push(still && real === "perfeccionamiento" && track.state.at(-1) === "aprendizaje" ? "aprendizaje" : real);
    }
    if (!works) continue;
    for (const track of going) {
      // Just back, what lands is not trained yet: it does not get better either.
      if (SKILL[track.id]!.impact && settling(week)) continue;
      const left = weeksLeft(track) - pace(week);
      now.set(track.id, left <= 0.05 ? READY : READY - (left * READY) / WEEKS[track.g]!);
    }
  }
  for (const track of tracks) track.late = (track.kind === "own" || track.kind === "step") && track.state[main] !== "listo";
  return { tracks, past, shown: new Set([...own.keys(), ...extra.keys()]), bonuses };
}

/** A skill with the element of the Code that is put in it: hers, the one the level proposes, or ours. */
export function skillAs(id: string, level: Level, hers?: string): Skill & { said: string } {
  const skill = SKILL[id]!;
  const fig = hers ?? level.propose?.[id] ?? skill.fig;
  const element = skill.pick ? elementOf(id, fig) : undefined;
  if (!element) return { ...skill, said: skill.name };
  return { ...skill, fig: element.fig, value: element.value, said: element.name, ...(hers || skill.pick?.from === "rhythmic" ? { g: lengthOf(element) } : {}) };
}

/** It is at 3 out of 4 when that week begins. What is not being followed is taken for done. */
export const isReadyAt = (macro: Macro, id: string, n: number) => (macro.tracks.find((one) => one.id === id)?.state[n] ?? "listo") === "listo";

/** Learnt this season and never marked by her at 3: she has to see it before it goes in a routine. */
export function isForeseen({ input, weeks }: Macro, { id, state }: Track, n: number): boolean {
  if (state[n] !== "listo") return false;
  const learnt = input.foreseen?.includes(id) || state.slice(0, n).some((one) => one === "aprendizaje" || one === "perfeccionamiento");
  const said = [...input.controls].filter(({ on, marks }) => on <= weeks[n]!.sunday && Object.hasOwn(marks, id)).sort((a, b) => (a.on < b.on ? 1 : -1))[0];
  return learnt && !((said?.marks[id] ?? 0) >= READY);
}

/** What there is on the first day of a week: what a plan made again goes on from. */
export const marksAt = (macro: Macro, n: number): Record<string, number> =>
  Object.fromEntries(macro.tracks.filter(({ id }) => !SKILL[id]!.open).map(({ id, mark }) => [id, mark[Math.min(n, mark.length - 1)]!]));

/** Of two vaults to choose from, the one worth more once it has been there for a week. */
export function vaultAt(macro: Macro, n: number): "a" | "b" | null {
  const second = macro.input.level.spec.VT?.reqs.find(({ code }) => code === "b")?.skills[0];
  return second ? (isReadyAt(macro, second, Math.max(0, n - 1)) ? "b" : "a") : null;
}

/** What each element is worked for in a week, or null when it is not. */
export function phaseOf(macro: Macro, track: Track, n: number): Phase | null {
  const { dates, period, content } = macro.weeks[n]!;
  const state = track.state[n]!;
  if (!dates.length) return null;
  // Resting, in men's nothing that turns over twice.
  if (period === "transitorio") return state === "listo" && !(track.id.startsWith("m") && SKILL[track.id]!.land === 2) ? "consolidacion" : null;
  const routines = content === "medio" || content === "completo";
  if ((track.kind === "next" && routines) || state === "espera") return null;
  if (state !== "listo") return period === "competitivo" ? null : state;
  if (track.kind === "step" || (track.kind === "option" && !macro.shown.has(track.id)) || (track.kind === "bonus" && !macro.bonuses.has(track.id))) return null;
  if (track.kind === "next" || track.kind === "extra") return "consolidacion";
  return routines ? content : content === "enlaces" ? "enlace" : "consolidacion";
}

/** What each bonus of a level is worth. */
export const bonusOf = (level: Level, plus?: number) => plus ?? (sportOf(level) === "gam" ? 0.5 : 0.3);

/** The D score that is being prepared: the requirements that the plan brings to 3 in time. */
export function dScore(macro: Macro, app: App): { rc: number; of: number; points: number | null; bonus: number } {
  const { level } = macro.input;
  const spec = specOf(level, app);
  const reqs = macro.reqs.filter((one) => one.app === app && one.code !== "Salida" && one.code !== "Entrada");
  const rc = reqs.filter(({ late, open }) => !late && !open).length;
  const bonus = spec.bonus.reduce((sum, { id, plus }) => sum + (id && isReadyAt(macro, id, macro.main) ? bonusOf(level, plus) : 0), 0);
  // In rhythmic, what the body difficulties of the routine add up to.
  if (app === "DB") {
    const sum = macro.tracks.filter(({ id, state }) => macro.shown.has(id) && (SKILL[id]!.pick || id.startsWith("gr:")) && state[macro.main] === "listo").reduce((all, { value }) => all + Number(value!.replace(",", ".")), 0);
    return { rc, of: reqs.length, bonus: 0, points: Math.round(sum * 100) / 100 };
  }
  const each = spec.each ?? (spec.d === "RC 4 × 0,50 = 2,00" ? 0.5 : null);
  if (app === "VT" && !spec.d.startsWith("RC")) {
    const vault = vaultAt(macro, macro.main);
    const [first, second] = spec.worth ?? [2, 2.5];
    return { rc: Math.min(1, rc), of: 1, bonus: 0, points: vault === "b" ? second : vault || spec.d === "Nota D 2,00" ? (rc ? first : 0) : null };
  }
  return { rc, of: reqs.length, bonus, points: each === null ? null : rc * each };
}
