import { z } from "zod";

import { lengthOf, monthOfCourse, seasonOf, type Course } from "@/modules/club-rules/domain/course";
import { later } from "@/modules/extra-charges/domain/extra-charge";
import { less } from "@/modules/sister-discount/domain/sister-discount";
import { HARD_MAX_CENTS } from "@/modules/organizations/domain/currencies";

/**
 * A group that pays its course in two, three or four instalments instead of by the month. Pure: the same on the screen and in the server.
 * Every amount and every date is the club's: what is here only proposes. Months are "2027-01" and days "2027-01-20".
 */
export const HOW_MANY = [2, 3, 4] as const;
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u);
const cents = z.number().int().min(1).max(HARD_MAX_CENTS);

export const seasonFeeSchema = z
  .object({
    /** «2026-27». */
    season: z.string().regex(/^\d{4}(-\d{2})?$/u),
    /** The months it stands for: in them the group has no fee of the month. */
    from: month,
    to: month,
    currency: z.string().regex(/^[A-Z]{3}$/u),
    instalments: z.array(z.object({ dueOn: z.iso.date(), cents }).strict()).min(HOW_MANY[0]).max(HOW_MANY.at(-1)!),
    /** What it costs to pay it at once. Null: the same. */
    onceCents: cents.nullable(),
    /** Whoever comes in the middle: only the instalments that are left, or all of them. */
    joining: z.enum(["left", "all"]),
  })
  .strict()
  .refine(({ from, to }) => from <= to)
  .refine(({ from, to, instalments }) => instalments.every(({ dueOn }, at) => dueOn.slice(0, 7) >= from && dueOn.slice(0, 7) <= to && (at === 0 || dueOn > instalments[at - 1]!.dueOn)));
export type SeasonFee = z.output<typeof seasonFeeSchema>;

export const totalOf = ({ instalments }: Pick<SeasonFee, "instalments">): number => instalments.reduce((sum, one) => sum + one.cents, 0);
export const onceOf = (fee: Pick<SeasonFee, "instalments" | "onceCents">): number => fee.onceCents ?? totalOf(fee);

/** Whole units, and what does not divide goes in the first one: 725 in three is 243, 241 and 241. */
export function split(total: number, many: number): number[] {
  const each = Math.floor(total / 100 / many) * 100;
  return Array.from({ length: many }, (_, at) => (at === 0 ? total - each * (many - 1) : each));
}

const addMonths = (from: string, months: number): string => {
  const [year, at] = from.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, at - 1 + months, 1)).toISOString().slice(0, 7);
};

/** The course that is charged now: the one that runs or, in the holidays and when there is no room left for four instalments, the next. */
export function monthsOf(today: string, course: Course): Pick<SeasonFee, "season" | "from" | "to"> {
  const now = today.slice(0, 7);
  const running = monthOfCourse(today, course);
  const at = running !== null && lengthOf(course) - running > HOW_MANY.at(-1)! ? running : null;
  const away = (((course.start - Number(now.slice(5))) % 12) + 12) % 12 || (running === null ? 0 : 12);
  const begins = at === null ? addMonths(now, away) : addMonths(now, -at);
  return { season: seasonOf(`${begins}-01`, course).name, from: begins > now ? begins : now, to: addMonths(begins, 11) };
}

/** Days to begin with, the 15th of months that are still to come and before the course ends. The club changes them. */
export function proposedDays(today: string, course: Course, many: number): string[] {
  const { from } = monthsOf(today, course);
  const left = lengthOf(course) - (monthOfCourse(`${from}-01`, course) ?? 0);
  // The first weeks are for the enrolment: the first one falls a month after.
  const step = Math.max(1, Math.floor((left - 1) / many));
  return Array.from({ length: many }, (_, at) => `${addMonths(from, 1 + at * step)}-15`);
}

/** What a course costs with the fee it had by the month. */
export const asMonths = (monthly: number, course: Course): number => monthly * lengthOf(course);

/** As the club and the family read it, and what keeps anybody from being charged twice. */
export const instalmentName = ({ season, instalments }: Pick<SeasonFee, "season" | "instalments">, at: number): string => `Curso ${season}, plazo ${at + 1} de ${instalments.length}`;
export const onceName = ({ season }: Pick<SeasonFee, "season">): string => `Curso ${season}, de una vez`;
/** Anything of this course, however many instalments it had when it was charged. */
export const isOfSeason = (name: string, season: string): boolean => name.toLowerCase().startsWith(`curso ${season},`);
const numberIn = (name: string): number | null => Number(/, plazo (\d) de \d$/iu.exec(name)?.[1]) || null;

export const standsFor = (fee: Pick<SeasonFee, "from" | "to">, period: string): boolean => fee.from <= period && period <= fee.to;

export interface Payer {
  athleteId: string;
  /** The day she came into this group. */
  since: string;
  /** What she has been charged already, by its name. */
  has: readonly string[];
}

/** One thing to prepare for some gymnasts of a group. */
export interface SeasonDue {
  /** From 0; null when it is the whole course at once. */
  at: number | null;
  name: string;
  cents: number;
  dueOn: string;
  athleteIds: string[];
}

/**
 * What a group has to prepare in a month: the instalment that falls in it, and any earlier one that was never prepared. Whoever has paid
 * at once owes nothing else, and whoever came after a day does not owe it, unless the club wants the whole course.
 */
export function dueIn(fee: SeasonFee, payers: readonly Payer[], period: string, today: string): SeasonDue[] {
  if (!standsFor(fee, period)) return [];
  return fee.instalments.flatMap(({ dueOn, cents: each }, at): SeasonDue[] => {
    if (dueOn.slice(0, 7) > period) return [];
    const athleteIds = payers
      .filter(({ since, has }) => {
        const mine = has.filter((name) => isOfSeason(name, fee.season));
        if (mine.some((name) => numberIn(name) === null || numberIn(name) === at + 1)) return false;
        return fee.joining === "all" || since <= dueOn;
      })
      .map(({ athleteId }) => athleteId);
    return athleteIds.length ? [{ at, name: instalmentName(fee, at), cents: each, dueOn: dueOn > today ? dueOn : later(today, 7), athleteIds }] : [];
  });
}

/** The same things with the discount of the sisters taken off: whoever pays another price goes apart. */
export function withPercents(due: readonly SeasonDue[], percents: ReadonlyMap<string, number>): SeasonDue[] {
  return due.flatMap((one) => {
    const by = new Map<number, string[]>();
    for (const id of one.athleteIds) by.set(less(one.cents, percents.get(id)), [...(by.get(less(one.cents, percents.get(id))) ?? []), id]);
    return [...by].sort(([a], [b]) => b - a).map(([each, athleteIds]) => ({ ...one, cents: each, athleteIds }));
  });
}

/** Who may still pay it all at once: only who has not been charged anything of this course and owes the first instalment. */
export const canPayAtOnce = (fee: SeasonFee, payers: readonly Payer[], due: readonly SeasonDue[]): string[] => {
  const first = new Set(due.filter(({ at }) => at === 0).flatMap(({ athleteIds }) => athleteIds));
  return payers.filter(({ athleteId, has }) => first.has(athleteId) && !has.some((name) => isOfSeason(name, fee.season))).map(({ athleteId }) => athleteId);
};

/** The month in which the next instalment has to be prepared, from this one on. `made`: the names of what is prepared already. Null: there are no more. */
export function nextMonth(fees: readonly SeasonFee[], made: readonly string[], period: string): string | null {
  const there = new Set(made.map((name) => name.toLowerCase()));
  const months = fees.flatMap((fee) => fee.instalments.flatMap(({ dueOn }, at) => (dueOn.slice(0, 7) >= period && !there.has(instalmentName(fee, at).toLowerCase()) ? [dueOn.slice(0, 7)] : [])));
  return months.sort()[0] ?? null;
}

/** An instalment that is still to come: the family sees it before it is written down. */
export interface ComingInstalment {
  /** From 0. */
  at: number;
  of: number;
  dueOn: string;
  cents: number;
}

/** What a gymnast has ahead: from today on, without what is written down already (that is a fee as any other) and nothing if she paid at once. */
export function comingFor(fee: SeasonFee, { since, has }: Pick<Payer, "since" | "has">, today: string): ComingInstalment[] {
  const mine = has.filter((name) => isOfSeason(name, fee.season)).map(numberIn);
  if (mine.includes(null)) return [];
  return fee.instalments.flatMap(({ dueOn, cents: each }, at) => (dueOn >= today && !mine.includes(at + 1) && (fee.joining === "all" || since <= dueOn) ? [{ at, of: fee.instalments.length, dueOn, cents: each }] : []));
}
