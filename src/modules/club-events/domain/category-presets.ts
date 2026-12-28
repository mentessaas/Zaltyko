import { DISCIPLINES as RFEG, SEASON, type DisciplineId } from "@/lib/rfeg/categories-2027";

import { apparatusOf, isArtistic, type EventDiscipline } from "./competition";

export interface CategoryPreset {
  name: string;
  bornFrom: number | null;
  bornTo: number | null;
  /** What is scored: apparatus in artistic, routines in rhythmic. */
  programme: string[];
}
export interface PresetList {
  label: string;
  /** Where it was read, for whoever wants to check it. */
  source: string;
  categories: CategoryPreset[];
}

const upper = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
/** «manos libres, pelota y mazas» are three routines; «3 aros y 2 cintas» is one, with both. */
const routines = (written: string): string[] =>
  /^\d+ \S+ y \d+ \S+$/.test(written) ? [upper(written)] : written.split(/, | y /).map(upper);

const OF: Record<EventDiscipline, DisciplineId> = { gaf: "gaf", gam: "gam", gr: "gr" };

/** The lists of the Spanish federation that are checked, with their years of birth and what each one does. */
function spain(discipline: EventDiscipline): PresetList[] {
  const { competitions, source } = RFEG.find(({ id }) => id === OF[discipline])!;
  const all = [...apparatusOf(discipline, "ES")];
  const lists = competitions.map((competition) => ({
    label: competition.name,
    source: `${source.title}, ${/ (y|a) /.test(competition.page) ? "páginas" : "página"} ${competition.page}`,
    categories: competition.categories.map(({ name, oldest, youngest, apparatus }) => ({
      name,
      bornFrom: oldest,
      bornTo: youngest,
      programme: apparatus ? routines(apparatus) : all,
    })),
  }));
  // The base levels of women have no years: whoever masters the level enters it.
  return discipline === "gaf"
    ? [
        ...lists,
        {
          label: "Niveles Base",
          source: `${source.title}, anexo 2`,
          categories: Array.from({ length: 10 }, (_, level) => ({ name: `Base ${level + 1}`, bornFrom: null, bornTo: null, programme: all })),
        },
      ]
    : lists;
}

/** Only what has been read in the rules of that country, for the season of the day of the event. Nothing, she writes hers. */
export function presetsFor(country: string | null, discipline: EventDiscipline | null, day: string): PresetList[] {
  if (!discipline || country !== "ES" || (day && !day.startsWith(String(SEASON)))) return [];
  return spain(discipline);
}

/** What to start with when there is no list: every apparatus in artistic; one routine in rhythmic. */
export const usualProgramme = (discipline: EventDiscipline | null, country: string | null): string[] =>
  discipline ? (isArtistic(discipline) ? [...apparatusOf(discipline, country)] : ["Ejercicio"]) : [];
