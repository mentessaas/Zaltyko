import { z } from "zod";

import { ADVICE_IDS } from "@/modules/business-week/domain/advice-ids";

import type { Course } from "./course";
import { trialRulesSchema, type KnownGroup } from "./trials";

/** Women's artistic, men's artistic and rhythmic are three: their levels, their ages and what fills a group are not the same. */
export const CLUB_SPORTS = ["gaf", "gam", "gr"] as const;
export type ClubSport = (typeof CLUB_SPORTS)[number];
export const SPORT_WORDS: Readonly<Record<ClubSport, string>> = { gaf: "artística femenina", gam: "artística masculina", gr: "rítmica" };
/** As they are called there: in Mexico, «femenil» and «varonil». */
export const sportWords = (country: string): Readonly<Record<ClubSport, string>> => (country.toUpperCase() === "MX" ? { ...SPORT_WORDS, gaf: "artística femenil", gam: "artística varonil" } : SPORT_WORDS);

const month = z.number().int().min(1).max(12);
const courseSchema = z.object({ start: month, end: month, ask: month }).strict().refine(({ start, end }) => start !== end, "Empieza y acaba en el mismo mes");

/**
 * What the club has changed, and only that: whatever is not here is what Zaltyko proposes, also if the proposal gets better one day.
 * To go back to the proposal is to take it away from here.
 */
export const clubRulesSchema = z
  .object({
    course: courseSchema.nullable(),
    /** Advice she does not want. */
    off: z.array(z.enum(ADVICE_IDS)).max(ADVICE_IDS.length),
    /** The sport of a group, by its id. */
    sports: z.record(z.guid(), z.enum(CLUB_SPORTS)).refine((all) => Object.keys(all).length <= 300, "Demasiados grupos"),
    /** How it wants its trials: they have a form of their own. */
    trials: trialRulesSchema.optional(),
  })
  .strict();
export type ClubRules = z.output<typeof clubRulesSchema>;
export const NO_RULES: ClubRules = { course: null, off: [], sports: {} };

export interface ClubRulesView {
  /** The line these rules come from: what is saved is refused if somebody has changed them meanwhile. */
  seen: string | null;
  rules: ClubRules;
  /** What Zaltyko proposes for its country. Null: it has to say it. */
  proposed: Course | null;
  /** `known`: the sport Zaltyko knows without being told. */
  groups: Array<Omit<KnownGroup, "sport"> & { known: ClubSport | null }>;
  currency: string;
  /** What each sport is called in its country. */
  words: Readonly<Record<ClubSport, string>>;
}
