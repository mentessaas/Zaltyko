import { z } from "zod";

/**
 * What the sisters pay. Pure: the same on the screen, before anything is saved, and in the server. No percentage is ours: a club begins
 * with what most of them do and changes it. Nobody is a sister for her surnames: they are who has the same home in the club.
 */
export const MAX_PERCENT = 99;
/** One decimal at most: 7,5. The ledger does not take a fee of nothing, so nobody pays zero. */
const percent = z.number().gt(0).max(MAX_PERCENT).refine((value) => Number.isInteger(Math.round(value * 1000) / 100));

export const sisterRuleSchema = z
  .object({
    /** From the second one on, and the dearest fee whole; or every one of them. */
    who: z.enum(["next", "all"]),
    /** The second one, or each one when they are two. */
    second: percent,
    /** The third and the rest, or each one when they are three or more. */
    third: percent,
    /** On the enrolment too, and not only on the fee. */
    enrolment: z.boolean(),
    /** Homes with an agreement of their own. */
    except: z.array(z.guid().transform((id) => id.toLowerCase())).max(500),
  })
  .strict();
export type SisterRule = z.output<typeof sisterRuleSchema>;
export const TO_BEGIN: SisterRule = { who: "next", second: 10, third: 20, enrolment: false, except: [] };

export interface Sister {
  athleteId: string;
  name: string;
  /** Her whole fee, to know which one is the dearest. */
  cents: number;
}

/** The dearest first. The same on every machine: with the same fee, by name, and with the same name by id. */
export const inTurn = <One extends Sister>(sisters: readonly One[]): One[] =>
  [...sisters].sort((one, other) => other.cents - one.cents || one.name.localeCompare(other.name, "es") || (one.athleteId < other.athleteId ? -1 : 1));

/** How much less each one of a home pays, by her id. Whoever pays whole is not in it. `sisters`: only the ones that pay in that month. */
export function percentsOf(familyId: string, sisters: readonly Sister[], rule: SisterRule | null): Map<string, number> {
  if (!rule || sisters.length < 2 || rule.except.includes(familyId.toLowerCase())) return new Map();
  const order = inTurn(sisters);
  return new Map(order.flatMap(({ athleteId }, at) => {
    if (rule.who === "all") return [[athleteId, order.length > 2 ? rule.third : rule.second] as const];
    return at === 0 ? [] : [[athleteId, at === 1 ? rule.second : rule.third] as const];
  }));
}

/** To the cent, and never nothing. */
export const less = (cents: number, percentOff: number | undefined): number => (percentOff ? Math.max(1, cents - Math.round((cents * percentOff) / 100)) : cents);

/** «10», «7,5» or «12 %»; null when it is not a percentage. */
export function parsePercent(text: string): number | null {
  const plain = text.trim().replace(/\s*%$/u, "").replace(",", ".");
  const value = Number(plain);
  return /^\d{1,2}(\.\d)?$/u.test(plain) && value > 0 && value <= MAX_PERCENT ? value : null;
}
export const percentText = (value: number): string => String(value).replace(".", ",");
