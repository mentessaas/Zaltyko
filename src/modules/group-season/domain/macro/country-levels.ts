import { FIG_MANUAL, figClasses } from "./fig-classes";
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
  /** As it is said there: «8 y 9 años», «Desde 9 años». */
  ages?: string;
  /** To go up from it. */
  up?: string;
  /** The least points that its document asks for in it, without saying what for. */
  least?: string;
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
/** The ages and the scores to go up: read in the documents of each federation on 29 December 2026. */
const from = (years: number) => `Desde ${years} años`;
const NOT_OURS = "Los nombres, las edades y las notas son suyos. Zaltyko no está afiliado a USA Gymnastics.";
const USAG: readonly NamedProgramme[] = [
  {
    sport: "gaf",
    title: "Compiten en femenina, por niveles",
    about: NOT_OURS,
    source: { text: "Reglas de USA Gymnastics, femenina", href: "https://usagym.org/women/rules/" },
    when: "En 2027, el campeonato del nivel 9 es del 7 al 9 de mayo, y el nacional del nivel 10, del 13 al 16 de mayo. El de tu estado lo pone su comité.",
    levels: [
      { name: "Nivel 1", stage: 0, ages: from(4) },
      { name: "Nivel 2", stage: 0, ages: from(5) },
      { name: "Nivel 3", stage: 1, ages: from(6) },
      { name: "Nivel 4", stage: 2, ages: from(7), up: "34,00 en la suma" },
      { name: "Nivel 5", stage: 3, ages: from(7), up: "32,00 en la suma" },
      { name: "Nivel 6", stage: 4, ages: from(7), up: "32,00 en la suma" },
      { name: "Nivel 7", stage: 5, ages: from(7), up: "32,00 en la suma, u 8,50 en un aparato" },
      { name: "Nivel 8", stage: 6, ages: from(8), up: "34,00 en la suma, u 8,50 en un aparato" },
      { name: "Nivel 9", stage: 8, ages: from(8), up: "34,00 en la suma, u 8,50 en un aparato" },
      { name: "Nivel 10", stage: 9, ages: from(9) },
    ],
  },
  {
    sport: "gaf",
    title: "Compiten en femenina, en Xcel",
    about: NOT_OURS,
    source: { text: "Reglas de USA Gymnastics, femenina", href: "https://usagym.org/women/rules/" },
    when: "En 2027, el campeonato nacional de Xcel es del 10 al 13 de junio. El de tu estado lo pone su comité.",
    levels: [
      { name: "Xcel Bronze", stage: 0, ages: from(5) },
      { name: "Xcel Silver", stage: 1, ages: from(6) },
      { name: "Xcel Gold", stage: 2, ages: from(7), up: "32,00 en la suma, u 8,50 en un aparato" },
      { name: "Xcel Platinum", stage: 4, ages: from(8), up: "32,00 en la suma, u 8,50 en un aparato" },
      { name: "Xcel Diamond", stage: 5, ages: from(9), up: "32,00 en la suma, u 8,50 en un aparato" },
      { name: "Xcel Sapphire", stage: 7, ages: from(12) },
    ],
  },
  {
    sport: "gam",
    title: "Compiten en masculina, por niveles",
    about: `${NOT_OURS} Los grupos de edad de los niveles 7 a 10 están en sus reglas, página 37; la tabla entera, en su manual, que es de pago.`,
    source: { text: "Reglas de USA Gymnastics, masculina", href: "https://usagym.org/men/rules/" },
    when: "En 2027, los campeonatos del este y del oeste son del 30 de abril al 2 de mayo, y el nacional, del 13 al 16 de mayo.",
    levels: ([3, 4, 5, 6, 7, 8, 9, 10] as const).map((n) => ({ name: `Nivel ${n}`, stage: [0, 1, 2, 3, 4, 6, 7, 8][n - 3]! })),
  },
  {
    sport: "gr",
    title: "Compiten en individual, por niveles",
    about: NOT_OURS,
    source: { text: "Reglas de USA Gymnastics, rítmica", href: "https://usagym.org/rhythmic/rules/" },
    when: "En 2027, los regionales van del 24 de abril al 9 de mayo, y el campeonato nacional por niveles es el 12 y el 13 de junio. Son fechas provisionales.",
    levels: [
      { name: "Nivel 3", stage: 0, ages: from(6) },
      { name: "Nivel 4", stage: 1, ages: from(6) },
      { name: "Nivel 5", stage: 3, ages: from(7) },
      { name: "Nivel 6", stage: 4, ages: from(8) },
      { name: "Nivel 7", stage: 5, ages: from(9) },
      { name: "Nivel 8", stage: 6, ages: from(10) },
    ],
  },
  {
    sport: "gr",
    five: true,
    title: "Compiten en grupo",
    about: NOT_OURS,
    source: { text: "Reglas de USA Gymnastics, rítmica", href: "https://usagym.org/rhythmic/rules/" },
    levels: [
      { name: "Beginner", stage: 0, ages: from(6) },
      { name: "Intermediate", stage: 3, ages: from(8) },
      { name: "Advanced", stage: 4, ages: from(9) },
    ],
  },
];
/**
 * Ages, on 31 December, and least points, from the calls of Mexico City for 2026, women's and men's, page 2 of each. The federation's own call for 2026
 * gives the same ages, from level 7 in women's and from level 4 in men's. Of Xcel Oro the call gives two ages that do not agree: none is said here.
 */
const CALLS = "https://www.uniondegimnastascdmx.com/_files/ugd/";
export const MEXICO_WHEN =
  "La final de la Olimpiada Nacional CONADE 2027 es entre abril y junio. A 29 de diciembre de 2026, la Federación Mexicana no había publicado las fechas de sus nacionales de 2027.";
const PYRAMID = { text: "Convocatoria femenil de Ciudad de México, 2026, página 2", href: `${CALLS}f73712_0fcd5f0387a64acea783a9a69821f40f.pdf#page=2` };
const least = (sum: string, each: string) => `${sum} en la suma y ${each} en cada aparato`;
const FMG: readonly NamedProgramme[] = [
  {
    sport: "gaf",
    title: "Compiten en femenil, por niveles",
    about: "Los nombres, las edades y los puntos son los de su convocatoria.",
    source: PYRAMID,
    when: MEXICO_WHEN,
    levels: [
      { name: "Nivel 1", stage: 0, ages: from(5) },
      { name: "Nivel 2", stage: 0, ages: from(5) },
      { name: "Nivel 3", stage: 1, ages: from(6), least: least("32,00", "7,60") },
      { name: "Nivel 4", stage: 2, ages: from(7), least: least("32,00", "7,60") },
      { name: "Nivel 5", stage: 3, ages: from(8), least: least("32,00", "7,60") },
      { name: "Nivel 6", stage: 4, ages: from(8), least: least("32,00", "7,60") },
      { name: "Nivel 7", stage: 5, ages: from(9), least: least("32,00", "7,60") },
      { name: "Nivel 8", stage: 6, ages: from(10), least: least("33,00", "7,60") },
      { name: "Nivel 9", stage: 8, ages: from(12), least: least("33,00", "7,00") },
      { name: "Nivel 10", stage: 9, ages: from(14), least: least("33,00", "7,00") },
      { name: "Junior FIG", stage: 9, ages: "14 y 15 años" },
      { name: "FIG", stage: 9, ages: from(16) },
    ],
  },
  {
    sport: "gaf",
    title: "Compiten en femenil, en Xcel",
    about: "Los nombres y las edades son los de su convocatoria.",
    source: PYRAMID,
    levels: [
      { name: "Xcel Bronce", stage: 0, ages: from(6) },
      { name: "Xcel Plata", stage: 1, ages: from(6) },
      { name: "Xcel Oro", stage: 2 },
      { name: "Xcel Platino", stage: 4, ages: from(8) },
      { name: "Xcel Diamante", stage: 5, ages: from(9) },
    ],
  },
  {
    sport: "gam",
    title: "Compiten en varonil, por niveles",
    about: "Los nombres y las edades son los de su convocatoria.",
    source: { text: "Convocatoria varonil de Ciudad de México, 2026, página 2", href: `${CALLS}f73712_e2dcfbb0a06a43db9aa5ff43740f81d1.pdf#page=2` },
    when: MEXICO_WHEN,
    levels: ([[4, 0], [5, 0], [6, 0], [7, 1], [8, 2], [10, 3], [12, 4], [12, 6], [14, 7], [16, 8]] as const).map(([years, stage], i) => ({ name: `Nivel ${i + 1}`, stage, ages: from(years) })),
  },
  {
    sport: "gr",
    title: "Compiten en individual, en el programa de desarrollo",
    about: "Los nombres y las edades son los de su pirámide.",
    source: { text: "Pirámide de desarrollo de rítmica", href: `${CALLS}f73712_0428a8913a9d47ca8d07833d7f3b9c47.pdf` },
    levels: [
      { name: "N1", stage: 0, ages: from(3) },
      { name: "N2", stage: 0, ages: from(6) },
      { name: "N3", stage: 1, ages: from(8) },
      { name: "N4", stage: 2, ages: from(10) },
    ],
  },
];
/** For whoever does not have its programme here: the one of the International Federation, that is for any country. */
const FIG: readonly NamedProgramme[] = (
  [
    ["gaf", false, "Compiten en femenina, por clases de la FIG"],
    ["gam", false, "Compiten en masculina, por clases de la FIG"],
    ["gr", false, "Compiten en individual, por clases de la FIG"],
    ["gr", true, "Compiten en conjunto, por clases de la FIG"],
  ] as const
).map(([sport, five, title]) => ({
  sport,
  five,
  title,
  about: "Es el programa por edades de la Federación Internacional, gratis y para cualquier país. Las HP son de alto rendimiento.",
  source: { text: "Programa por edades de la FIG, en inglés", href: FIG_MANUAL[sport] },
  levels: figClasses(sport, five).map(({ id, stage, from: years }) => ({ name: `Clase ${id}`, stage, ages: from(years) })),
}));
export const COUNTRY_LEVELS: Readonly<Record<string, readonly NamedProgramme[]>> = { ES: [], US: USAG, MX: FMG };
export const programmesOf = (country: string | null, sports: readonly Sport[]): readonly NamedProgramme[] =>
  (COUNTRY_LEVELS[country?.toUpperCase() ?? "ES"] ?? FIG).filter(({ sport }) => sports.includes(sport));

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
