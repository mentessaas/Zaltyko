import { z } from "zod";

import { CLASS_GIRLS, CLASS_MINUTES } from "@/modules/class-builder/domain/build-class";
import { EXERCISES } from "@/modules/class-builder/domain/exercises";

import { mondayOf, plus, weekday } from "./dates";
import { ALONE_LEVELS, MEXICO_ALONE, endingMarks, isBase, macroAnswersFrom, macroAnswersSchema, MACRO_LEVELS, MAIN_NAME, MEN_LEVELS, sportOfWho, TRAINING_MINUTES, type MacroAnswers, type MacroLevel } from "./macro/answers";
import { whyNoProgramme } from "./macro/countries";
import { programmesOf } from "./macro/country-levels";
import { startingAsks, writtenFor, type WrittenList } from "./macro/own";
import type { Sport } from "./macro/programme";
import { buildSeason, LEVEL, reached, type SeasonRequest, type Who } from "./season";
import { datesProblems, datesShape, daySchema, groupShape, SEASON_AGES } from "./shared";

/**
 * What is kept of the season of a group: her answers, never the year itself, which is made again each time. There is no
 * gymnast in it: days, dates, how many they are, the age of the youngest and what comes out to nearly all of them.
 * Who does not compete has one kind of season, by exercises of the library; who competes, the macrocycle of its programme.
 */
export const PLAY_LEVELS = ["peques", "iniciacion"] as const satisfies readonly Who[];
export const SEASON_LEVELS = [...PLAY_LEVELS, ...MACRO_LEVELS] as const;
/** The version of these answers. Raise it only if the old ones can no longer be read: that season is prepared again. */
export const SEASON_RULES = 2;
export const SEASON_WISH_MOST = 3;

const exercises = new Set(EXERCISES.map(({ id }) => id));
/** A card that is no longer in the library is dropped, and does not close the season of the group. */
const known = z.array(z.string().max(40)).max(120).transform((all) => [...new Set(all)].filter((id) => exercises.has(id)));
const marks = <T extends z.ZodType>(value: T) =>
  z.record(z.string().max(40), value).transform((all) => Object.fromEntries(Object.entries(all).filter(([id]) => exercises.has(id))) as Record<string, z.output<T>>);

export const playAnswersSchema = z
  .object({
    who: z.enum(PLAY_LEVELS),
    ...datesShape,
    ...groupShape,
    main: daySchema.nullable(),
    minutes: z.number().int().min(CLASS_MINUTES.min).max(CLASS_MINUTES.max),
    known,
    wish: known.pipe(z.array(z.string()).max(SEASON_WISH_MOST, `Hasta ${SEASON_WISH_MOST} cosas.`)),
    /** «Ya sale», and the day she said it. */
    out: marks(daySchema),
    more: marks(z.number().int().min(1).max(3)),
    since: daySchema.nullable(),
  })
  .strict()
  .superRefine((answers, context) => {
    for (const [path, message] of datesProblems(answers)) context.addIssue({ code: "custom", path: [path], message });
  });
export type PlayAnswers = z.output<typeof playAnswersSchema>;
export type SeasonAnswers = PlayAnswers | MacroAnswers;

/** One or the other by its level, so that what is wrong is said of the one she is preparing. */
export const seasonAnswersSchema = z.unknown().transform((input, context): SeasonAnswers => {
  const who = (input as { who?: unknown } | null)?.who;
  const read = (typeof who === "string" && isBase(who) ? macroAnswersSchema : playAnswersSchema).safeParse(input);
  if (read.success) return read.data;
  for (const issue of read.error.issues) context.addIssue({ ...issue } as Parameters<typeof context.addIssue>[0]);
  return z.NEVER;
});

export const competes = (answers: SeasonAnswers): answers is MacroAnswers => isBase(answers.who);

/** What was saved, or null when it is no longer understood. */
export function readAnswers(stored: unknown): SeasonAnswers | null {
  const read = seasonAnswersSchema.safeParse(stored);
  return read.success ? read.data : null;
}

/** Sunday of Easter (Meeus). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return `${year}-${String(Math.floor(f / 31)).padStart(2, "0")}-${String((f % 31) + 1).padStart(2, "0")}`;
}

/** The fourth Thursday of November. */
function thanksgiving(year: number): string {
  const first = weekday(`${year}-11-01`);
  return `${year}-11-${String(((4 - first + 7) % 7) + 22).padStart(2, "0")}`;
}

/** The holidays that nearly every club has. She changes them: each region has its own. */
export function usualHolidays(from: string, to: string, country: string | null): SeasonRequest["off"] {
  const years = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 2 }, (_, i) => Number(from.slice(0, 4)) - 1 + i);
  return years
    .flatMap((year) => [
      ...(country === "ES"
        ? [
            { name: "Fiesta del 12 de octubre", from: `${year}-10-12`, to: `${year}-10-12` },
            { name: "Puente de diciembre", from: `${year}-12-06`, to: `${year}-12-08` },
            { name: "Verano", from: `${year}-08-01`, to: `${year}-08-21` },
          ]
        : []),
      ...(country === "US"
        ? [
            // OURS, from the federal days: from Thursday to Sunday, and the week between the holidays. Each district has its own.
            { name: "Thanksgiving", from: thanksgiving(year), to: plus(thanksgiving(year), 3) },
            { name: "Vacaciones de invierno", from: `${year}-12-24`, to: `${year + 1}-01-01` },
          ]
        : country === "MX"
          ? [
            // SEP, school calendar 2026-2027 (bulletin 235, 15 July 2026). Of the other years, OURS: the same two weeks.
            { name: "Vacaciones de invierno", from: `${year}-12-21`, to: `${year + 1}-01-06` },
            { name: "Semana Santa", from: plus(easter(year), -6), to: plus(easter(year), 6) },
          ]
        : [
            { name: "Navidad", from: `${year}-12-23`, to: `${year + 1}-01-07` },
            { name: "Semana Santa", from: plus(easter(year), -6), to: plus(easter(year), 1) },
          ]),
    ])
    .filter((one) => one.to >= from && one.from <= to)
    .sort((one, other) => (one.from < other.from ? -1 : 1));
}

/** OURS. What a group that starts usually brings. She takes out what does not come out. */
const USUAL_KNOWN = ["sal-saltos", "sal-cajon", "rod-balancin", "rod-cuna", "pin-conejo", "par-colgada", "bar-jirafa"];

/**
 * What the form is filled in with: the questions of both kinds at once, so that going from one level to another loses
 * nothing. The competition may still have no date.
 */
export type SeasonDraft = Omit<PlayAnswers, "who"> & Omit<MacroAnswers, "who" | "main"> & { who: SeasonAnswers["who"] };

const noMacro = (): Pick<SeasonDraft, "programme" | "name" | "meets" | "picks" | "controls" | "past" | "exercises" | "own" | "asks"> => ({
  programme: "rfeg-2027",
  name: MAIN_NAME,
  meets: [],
  picks: {},
  controls: [],
  past: [],
  exercises: [],
  own: null,
  asks: [],
});
export const draftOf = (answers: SeasonAnswers): SeasonDraft =>
  competes(answers)
    ? { ...answers, known: [...USUAL_KNOWN], wish: [], out: {}, more: {}, since: null }
    : { ...answers, ...noMacro() };

/** Only the answers of the kind of season that she has chosen. To be checked with the schema. */
export function answersOf(draft: SeasonDraft): unknown {
  const { known: has, wish, out, more, since, programme, name, meets, picks, controls, past, exercises, own, asks, routines, mainEvent, ...shared } = draft;
  if (isBase(draft.who)) return { ...shared, programme, name, meets, picks, controls, past, exercises, own, asks, ...(routines ? { routines } : {}), ...(mainEvent ? { mainEvent } : {}) };
  return { ...shared, main: draft.who === "peques" ? null : draft.main, known: has, wish, out, more, since };
}

const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));
/** How long a class can be for each kind of season. */
export const minutesFor = (who: SeasonAnswers["who"]) => (isBase(who) ? TRAINING_MINUTES : CLASS_MINUTES);

/** OURS. The level that whoever is that old usually competes in, to start with: she changes it. */
function levelByAge(sport: Sport, age: number, country: string | null): MacroLevel {
  if (sport === "gr" && country === "MX") return MEXICO_ALONE[[12, 14].filter((most) => age > most).length]!;
  if (sport === "gam") return MEN_LEVELS[[9, 11, 13, 16].filter((most) => age > most).length]!;
  return ALONE_LEVELS[[8, 9, 11, 13, 15].filter((most) => age > most).length]!;
}

/** The answers that the form starts with, from what the club already knows of the group. */
export function firstAnswers(input: {
  today: string;
  country: string | null;
  days: readonly number[];
  minutes: number | null;
  girls: number;
  youngest: number | null;
  /** What the group can prepare. */
  sports?: readonly Sport[];
  /** The season before, once it is over: this one goes on from there. */
  before?: SeasonAnswers | null;
  /** The lists that other groups of the club have made theirs. */
  written?: readonly WrittenList[];
}): SeasonDraft {
  const { today, country, before } = input;
  const from = today;
  // Until the summer; from May on, until the next one.
  const year = Number(today.slice(0, 4)) + (today.slice(5) >= "05-01" ? 1 : 0);
  const to = `${year}-06-25`;
  const sports = input.sports ?? ["gaf"];
  const suits = before && sports.includes(competes(before) ? sportOfWho(before.who) : "gaf");
  /** Where what each level asks for is not here, the club writes it: beginning with the first one of the list of its country. */
  const listed = sports.includes("gaf") || !whyNoProgramme(country, sports) ? undefined : (programmesOf(country, sports)[0]?.levels[0] ?? { name: "Nuestro nivel", stage: 2 });
  const own = listed && { name: listed.name, stage: listed.stage, five: false };
  const who = suits ? before.who : sports.includes("gaf") ? "iniciacion" : listed ? (`own-${sports[0]!}` as const) : levelByAge(sports[0]!, input.youngest ?? 7, country);
  const base: SeasonDraft = {
    who,
    from,
    to,
    main: null,
    off: [...usualHolidays(from, to, country)],
    days: input.days.length ? [...new Set(input.days)].sort() : [...(before?.days ?? [2, 4])],
    minutes: within(Math.round((input.minutes ?? before?.minutes ?? 60) / 5) * 5, minutesFor(who)),
    girls: within(input.girls || 10, CLASS_GIRLS),
    youngest: within(input.youngest ?? before?.youngest ?? 7, SEASON_AGES),
    known: [...USUAL_KNOWN],
    wish: [],
    out: {},
    more: {},
    since: null,
    ...noMacro(),
    ...(own && !suits ? { own, asks: [...(writtenFor(sports[0]!, own, input.written ?? [])?.asks ?? startingAsks(sports[0]!, own.stage))] } : {}),
  };
  if (!before || !suits) return base;
  if (!competes(before)) return { ...base, known: reached(before, buildSeason(before), plus(before.to, 7)) };
  const marked = endingMarks(before);
  const controls = Object.keys(marked).length ? [{ on: from, marks: marked }] : [];
  return { ...base, name: before.name, picks: before.picks, exercises: before.exercises, own: before.own, asks: before.asks, controls, ...(before.routines ? { routines: before.routines } : {}) };
}

/** What the form shows of a season already going: what comes out by today, and not only what came out in September. */
export function answersToday(answers: PlayAnswers, today: string): PlayAnswers {
  if (mondayOf(today) <= mondayOf(answers.from)) return answers;
  return { ...answers, known: reached(answers, buildSeason(answers), today) };
}

/**
 * The answers as they are saved after the form. Once the year is going, it is made again from this week on, with what
 * comes out by now: what they learnt with three days a week is not lost because now there are two.
 */
export function answersFrom(form: PlayAnswers, today: string): PlayAnswers {
  const level = LEVEL[form.who];
  const suits = (id: string) => Boolean(EXERCISES.find((one) => one.id === id)?.goes[level]);
  const wish = form.who === "iniciacion" ? form.wish.filter(suits) : [];
  const going = mondayOf(today) > mondayOf(form.from) && today <= form.to;
  const base = { ...form, wish, main: form.who === "peques" ? null : form.main };
  if (!going) return { ...base, since: null, out: {}, more: {} };
  return {
    ...base,
    since: mondayOf(today),
    out: {},
    more: Object.fromEntries(Object.entries(form.more).filter(([id]) => !form.known.includes(id) && suits(id))),
  };
}

/** What is saved of what she has written in the form, over what there was. */
export function savedFrom(form: SeasonAnswers, before: SeasonAnswers | null, today: string): SeasonAnswers {
  return competes(form) ? macroAnswersFrom(form, before && competes(before) ? before : null, today) : answersFrom(form, today);
}
