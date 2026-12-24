/**
 * Who can compete where in the 2027 season, by year of birth. Facts read in
 * the official RFEG technical regulations, one page number per table; no text
 * is copied. Zaltyko is not affiliated with the RFEG.
 *
 * When the RFEG publishes a new version, read its tables again, change the
 * data and CHECKED_ON together, and update tests/rfeg/categories-2027.test.ts,
 * which holds a second transcription of the same tables.
 */
export const SEASON = 2027;
export const CHECKED_ON = "2026-12-24";

export interface AgeCategory {
  name: string;
  /** Oldest year of birth allowed; null where the table says «y anteriores». */
  oldest: number | null;
  /** Youngest year of birth allowed. */
  youngest: number;
  /** Rhythmic: what she competes with this season. */
  apparatus?: string;
  /** Entry also depends on a list of the RFEG, not only on the year. */
  byList?: boolean;
  note?: string;
}

export interface Competition {
  name: string;
  /** Page of the regulations where the table is. */
  page: string;
  categories: readonly AgeCategory[];
}

export type DisciplineId = "gaf" | "gam" | "gr" | "gr-masculina";

export interface Discipline {
  id: DisciplineId;
  label: string;
  source: { title: string; url: string; fileDate: string };
  /** Nobody born after this year can enter any table below. */
  youngestAllowed: number;
  competitions: readonly Competition[];
}

const FILES = "https://rfegimnasia.es/wp-content/uploads/2026/11";
const BY_LIST = { byList: true } as const;

const GAF_SOURCE = {
  title: "Normativa técnica GAF 2027 (RFEG)",
  url: `${FILES}/GAF_NORMATIVA-TECNICA_2027-14oct.pdf`,
  fileDate: "2026-11-04",
};
const GAM_SOURCE = {
  title: "Normativa técnica general GAM 2027 (RFEG)",
  url: `${FILES}/GAM_NORMATIVA-TECNICA-GENERAL_2027.pdf`,
  fileDate: "2026-10-27",
};
const GR_SOURCE = {
  title: "Normativa técnica GR 2027 (RFEG)",
  url: `${FILES}/Normativa-tecnica-GR-_-2027.pdf`,
  fileDate: "2026-10-28",
};

/** Same ages and apparatus in the Nacional Base and in the Copa Base of groups. */
const BASE_GROUPS: readonly AgeCategory[] = [
  { name: "Prebenjamín", oldest: 2019, youngest: 2020, apparatus: "manos libres" },
  { name: "Benjamín", oldest: 2018, youngest: 2019, apparatus: "manos libres" },
  { name: "Alevín", oldest: 2016, youngest: 2018, apparatus: "5 pelotas" },
  { name: "Infantil", oldest: 2014, youngest: 2016, apparatus: "5 cuerdas" },
  { name: "Cadete", oldest: 2012, youngest: 2014, apparatus: "5 aros" },
  { name: "Juvenil", oldest: null, youngest: 2012, apparatus: "5 aros" },
];

const BASE_CUP: readonly AgeCategory[] = [
  { name: "Prebenjamín", oldest: 2019, youngest: 2019, apparatus: "cuerda" },
  { name: "Benjamín", oldest: 2018, youngest: 2018, apparatus: "pelota" },
  { name: "Alevín", oldest: 2016, youngest: 2017, apparatus: "mazas" },
  { name: "Infantil", oldest: 2014, youngest: 2015, apparatus: "cuerda" },
  { name: "Cadete", oldest: 2012, youngest: 2013, apparatus: "aro" },
  { name: "Juvenil", oldest: null, youngest: 2011, apparatus: "cinta" },
];

/** The rows of the Campeonato de España that girls and boys share. */
const NATIONAL_INDIVIDUAL: readonly AgeCategory[] = [
  { name: "Benjamín", oldest: 2018, youngest: 2019, apparatus: "manos libres y cuerda" },
  { name: "Alevín", oldest: 2016, youngest: 2017, apparatus: "manos libres, pelota y mazas" },
  { name: "Infantil", oldest: 2014, youngest: 2015, apparatus: "cuerda, aro y pelota" },
  { name: "Júnior", oldest: 2012, youngest: 2013, apparatus: "pelota, mazas y cinta" },
  { name: "Sénior", oldest: null, youngest: 2011, apparatus: "aro, mazas y cinta" },
];

/** Unified up to Infantil; from Júnior on there is a female and a mixed one with the same ages. */
const NATIONAL_GROUPS: readonly AgeCategory[] = [
  { name: "Benjamín", oldest: 2018, youngest: 2019, apparatus: "manos libres" },
  { name: "Alevín", oldest: 2016, youngest: 2018, apparatus: "manos libres y 5 pelotas" },
  { name: "Infantil", oldest: 2014, youngest: 2016, apparatus: "5 cuerdas" },
  { name: "Júnior", oldest: 2012, youngest: 2014, apparatus: "5 aros" },
  { name: "Sénior", oldest: null, youngest: 2012, apparatus: "3 aros y 2 cintas" },
  { name: "1ª Categoría", oldest: null, youngest: 2013, apparatus: "5 pelotas", ...BY_LIST },
];

export const DISCIPLINES: readonly Discipline[] = [
  {
    id: "gaf",
    label: "Artística femenina",
    source: GAF_SOURCE,
    youngestAllowed: 2021,
    competitions: [
      {
        name: "Campeonato de España (Vía Olímpica)",
        page: "5",
        categories: [
          { name: "Pre-Benjamín VO1", oldest: 2019, youngest: 2021 },
          { name: "Benjamín VO2", oldest: 2018, youngest: 2021 },
          { name: "Pre-Alevín VO3", oldest: 2017, youngest: 2021 },
          { name: "Alevín VO4", oldest: 2016, youngest: 2021 },
          { name: "Infantil VO5", oldest: 2015, youngest: 2021 },
          { name: "Pre-Juvenil VO6", oldest: 2014, youngest: 2021 },
          { name: "Juvenil VO7", oldest: 2013, youngest: 2014 },
          { name: "Sénior VO8", oldest: null, youngest: 2012 },
          { name: "Júnior VO9", oldest: 2012, youngest: 2013 },
          { name: "Sénior Élite VO10", oldest: null, youngest: 2011 },
        ],
      },
    ],
  },
  {
    id: "gam",
    label: "Artística masculina",
    source: GAM_SOURCE,
    youngestAllowed: 2020,
    competitions: [
      {
        name: "Campeonato de España",
        page: "6",
        categories: [
          { name: "Benjamín", oldest: 2018, youngest: 2020 },
          { name: "Alevín", oldest: 2016, youngest: 2020 },
          { name: "Infantil", oldest: 2014, youngest: 2020 },
          { name: "Cadete", oldest: 2012, youngest: 2020 },
          { name: "Juvenil", oldest: 2010, youngest: 2020 },
          { name: "Sénior", oldest: null, youngest: 2011 },
          {
            name: "Júnior",
            oldest: 2009,
            youngest: 2012,
            note: "Con 18 años, quien compita en Júnior no puede competir ese mismo año en Sénior Élite.",
          },
          { name: "Sénior Élite", oldest: null, youngest: 2009 },
        ],
      },
      {
        name: "Campeonato Nacional Base",
        page: "9",
        categories: [
          { name: "Base 1", oldest: 2018, youngest: 2020 },
          { name: "Base 2", oldest: 2016, youngest: 2020 },
          { name: "Base 3", oldest: 2014, youngest: 2020 },
          { name: "Base 4", oldest: 2011, youngest: 2020 },
          { name: "Base 5", oldest: 2008, youngest: 2020 },
        ],
      },
    ],
  },
  {
    id: "gr",
    label: "Rítmica femenina",
    source: GR_SOURCE,
    youngestAllowed: 2020,
    competitions: [
      {
        name: "Campeonato Nacional Base Individual",
        page: "26 y 27",
        categories: [
          { name: "Prebenjamín", oldest: 2019, youngest: 2019, apparatus: "manos libres" },
          { name: "Benjamín", oldest: 2018, youngest: 2018, apparatus: "manos libres" },
          { name: "Alevín 2017", oldest: 2017, youngest: 2017, apparatus: "aro" },
          { name: "Alevín 2016", oldest: 2016, youngest: 2016, apparatus: "aro" },
          { name: "Infantil 2015", oldest: 2015, youngest: 2015, apparatus: "pelota" },
          { name: "Infantil 2014", oldest: 2014, youngest: 2014, apparatus: "pelota" },
          { name: "Cadete 2013", oldest: 2013, youngest: 2013, apparatus: "mazas" },
          { name: "Cadete 2012", oldest: 2012, youngest: 2012, apparatus: "mazas" },
          { name: "Juvenil 2011-2010", oldest: 2010, youngest: 2011, apparatus: "aro" },
          { name: "Juvenil 2009-2008", oldest: 2008, youngest: 2009, apparatus: "aro" },
          { name: "Juvenil 2007 y anteriores", oldest: null, youngest: 2007, apparatus: "aro" },
        ],
      },
      { name: "Copa Base Individual", page: "35 y 36", categories: BASE_CUP },
      { name: "Conjuntos de base (Campeonato Nacional y Copa)", page: "29, 30, 32 y 33", categories: BASE_GROUPS },
      {
        name: "Campeonato de España Individual",
        page: "7 y 8",
        categories: [
          ...NATIONAL_INDIVIDUAL,
          { name: "1ª Categoría", oldest: null, youngest: 2012, apparatus: "aro, pelota, mazas y cinta", ...BY_LIST },
          { name: "Júnior Honor", oldest: 2012, youngest: 2013, apparatus: "aro, pelota, mazas y cinta", ...BY_LIST },
          { name: "Honor", oldest: null, youngest: 2011, apparatus: "aro, pelota, mazas y cinta", ...BY_LIST },
          { name: "Máster", oldest: null, youngest: 2003, apparatus: "aro y cinta" },
        ],
      },
      {
        name: "Campeonato de España de Equipos",
        page: "15 y 16",
        categories: [
          { name: "Benjamín", oldest: 2018, youngest: 2019, apparatus: "manos libres y cuerda" },
          { name: "Alevín", oldest: 2016, youngest: 2018, apparatus: "manos libres, pelota y mazas" },
          { name: "Infantil", oldest: 2014, youngest: 2016, apparatus: "cuerda, aro y pelota" },
          { name: "Júnior", oldest: 2012, youngest: 2014, apparatus: "pelota, mazas y cinta" },
          { name: "Sénior", oldest: null, youngest: 2012, apparatus: "aro, mazas y cinta" },
          { name: "1ª Categoría", oldest: null, youngest: 2013, apparatus: "aro, pelota, mazas y cinta", ...BY_LIST },
        ],
      },
      { name: "Campeonato de España de Conjuntos", page: "18 a 20", categories: NATIONAL_GROUPS },
    ],
  },
  {
    id: "gr-masculina",
    label: "Rítmica masculina",
    source: GR_SOURCE,
    youngestAllowed: 2020,
    competitions: [
      {
        name: "Campeonato Nacional Base Individual Masculino",
        page: "40 y 41",
        categories: [
          { name: "Prebenjamín", oldest: 2019, youngest: 2019, apparatus: "manos libres" },
          { name: "Benjamín", oldest: 2018, youngest: 2018, apparatus: "manos libres" },
          { name: "Alevín", oldest: 2016, youngest: 2017, apparatus: "aro" },
          { name: "Infantil", oldest: 2014, youngest: 2015, apparatus: "pelota" },
          { name: "Cadete", oldest: 2012, youngest: 2013, apparatus: "mazas" },
          { name: "Juvenil", oldest: null, youngest: 2011, apparatus: "aro" },
        ],
      },
      { name: "Copa Base Individual Masculina", page: "42 y 43", categories: BASE_CUP },
      { name: "Conjuntos de base (Campeonato Nacional y Copa)", page: "29, 30, 32 y 33", categories: BASE_GROUPS },
      {
        name: "Campeonato de España Individual Masculino",
        page: "44 y 45",
        categories: [
          ...NATIONAL_INDIVIDUAL,
          { name: "1ª Categoría", oldest: null, youngest: 2012, apparatus: "aro, pelota, mazas y cinta", ...BY_LIST },
          { name: "Máster", oldest: null, youngest: 2003, apparatus: "aro y mazas" },
        ],
      },
      { name: "Campeonato de España de Conjuntos", page: "18 a 20", categories: NATIONAL_GROUPS },
    ],
  },
];

export const getDiscipline = (id: DisciplineId): Discipline => DISCIPLINES.find((discipline) => discipline.id === id)!;

/** What counts is the year, not the day: the age she turns during the season. */
export const ageInSeason = (birthYear: number): number => SEASON - birthYear;

export const admits = ({ oldest, youngest }: AgeCategory, birthYear: number): boolean =>
  birthYear <= youngest && (oldest === null || birthYear >= oldest);

export interface CompetitionMatch {
  competition: Competition;
  categories: readonly AgeCategory[];
}

/** Every competition of the discipline, with the categories open to that year (perhaps none). */
export function categoriesFor(id: DisciplineId, birthYear: number): CompetitionMatch[] {
  return getDiscipline(id).competitions.map((competition) => ({
    competition,
    categories: competition.categories.filter((category) => admits(category, birthYear)),
  }));
}

/**
 * Women's base levels have no age table: anybody from 6 years enters the level
 * she masters. The regulations only recommend one (annex 2, page 12), and from
 * 13 years on the recommendation overlaps.
 */
export function recommendedWomenBaseLevels(birthYear: number): number[] {
  const age = ageInSeason(birthYear);
  if (age < 6) return [];
  if (age < 13) return [age - 5];
  return [8, 9, 10].filter((level) => age >= level + 5);
}

/** «2018 a 2020», «2019», «2011 y anteriores». */
export function yearsLabel({ oldest, youngest }: AgeCategory): string {
  if (oldest === null) return `${youngest} y anteriores`;
  return oldest === youngest ? `${youngest}` : `${oldest} a ${youngest}`;
}
