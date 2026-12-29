import type { OwnLevel } from "./own";
import type { Sport } from "./programme";

/**
 * What the levels of each country are called, how old who competes in them is and what is needed to go up: facts, from the document that is named.
 * Never what a level asks for on each apparatus when it belongs to somebody who does not let it be copied (ADR-0029): that is written by the club.
 * OURS: `stage`, where each one is on our scale from 0 to 9.
 */
export interface NamedLevel {
  name: string;
  stage: number;
  /** As it is said there: «8 y 9 años», «desde 9 años». */
  ages?: string;
  /** To go up from it. */
  up?: string;
}
export interface NamedProgramme {
  sport: Sport;
  /** Of rhythmic: five at once. */
  five?: boolean;
  title: string;
  /** What it is and whose, in one line. */
  about: string;
  source: { text: string; href: string };
  /** Its main dates, when they are published. */
  when?: string;
  levels: readonly NamedLevel[];
}
export const COUNTRY_LEVELS: Readonly<Record<string, readonly NamedProgramme[]>> = {};
export const programmesOf = (country: string | null, sports: readonly Sport[]): readonly NamedProgramme[] =>
  (COUNTRY_LEVELS[country?.toUpperCase() ?? ""] ?? []).filter(({ sport }) => sports.includes(sport));

/** For a league that is not in the list: how long they have been at it, in the words of the gym. */
export const EXPERIENCE: ReadonlyArray<readonly [stage: number, text: string]> = [
  [0, "Su primer año de competir"],
  [2, "Dos o tres años"],
  [4, "Cuatro o cinco años"],
  [6, "Seis o siete años"],
  [8, "Ocho años o más"],
];
export const isNamed = (own: OwnLevel | null, sport: Sport, programmes: readonly NamedProgramme[]) =>
  programmes.some((one) => one.sport === sport && Boolean(one.five) === own?.five && one.levels.some(({ name, stage }) => name === own?.name && stage === own.stage));
