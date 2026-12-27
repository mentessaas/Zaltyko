import { z } from "zod";

import { CLASS_GIRLS, CLASS_MINUTES } from "@/modules/class-builder/domain/build-class";
import { EXERCISES } from "@/modules/class-builder/domain/exercises";

import { NO_CARD, USUAL_KNOWN } from "./levels";
import { buildSeason, LEVEL, mondayOf, plus, reached, type Season, type SeasonRequest, type Who } from "./season";

/**
 * What is kept of the season of a group: her answers, never the year itself, which is made again each time. There is no
 * gymnast in it: days, dates, how many they are, the age of the youngest and what comes out to nearly all of them.
 */
export const SEASON_LEVELS = ["peques", "iniciacion", "base1", "base2", "base3"] as const satisfies readonly Who[];
/** The version of these answers. Raise it only if the old ones can no longer be read: that season is prepared again. */
export const SEASON_RULES = 1;
/** From the first of May, a season goes until the summer of the year after. */
export const SEASON_DAYS_MOST = 430;
export const SEASON_OFF_MOST = 20;
export const SEASON_WISH_MOST = 3;
export const SEASON_AGES = { min: 3, max: 18 } as const;
export const OFF_NAME_MOST = 40;

/** A year with fewer or more than four digits stops the sums of days, and the season would never end. */
const day = z.iso.date("Escribe la fecha entera.").refine((date) => date >= "2000" && date < "2100", "Revisa el año de las fechas.");
const exercises = new Set(EXERCISES.map(({ id }) => id));
const own = new Set(Object.values(NO_CARD).flatMap((all) => all.map(({ id }) => id)));
/** A card that is no longer in the library is dropped, and does not close the season of the group. */
const known = (ids: ReadonlySet<string>) =>
  z.array(z.string().max(40)).max(120).transform((all) => [...new Set(all)].filter((id) => ids.has(id)));
const marks = <T extends z.ZodType>(value: T) =>
  z.record(z.string().max(40), value).transform((all) => Object.fromEntries(Object.entries(all).filter(([id]) => exercises.has(id))) as Record<string, z.output<T>>);

export const seasonAnswersSchema = z
  .object({
    who: z.enum(SEASON_LEVELS),
    from: day,
    to: day,
    main: day.nullable(),
    trials: z.array(day).max(2),
    off: z
      .array(z.object({ from: day, to: day, name: z.string().trim().min(1, "Pon un nombre a los días sin clase.").max(OFF_NAME_MOST) }).strict())
      .max(SEASON_OFF_MOST, `Hasta ${SEASON_OFF_MOST} vacaciones o fiestas.`),
    days: z.array(z.number().int().min(1).max(7)).min(1, "Di qué días entrenan.").max(7),
    minutes: z.number().int().min(CLASS_MINUTES.min).max(CLASS_MINUTES.max),
    girls: z.number().int().min(CLASS_GIRLS.min).max(CLASS_GIRLS.max),
    youngest: z.number().int().min(SEASON_AGES.min).max(SEASON_AGES.max),
    known: known(exercises),
    wish: known(exercises).pipe(z.array(z.string()).max(SEASON_WISH_MOST, `Hasta ${SEASON_WISH_MOST} cosas.`)),
    /** «Ya sale», and the day she said it. */
    out: marks(day),
    more: marks(z.number().int().min(1).max(3)),
    since: day.nullable(),
    started: known(own),
  })
  .strict()
  .superRefine(({ from, to, main, trials, off, days }, context) => {
    const wrong = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (to <= from) wrong("to", "La temporada tiene que acabar después de empezar.");
    else if (to > plus(from, SEASON_DAYS_MOST)) wrong("to", "Son demasiados meses: una temporada es un curso.");
    if (main && (main < from || main > to)) wrong("main", "Ese día queda fuera de la temporada.");
    if (trials.some((trial) => trial < from || trial > to)) wrong("trials", "El ensayo queda fuera de la temporada.");
    if (off.some((one) => one.to < one.from)) wrong("off", "Unas vacaciones acaban antes de empezar.");
    if (new Set(days).size !== days.length) wrong("days", "Hay un día repetido.");
  });

export type SeasonAnswers = z.output<typeof seasonAnswersSchema>;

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

/** The holidays that nearly every club has. She changes them: each region has its own. */
export function usualHolidays(from: string, to: string, country: string | null): SeasonRequest["off"] {
  const years = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 2 }, (_, i) => Number(from.slice(0, 4)) - 1 + i);
  return years
    .flatMap((year) => [
      ...(country === "ES"
        ? [
            { name: "Fiesta del 12 de octubre", from: `${year}-10-12`, to: `${year}-10-12` },
            { name: "Puente de diciembre", from: `${year}-12-06`, to: `${year}-12-08` },
          ]
        : []),
      { name: "Navidad", from: `${year}-12-23`, to: `${year + 1}-01-07` },
      { name: "Semana Santa", from: plus(easter(year), -6), to: plus(easter(year), 1) },
    ])
    .filter((one) => one.to >= from && one.from <= to)
    .sort((one, other) => (one.from < other.from ? -1 : 1));
}

/** The answers that the form starts with, from what the club already knows of the group. */
export function firstAnswers(input: {
  today: string;
  country: string | null;
  days: readonly number[];
  minutes: number | null;
  girls: number;
  youngest: number | null;
  /** The season before, once it is over: this one goes on from there. */
  before?: SeasonAnswers | null;
}): SeasonAnswers {
  const { today, country, before } = input;
  const from = today;
  // Until the summer; from May on, until the next one.
  const year = Number(today.slice(0, 4)) + (today.slice(5) >= "05-01" ? 1 : 0);
  const to = `${year}-06-25`;
  const last = before ? reached(before, buildSeason(before), plus(before.to, 7)) : null;
  const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));
  return {
    who: before?.who ?? "iniciacion",
    from,
    to,
    main: null,
    trials: [],
    off: [...usualHolidays(from, to, country)],
    days: input.days.length ? [...new Set(input.days)].sort() : [...(before?.days ?? [2, 4])],
    minutes: within(Math.round((input.minutes ?? before?.minutes ?? 60) / 5) * 5, CLASS_MINUTES),
    girls: within(input.girls || 10, CLASS_GIRLS),
    youngest: within(input.youngest ?? before?.youngest ?? 7, SEASON_AGES),
    known: last?.known ?? [...USUAL_KNOWN.iniciacion],
    wish: [],
    out: {},
    more: {},
    since: null,
    started: [],
  };
}

/** What the form shows of a season already going: what comes out by today, and not only what came out in September. */
export function answersToday(answers: SeasonAnswers, today: string): SeasonAnswers {
  if (mondayOf(today) <= mondayOf(answers.from)) return answers;
  const { known, started } = reached(answers, buildSeason(answers), today);
  return { ...answers, known, started };
}

/**
 * The answers as they are saved after the form. Once the year is going, it is made again from this week on, with what
 * comes out by now: what they learnt with three days a week is not lost because now there are two.
 */
export function answersFrom(form: SeasonAnswers, today: string): SeasonAnswers {
  const level = LEVEL[form.who];
  const suits = (id: string) => Boolean(EXERCISES.find((one) => one.id === id)?.goes[level]);
  const wish = form.who === "iniciacion" ? form.wish.filter(suits) : [];
  const going = mondayOf(today) > mondayOf(form.from) && today <= form.to;
  const base = { ...form, wish, main: form.who === "peques" ? null : form.main, trials: form.who.startsWith("base") ? form.trials : [] };
  if (!going) return { ...base, since: null, out: {}, more: {}, started: [] };
  const own = new Set((NO_CARD[form.who] ?? []).map(({ id }) => id));
  return {
    ...base,
    since: mondayOf(today),
    out: {},
    more: Object.fromEntries(Object.entries(form.more).filter(([id]) => !form.known.includes(id) && suits(id))),
    started: form.started.filter((id) => own.has(id)),
  };
}

export const seasonOf = (answers: SeasonAnswers): Season => buildSeason(answers);
