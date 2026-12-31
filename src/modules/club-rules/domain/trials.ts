import { z } from "zod";

import type { ClubSport } from "./rules";

/** Hours that a place is kept for whoever is next in the line. */
export const HOLDS = [24, 48, 72] as const;
export const BRING_MAX = 300;
export const MOST_MAX = 20;
export const AGE_MAX = 99;

const age = z.number().int().min(0).max(AGE_MAX);
/**
 * How the club wants its trials. As in every rule, only what it has changed: what is not here is what Zaltyko proposes (docs/producto/reservar-prueba.md).
 */
export const trialRulesSchema = z
  .object({
    groups: z
      .record(
        z.guid(),
        z
          .object({ on: z.boolean(), most: z.number().int().min(1).max(MOST_MAX), ages: z.tuple([age, age]).refine(([from, to]) => from <= to, "La edad mínima es mayor que la máxima") })
          .partial()
          .strict()
      )
      .refine((all) => Object.keys(all).length <= 300, "Demasiados grupos"),
    bring: z.object({ gaf: z.string().trim().max(BRING_MAX), gam: z.string().trim().max(BRING_MAX), gr: z.string().trim().max(BRING_MAX) }).partial().strict(),
    /** What a trial costs, in cents and paid there. Zero is free. */
    cents: z.number().int().min(0).max(100_000_000),
    hold: z.union([z.literal(24), z.literal(48), z.literal(72)]),
    /** Without asking her. */
    auto: z.boolean(),
    remind: z.boolean(),
  })
  .partial()
  .strict();
export type TrialRules = z.output<typeof trialRulesSchema>;

/** OURS: no coach of each sport has read them yet. */
export const BRING: Readonly<Record<ClubSport, string>> = {
  gaf: "Ropa ajustada, sin cremalleras ni botones, y el pelo recogido si es largo. Se entrena sin zapatos.",
  gam: "Pantalón corto y camiseta ajustada. Se entrena sin zapatos.",
  gr: "Ropa cómoda y ajustada, calcetines y el pelo recogido si es largo. El aparato lo pone el club.",
};
/** OURS: how many may try at once. In rhythmic the floor is one. */
const MOST: Readonly<Record<ClubSport, number>> = { gaf: 2, gam: 2, gr: 1 };
export const DEFAULTS = { cents: 0, hold: 48, auto: true, remind: true } as const;

export interface KnownGroup {
  id: string;
  name: string;
  sport: ClubSport | null;
  /** It competes or is a set of five: nobody new comes in with a trial. */
  competes: boolean;
  /** Of who trains there, or null when they are too few to say. */
  ages: [number, number] | null;
}
export interface TrialGroup extends KnownGroup {
  on: boolean;
  /** The club wants new people in it, whether or not enough is known to choose it alone: its line goes on. */
  wanted: boolean;
  most: number;
}
/** A group as the club wants it. Without a sport or without ages nobody can choose it well, so it is not offered whatever she said. */
export function trialGroup(group: KnownGroup, rules: TrialRules | undefined): TrialGroup {
  const said = rules?.groups?.[group.id];
  const ages = said?.ages ?? group.ages;
  const wanted = said?.on ?? !group.competes;
  return { ...group, ages, wanted, on: wanted && group.sport !== null && ages !== null, most: said?.most ?? (group.sport ? MOST[group.sport] : 1) };
}
export const trialSettings = (rules: TrialRules | undefined) => ({
  cents: rules?.cents ?? DEFAULTS.cents, hold: rules?.hold ?? DEFAULTS.hold, auto: rules?.auto ?? DEFAULTS.auto, remind: rules?.remind ?? DEFAULTS.remind,
  bring: { ...BRING, ...rules?.bring },
});

/** Three at least, so that nobody's age is told; with eight or more, without the two ends. The age is the one they turn this year. */
export function agesOf(births: readonly number[], year: number): [number, number] | null {
  if (births.length < 3) return null;
  const all = births.map((born) => year - born).sort((a, b) => a - b);
  const cut = all.length >= 8 ? 1 : 0;
  return [Math.max(0, all[cut]!), Math.min(AGE_MAX, all[all.length - 1 - cut]!)];
}
