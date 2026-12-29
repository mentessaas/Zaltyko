import { z } from "zod";

import { mondayOf, plus } from "../dates";
import { cleanRoutines, routinesSchema, type SavedRoutines } from "../routines/saved";
import { datesProblems, datesShape, daySchema, groupShape, OFF_NAME_MOST } from "../shared";
import { choicesFor } from "./code";
import { buildMacro, isForeseen, marksAt, READY, type Control, type Macro, type Week } from "./macro";
import { RFEG_BASE, SKILL, type App, type Level, type Sport } from "./programme";
import { ASKS_MOST, broughtBy, knownAs, OWN_NAME_MOST, ownLevel, placeOf, startingAsks, writtenApps, type OwnLevel, type WrittenList } from "./own";
import { RFEG_GAM } from "./programme-men";
import { categoriesOf, RHYTHMIC_APPARATUS, rhythmicLevel, rhythmicLevels, type Category, type Kind, type Rhythmic, type RhythmicApparatus } from "./programme-rhythmic";

/**
 * What is kept of the season of a group that competes: the answers of who coaches it, never the plan, which is made again
 * each time. No gymnast is in it: `marks` is what nearly all of them do.
 */
export const BASE_LEVELS = ["base1", "base2", "base3", "base4", "base5", "base6", "base7", "base8", "base9", "base10"] as const;
/** Men's, and the six categories of rhythmic: alone, and in a group of five. */
export const MEN_LEVELS = ["gam1", "gam2", "gam3", "gam4", "gam5"] as const;
export const ALONE_LEVELS = ["gri1", "gri2", "gri3", "gri4", "gri5", "gri6"] as const;
export const GROUP_LEVELS = ["grc1", "grc2", "grc3", "grc4", "grc5", "grc6"] as const;
/** Of Mexico: its classes, alone and in a group. */
export const MEXICO_ALONE = ["mxi1", "mxi2", "mxi3", "mxi4", "mxi5", "mxi6", "mxi7"] as const;
export const MEXICO_GROUP = ["mxc1", "mxc2", "mxc3", "mxc4"] as const;
/** The ones that a club writes itself, one for each sport. */
export const OWN_LEVELS = ["own-gaf", "own-gam", "own-gr"] as const;
export const MACRO_LEVELS = [...BASE_LEVELS, ...MEN_LEVELS, ...ALONE_LEVELS, ...GROUP_LEVELS, ...MEXICO_ALONE, ...MEXICO_GROUP, ...OWN_LEVELS] as const;
export type MacroLevel = (typeof MACRO_LEVELS)[number];
/** Whether that level competes: it has a macrocycle. */
export const isBase = (who: string): who is MacroLevel => (MACRO_LEVELS as readonly string[]).includes(who);
export const isOwn = (who: string): who is (typeof OWN_LEVELS)[number] => (OWN_LEVELS as readonly string[]).includes(who);
export const sportOfWho = (who: MacroLevel): Sport => (isOwn(who) ? (who.slice(4) as Sport) : who.startsWith("base") ? "gaf" : who.startsWith("gam") ? "gam" : "gr");
/** Which category of rhythmic of a federation it is. */
export function rhythmicOf(who: string): { of: Rhythmic; kind: Kind; n: number; category: Category } | null {
  const read = /^(gr|mx)([ic])(\d)$/.exec(who);
  if (!read) return null;
  const of = read[1] === "mx" ? "MX" : "ES";
  const kind = read[2] === "i" ? "individual" : "conjunto";
  const n = Number(read[3]) - 1;
  const category = categoriesOf(of)[kind][n];
  return category ? { of, kind, n, category } : null;
}
/** What a rhythmic group prepares when she has not said it: what its category competes with this year. */
export const usualExercises = (who: MacroLevel): RhythmicApparatus[] => {
  if (who === "own-gr") return ["aro"];
  const category = rhythmicOf(who)?.category;
  return category ? [...(category.usual ?? [category.apparatus])] : [];
};
/** What a level is made of, besides its name. */
interface Written {
  exercises?: readonly RhythmicApparatus[];
  own?: OwnLevel | null;
  asks?: readonly string[];
}
const UNWRITTEN: OwnLevel = { name: "Nivel propio", stage: 3, five: false };
export function levelsOf(who: MacroLevel, exercises?: readonly RhythmicApparatus[], written: Written = {}): readonly Level[] {
  if (isOwn(who)) return [levelOf(who, exercises, written)];
  if (sportOfWho(who) === "gam") return RFEG_GAM;
  const rhythmic = rhythmicOf(who);
  if (rhythmic) return rhythmicLevels(rhythmic.kind, rhythmic.n, exercises, rhythmic.of);
  return RFEG_BASE;
}
export function levelOf(who: MacroLevel, exercises?: readonly RhythmicApparatus[], { own, asks = [] }: Written = {}): Level {
  if (isOwn(who)) return ownLevel(sportOfWho(who), own ?? UNWRITTEN, asks, exercises);
  if (sportOfWho(who) === "gam") return RFEG_GAM[MEN_LEVELS.indexOf(who as (typeof MEN_LEVELS)[number])]!;
  const rhythmic = rhythmicOf(who);
  if (rhythmic) return rhythmicLevel(rhythmic.kind, rhythmic.n, exercises, rhythmic.of);
  return RFEG_BASE[BASE_LEVELS.indexOf(who as (typeof BASE_LEVELS)[number])]!;
}
/** Routines that one gymnast, or one group of five, prepares at once: the four of the all-around. */
export const EXERCISES_MOST = 4;

const APP_NAMES: Partial<Record<App, string>> = { VT: "salto", UB: "paralelas", BB: "barra", FX: "suelo", PH: "caballo con arcos", SR: "anillas", PB: "paralelas", HB: "barra fija", DB: "dificultades corporales" };
/** With less than an hour there is no room for two apparatus and the strength. */
export const TRAINING_MINUTES = { min: 60, max: 240 } as const;
export const MEETS_MOST = 6;
export const MAIN_NAME = "Competición principal";
/** After competing there are some weeks more: the season is not over that day. */
export const DAYS_AFTER = 25;
/** The table takes 16,000 bytes: from here on, the oldest controls are joined. */
export const ANSWERS_BYTES_MOST = 15_500;
const PAST_MOST = 20;
const CONTROLS_MOST = 400;

const name = z.string().trim().min(1, "Pon un nombre a cada competición.").max(OFF_NAME_MOST);
/** The event between clubs that it is, to say when its day moves (ADR-0041). A version from before this one does not know it. */
const eventId = z.guid().optional();
const ownSchema = z
  .object({ name: z.string().trim().min(1, "Pon el nombre del nivel.").max(OWN_NAME_MOST), stage: z.number().int().min(0).max(9), five: z.boolean() })
  .strict();
/** What the plan is made with, and may change with the season already going. */
const planShape = {
  who: z.enum(MACRO_LEVELS),
  days: groupShape.days,
  minutes: z.number().int().min(TRAINING_MINUTES.min, "Para competir hace falta al menos una hora de clase.").max(TRAINING_MINUTES.max),
  girls: groupShape.girls,
  youngest: groupShape.youngest,
  main: daySchema,
  name,
  /** A holiday ahead moves the weeks before it too: with the plan, so that what is behind stays. */
  off: datesShape.off,
  meets: z.array(z.object({ date: daySchema, name, event: eventId }).strict()).max(MEETS_MOST, `Hasta ${MEETS_MOST} competiciones antes de la principal.`),
  /** Number in the Code of what she chose where the programme leaves it open. */
  picks: z.record(z.string().max(20), z.string().max(8)),
  /** Of rhythmic: the routines they prepare. Empty in artistic. */
  exercises: z.array(z.enum(RHYTHMIC_APPARATUS)).max(EXERCISES_MOST, `Hasta ${EXERCISES_MOST} ejercicios a la vez.`).transform((all) => [...new Set(all)]),
  /** Of a level that the club writes: its name and how far on they are. */
  own: ownSchema.nullable(),
  /** Of that level, what it asks for; of the ones of a federation, what she adds. From the library, or by the name that the season knows. */
  asks: z.array(z.string().max(24)).max(ASKS_MOST, `Hasta ${ASKS_MOST} elementos.`).transform((all) => [...new Set(all.map(knownAs))]),
};
const planSchema = z.object(planShape);
export type PlanAnswers = z.output<typeof planSchema>;
const PLAN_KEYS = Object.keys(planShape) as Array<keyof PlanAnswers>;

export const macroAnswersSchema = z
  .object({
    ...planShape,
    // Missing in what was saved before there was rhythmic.
    exercises: planShape.exercises.default([]),
    own: planShape.own.default(null),
    asks: planShape.asks.default([]),
    from: datesShape.from,
    to: datesShape.to,
    programme: z.literal("rfeg-2027"),
    controls: z
      .array(z.object({ on: daySchema, marks: z.record(z.string().max(20), z.number().int().min(0).max(4)) }).strict())
      .max(CONTROLS_MOST),
    /** What was different until that Monday: what is behind stays as it was planned. */
    past: z.array(z.object({ until: daySchema, was: planSchema.partial().strict() }).strict()).max(PAST_MOST),
    /** What they do in the competition, apparatus by apparatus. Missing while it is the one that Zaltyko proposes. */
    routines: routinesSchema.optional(),
    /** As `event` of the others, for the main one. */
    mainEvent: eventId,
  })
  .strict()
  .superRefine((answers, context) => {
    const wrong = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    for (const [path, message] of datesProblems(answers)) wrong(path, message);
    const { main, meets, from } = answers;
    if (meets.some(({ date }) => date >= main)) wrong("meets", "Las demás competiciones van antes de la principal.");
    if (meets.some(({ date }) => date < from)) wrong("meets", "Una competición queda fuera de la temporada.");
    if (new Set(meets.map(({ date }) => date)).size !== meets.length) wrong("meets", "Hay dos competiciones el mismo día.");
    if (isOwn(answers.who)) {
      const sport = sportOfWho(answers.who);
      if (!answers.own) wrong("own", "Pon el nombre del nivel.");
      const [empty] = writtenApps(sport).filter((app) => !answers.asks.some((id) => placeOf(id, sport) === app));
      if (empty) wrong("asks", `Falta qué pide el nivel en ${APP_NAMES[empty]}.`);
    }
    if (bytesOf(answers) > ANSWERS_BYTES_MOST) wrong("controls", "Son demasiados cambios para una sola temporada.");
  })
  // An element that is no longer in the programme is dropped, and does not close the season of the group.
  .transform(({ routines, ...answers }) => ({
    ...answers,
    ...withClean(routines, answers.who),
    own: isOwn(answers.who) ? answers.own : null,
    asks: answers.asks.filter((id) => placeOf(id, sportOfWho(answers.who)) !== null),
    exercises: sportOfWho(answers.who) !== "gr" ? [] : answers.exercises.length ? answers.exercises : usualExercises(answers.who),
    picks: Object.fromEntries(
      Object.entries(answers.picks).filter(([id, fig]) => choicesFor(id, levelOf(answers.who)).some((one) => one.fig === fig))
    ),
    controls: answers.controls
      .map(({ on, marks }) => ({ on, marks: Object.fromEntries(Object.entries(marks).filter(([id]) => Object.hasOwn(SKILL, id))) }))
      .filter(({ marks }) => Object.keys(marks).length),
  }));
export type MacroAnswers = z.output<typeof macroAnswersSchema>;

const writtenSchema = z.object({ who: z.enum(OWN_LEVELS), own: ownSchema, asks: z.array(z.string()) });
/** Of the season of another group, the list that they changed. Null when it is still the one that we put, or cannot be read. */
export function writtenOf(group: string, answers: unknown): WrittenList | null {
  const read = writtenSchema.safeParse(answers);
  if (!read.success) return null;
  const sport = sportOfWho(read.data.who);
  const asks = read.data.asks.filter((id) => placeOf(id, sport) !== null).slice(0, ASKS_MOST);
  return !asks.length || isOurs(sport, read.data.own, asks) ? null : { group, sport, own: read.data.own, asks };
}
/** The same elements, in whatever order. */
export const sameList = (one: readonly string[], other: readonly string[]) => [...one].sort().join() === [...other].sort().join();
/** The list is still the one that we put. */
export const isOurs = (sport: Sport, own: OwnLevel, asks: readonly string[]) => sameList(asks, startingAsks(sport, own.stage, own.five));

/** Routines are of one level: with another one there is nothing to keep. */
function withClean(routines: SavedRoutines | undefined, who: string): { routines?: SavedRoutines } {
  const clean = cleanRoutines(routines, who);
  return clean ? { routines: clean } : {};
}

/** As the table counts them: with a space after each comma and each colon. */
export function bytesOf(answers: unknown): number {
  const text = JSON.stringify(answers);
  return new TextEncoder().encode(text).length + (text.match(/[,:]/g)?.length ?? 0);
}

// ---------- The season

export interface SeasonWeek extends Week {
  /** The plan that week belongs to: another one before each change of the data. */
  plan: Macro;
}
export interface MacroSeason {
  answers: MacroAnswers;
  weeks: SeasonWeek[];
  /** The one that goes on from now. */
  plan: Macro;
}

/** Each plan with the data there was then, and what they did by then as what the next one starts from. */
export function buildMacroSeason(answers: MacroAnswers): MacroSeason {
  const { from, controls, past } = answers;
  const now = pickPlan(answers);
  // Backwards: what was before each change is what came after it, with what was different.
  const plans: Array<{ data: PlanAnswers; until: string | null }> = [{ data: now, until: null }];
  for (const { until, was } of [...past].reverse()) plans.unshift({ data: { ...plans[0]!.data, ...was }, until });
  const made: Macro[] = [];
  const weeks: SeasonWeek[] = [];
  let marks: Record<string, number> = {};
  let since: string | undefined;
  /** Learnt by the plan and not by her mark, also in the plans before. */
  const foreseen = new Set<string>();
  let going: string[] = [];
  for (const { data, until } of plans) {
    // The season began later than that, or its competition was before: it has nothing to say.
    if (until && (until <= mondayOf(from) || data.main < from)) continue;
    const levels = levelsOf(data.who, data.exercises, data);
    const sport = sportOfWho(data.who);
    const written = isOwn(data.who);
    const plan = buildMacro({
      levels,
      level: written ? levels[0]! : levels.find(({ id }) => id === levelOf(data.who).id)!,
      ...(written ? { brought: broughtBy(sport, data.own?.stage ?? 0, data.own?.five) } : { extras: data.asks.flatMap((id) => { const app = placeOf(id, sport); return app ? [{ id, app }] : []; }) }),
      from,
      to: answers.to > data.main ? answers.to : data.main,
      meets: [
        ...data.meets.filter(({ date }) => date < data.main).map((meet) => ({ ...meet, kind: "control" as const })),
        { date: data.main, name: data.name, kind: "principal" },
      ],
      off: data.off,
      days: data.days,
      minutes: data.minutes,
      girls: data.girls,
      youngest: data.youngest,
      picks: data.picks,
      controls,
      marks,
      ...(since ? { since } : {}),
      foreseen: [...foreseen],
      going,
    });
    made.push(plan);
    const next = until ? plan.weeks.findIndex(({ monday }) => monday >= until) : plan.weeks.length;
    for (let n = weeks.length; n < (next < 0 ? plan.weeks.length : next); n += 1) weeks.push({ ...plan.weeks[n]!, plan });
    marks = { ...marks, ...marksAt(plan, weeks.length) };
    for (const track of plan.tracks) if (weeks.length < plan.weeks.length && isForeseen(plan, track, weeks.length)) foreseen.add(track.id);
    going = plan.tracks.filter(({ state }) => ["aprendizaje", "perfeccionamiento"].includes(state[Math.max(0, weeks.length - 1)]!)).map(({ id }) => id);
    // Another element in the same place starts from its own mark.
    const after = plans[plans.findIndex((one) => one.data === data) + 1]?.data.picks ?? data.picks;
    for (const id of Object.keys({ ...data.picks, ...after })) {
      if (data.picks[id] === after[id]) continue;
      delete marks[id];
      going = going.filter((one) => one !== id);
    }
    since = until ?? undefined;
  }
  const plan = made.at(-1)!;
  return { answers, weeks: weeks.slice(0, plan.weeks.length), plan };
}

const pickPlan = (answers: PlanAnswers): PlanAnswers => Object.fromEntries(PLAN_KEYS.map((key) => [key, answers[key]])) as PlanAnswers;
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/**
 * The answers as they are saved after changing the data. With the season going, what is behind stays as it was planned:
 * the change counts from the Monday of this week.
 */
export function macroAnswersFrom(form: MacroAnswers, before: MacroAnswers | null, today: string): MacroAnswers {
  const monday = mondayOf(today);
  if (!before || monday <= mondayOf(form.from) || form.from !== before.from) return folded({ ...form, past: [] });
  const last = before.past.at(-1);
  const again = last?.until === monday;
  const older = again ? before.past.slice(0, -1) : before.past;
  const then = { ...pickPlan(before), ...(again ? last.was : {}) };
  const next = pickPlan(form);
  const was = Object.fromEntries(PLAN_KEYS.filter((key) => !same(then[key], next[key])).map((key) => [key, then[key]])) as Partial<PlanAnswers>;
  return folded({ ...form, past: [...older, ...(Object.keys(was).length ? [{ until: monday, was }] : [])].slice(-PAST_MOST) });
}

/** Where the plan has this event, and on which day. */
export function eventIn({ main, mainEvent, meets }: MacroAnswers, id: string): { main: boolean; date: string } | null {
  if (mainEvent === id) return { main: true, date: main };
  const meet = meets.find(({ event }) => event === id);
  return meet ? { main: false, date: meet.date } : null;
}

/** What the plan already has that day, when it is not this event. */
export function sameDay({ main, name, mainEvent, meets }: MacroAnswers, event: { id: string; date: string }): string | null {
  const one = [{ date: main, name, event: mainEvent }, ...meets].find(({ date }) => date === event.date);
  return one && one.event !== event.id ? one.name : null;
}

/**
 * An event between clubs goes in the plan, or moves to its new day. Before the main competition it is one more; after it, only if she says
 * that it is the main one now, and the one there was stays as one of the others. On a day that already has one, it is the same one.
 */
export function withEvent(answers: MacroAnswers, event: { id: string; name: string; date: string }, asMain: boolean, today: string): MacroAnswers {
  // Half an emoji is not a letter, and the database refuses it.
  const name = event.name.slice(0, OFF_NAME_MOST).replace(/[\uD800-\uDBFF]$/, "").trim();
  const main = asMain || answers.mainEvent === event.id || answers.main === event.date;
  const others = answers.meets.filter(({ event: id, date }) => id !== event.id && date !== event.date);
  if (!main) {
    const meets = [...others, { date: event.date, name, event: event.id }].sort((a, b) => (a.date < b.date ? -1 : 1));
    return macroAnswersFrom({ ...answers, meets }, answers, today);
  }
  const { mainEvent: before, ...rest } = answers;
  // The main one there was, unless it is this one on another day.
  const kept = before === event.id || answers.main === event.date ? [] : [{ date: answers.main, name: answers.name, ...(before ? { event: before } : {}) }];
  const after = plus(event.date, DAYS_AFTER);
  return macroAnswersFrom(
    { ...rest, main: event.date, name, mainEvent: event.id, meets: [...others, ...kept].sort((a, b) => (a.date < b.date ? -1 : 1)), to: after > answers.to ? after : answers.to },
    answers,
    today
  );
}

/** She puts an element in the season, or takes it out of it: from this week on. */
export function withAsk(answers: MacroAnswers, id: string, on: boolean, today: string): MacroAnswers {
  const known = knownAs(id);
  const asks = on ? [...answers.asks.filter((one) => one !== known), known] : answers.asks.filter((one) => one !== known);
  return macroAnswersFrom({ ...answers, asks }, answers, today);
}

/** She marks one element, today. */
export function withMark(answers: MacroAnswers, id: string, mark: number, today: string): MacroAnswers {
  const others = answers.controls.filter(({ on }) => on !== today);
  const control = { on: today, marks: { ...answers.controls.find(({ on }) => on === today)?.marks, [id]: mark } };
  return folded({ ...answers, controls: [...others, control].sort((a, b) => (a.on < b.on ? -1 : 1)) });
}

/** She changes a routine. The plan of the year does not change with it. */
export function withRoutines({ routines: _before, ...answers }: MacroAnswers, routines: SavedRoutines | undefined): MacroAnswers {
  return folded({ ...answers, ...withClean(routines, answers.who) });
}

/** She chooses the element of the Code: what was marked of the one before does not count for this one. */
export function withPick(answers: MacroAnswers, id: string, fig: string, today: string): MacroAnswers {
  const next = macroAnswersFrom({ ...answers, picks: { ...answers.picks, [id]: fig } }, answers, today);
  // What is behind was with the other one, and it stays: only what was marked this week goes.
  const monday = mondayOf(today);
  const from = monday > mondayOf(answers.from) ? monday : "";
  const without = (marks: Control["marks"]) => Object.fromEntries(Object.entries(marks).filter(([one]) => one !== id));
  const controls = next.controls.map(({ on, marks }) => ({ on, marks: on >= from ? without(marks) : marks }));
  return { ...next, controls: controls.filter(({ marks }) => Object.keys(marks).length) };
}

/**
 * Never more than what fits in the table. Two days of the same week count the same as one. After that, which takes marking
 * every element for months, the two oldest controls become one, and then the oldest change of data goes: the first weeks
 * may be drawn a little different.
 */
function folded(answers: MacroAnswers): MacroAnswers {
  const next = { ...answers };
  const over = () => next.controls.length > CONTROLS_MOST || bytesOf(next) > ANSWERS_BYTES_MOST - 500;
  const join = (i: number) => {
    const [one, other] = [next.controls[i]!, next.controls[i + 1]!];
    next.controls = [...next.controls.slice(0, i), { on: one.on, marks: { ...one.marks, ...other.marks } }, ...next.controls.slice(i + 2)];
  };
  while (over()) {
    const pair = next.controls.findIndex(({ on }, i) => i + 1 < next.controls.length && mondayOf(on) === mondayOf(next.controls[i + 1]!.on));
    if (pair >= 0) join(pair);
    else if (next.controls.length > 1) join(0);
    else if (next.past.length) next.past = next.past.slice(1);
    else break;
  }
  return next;
}

/** The week of today; before it starts, the first one, and once it is over, the last one. */
export function weekAt({ weeks }: Pick<MacroSeason, "weeks">, today: string): number {
  const n = weeks.findIndex(({ sunday }) => sunday >= today);
  return n < 0 ? weeks.length - 1 : n;
}

/** What they end the season with, for the next one: whole marks, and only what is worth keeping. */
export function endingMarks(answers: MacroAnswers): Record<string, number> {
  const { plan } = buildMacroSeason(answers);
  return Object.fromEntries(
    Object.entries(marksAt(plan, plan.weeks.length))
      .map(([id, mark]) => [id, Math.min(READY, Math.floor(mark))] as const)
      .filter(([, mark]) => mark > 0)
  );
}

