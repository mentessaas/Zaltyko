/**
 * What a competition between clubs adds to an event (ADR-0039): programme, order of passing and results. Pure, without database, and the
 * same rules for the screen, the paper and what each club reads.
 */

export const DISCIPLINES = { gaf: "Artística femenina", gam: "Artística masculina", gr: "Rítmica" } as const;
export type EventDiscipline = keyof typeof DISCIPLINES;
export const isArtistic = (discipline: EventDiscipline | null) => discipline === "gaf" || discipline === "gam";

/** The apparatus as they are said in each country, in Olympic order. Another country reads the words of Spain. */
const APPARATUS: Record<EventDiscipline, Record<string, readonly string[]>> = {
  gaf: {
    ES: ["Salto", "Paralelas", "Barra", "Suelo"],
    MX: ["Salto", "Barras asimétricas", "Viga", "Piso"],
  },
  gam: {
    ES: ["Suelo", "Arcos", "Anillas", "Salto", "Paralelas", "Barra fija"],
    MX: ["Piso", "Caballo con arzones", "Anillos", "Salto", "Barras paralelas", "Barra fija"],
  },
  gr: {
    ES: ["Manos libres", "Cuerda", "Aro", "Pelota", "Mazas", "Cinta"],
    MX: ["Manos libres", "Cuerda", "Aro", "Pelota", "Clavas", "Listón"],
  },
};
export const apparatusOf = (discipline: EventDiscipline, country: string | null): readonly string[] =>
  APPARATUS[discipline][country ?? "ES"] ?? APPARATUS[discipline].ES!;

/** How a team is called: a team of artistic adds scores, a group of rhythmic is one routine. */
export const TEAM_WORDS = {
  adds: { name: "equipo", question: "Si van como equipo, su nombre", hint: "Compiten por separado y se suman las mejores notas. Déjalo vacío si no hacen equipo." },
  together: { name: "conjunto", question: "Si salen como conjunto, su nombre", hint: "Salen y puntúan como uno solo. Déjalo vacío si cada gimnasta sale por su cuenta." },
} as const;
export const teamWords = (discipline: EventDiscipline | null) => (isArtistic(discipline) ? TEAM_WORDS.adds : TEAM_WORDS.together);

export const PROGRAMME_MAX = 8;
/** In thousandths: 999,999. More than any code gives, and it catches a forgotten comma. */
export const SCORE_MAX = 999_999;

/** Headings that almost every call has, for whoever starts from nothing. */
export const CALL_HEADINGS = "Horario previsto:\nReglamento:\nPremios:\nMúsica (cómo y hasta cuándo):\nLicencia o seguro:\nEntrenadoras y acompañantes:\nFotos y vídeos:";

const HEADINGS = new Set(CALL_HEADINGS.split("\n"));
/** Those that she left without anything are not read by the clubs. */
export const withoutEmptyHeadings = (details: string): string => {
  const lines = details.split("\n");
  // Under a heading there may be more lines: it is empty when what follows is another heading, or nothing.
  return lines
    .filter((line, index) => {
      if (!HEADINGS.has(line.trim())) return true;
      const next = lines.slice(index + 1).find((other) => other.trim());
      return Boolean(next) && ![...HEADINGS].some((heading) => next!.trim().startsWith(heading));
    })
    .join("\n")
    .trim();
};

export interface Passing {
  id: string;
  categoryId: string;
  /** The club that brings it; only to tell two teams with the same name apart. */
  clubId: string;
  team: string | null;
  order: number | null;
}
/**
 * What passes and is scored with one number. In rhythmic, those of one club with the same group in a category are one. In artistic a team is only a
 * sum: each gymnast passes and is scored alone.
 */
export const unitOf = ({ id, categoryId, clubId, team }: Pick<Passing, "id" | "categoryId" | "clubId" | "team">, discipline: EventDiscipline | null) =>
  team && !isArtistic(discipline) ? teamKey({ categoryId, clubId, team }) : id;
export const teamKey = ({ categoryId, clubId, team }: { categoryId: string; clubId: string; team: string }) => `${categoryId} ${clubId} ${team.toLocaleLowerCase("es")}`;

/** A draw by chance, category by category. `pick(n)` gives a whole number from 0 to n-1. */
export function draw(entries: readonly Omit<Passing, "order">[], discipline: EventDiscipline | null, pick: (below: number) => number): Map<string, number> {
  const drawn = new Map<string, number>();
  const key = (one: Omit<Passing, "order">) => unitOf(one, discipline);
  for (const categoryId of new Set(entries.map((one) => one.categoryId))) {
    const inside = entries.filter((one) => one.categoryId === categoryId);
    const units = [...new Set(inside.map(key))];
    for (let last = units.length - 1; last > 0; last -= 1) {
      const other = pick(last + 1);
      [units[last], units[other]] = [units[other]!, units[last]!];
    }
    for (const one of inside) drawn.set(one.id, units.indexOf(key(one)) + 1);
  }
  return drawn;
}

/**
 * Artistic: they rotate in groups, as even as can be, and each one starts in another apparatus and goes on in Olympic order. From the number that
 * was drawn come her group, her place in it and where she starts. With one group everybody starts in the first apparatus.
 */
export function rotationOf(order: number, of: number, groups: number): { group: number; place: number } {
  const many = Math.max(1, Math.min(groups, of));
  const small = Math.floor(of / many);
  const large = of % many;
  const beforeSmall = large * (small + 1);
  return order <= beforeSmall
    ? { group: Math.ceil(order / (small + 1)), place: ((order - 1) % (small + 1)) + 1 }
    : { group: large + Math.ceil((order - beforeSmall) / small), place: ((order - beforeSmall - 1) % small) + 1 };
}

export interface Scored {
  /** What was given in each line of the programme, in thousandths; null, nothing yet. */
  scores: readonly (number | null)[];
}
export const totalOf = ({ scores }: Scored): number | null => {
  const given = scores.filter((one): one is number => one !== null);
  return given.length ? given.reduce((sum, one) => sum + one, 0) : null;
};
/** With something missing there is a total to look at, but no place yet. */
export const isWhole = ({ scores }: Scored): boolean => scores.length > 0 && scores.every((one) => one !== null);

/** Places by total. Equal totals share the place and the next one is skipped: 1, 1, 3. */
export function places<Unit extends Scored & { unit: string }>(units: readonly Unit[]): Map<string, number> {
  const totals = units.filter(isWhole).map((one) => ({ unit: one.unit, total: totalOf(one)! }));
  return new Map(totals.map(({ unit, total }) => [unit, 1 + totals.filter((other) => other.total > total).length]));
}

/** How many scores of a team count in each apparatus. */
export const TEAM_COUNTS = 3;
export interface TeamResult {
  key: string;
  team: string;
  clubId: string;
  total: number;
  place: number;
}
/** Artistic teams of one category: the best three scores of each apparatus, added. A team with fewer than three in one is not ranked. */
export function teamPlaces(entries: readonly (Omit<Passing, "order"> & Scored)[]): TeamResult[] {
  const teams = new Map<string, (Omit<Passing, "order"> & Scored)[]>();
  for (const one of entries) {
    if (!one.team) continue;
    const key = teamKey({ ...one, team: one.team });
    teams.set(key, [...(teams.get(key) ?? []), one]);
  }
  const totals = [...teams].flatMap(([key, members]) => {
    const lines = members[0]!.scores.map((_, line) => members.map(({ scores }) => scores[line]).filter((one): one is number => typeof one === "number").sort((a, b) => b - a));
    if (!lines.length || lines.some((given) => given.length < TEAM_COUNTS)) return [];
    return [{ key, team: members[0]!.team!, clubId: members[0]!.clubId, total: lines.reduce((sum, given) => sum + given.slice(0, TEAM_COUNTS).reduce((a, b) => a + b, 0), 0) }];
  });
  return totals.map((one) => ({ ...one, place: 1 + totals.filter(({ total }) => total > one.total).length })).sort((a, b) => a.place - b.place);
}

/** «12,350»: always three decimals, as the sheets of judges write it. */
export const scoreText = (thousandths: number) =>
  `${Math.floor(thousandths / 1000)},${String(thousandths % 1000).padStart(3, "0")}`;

/** What she types: «12,35», «12.350», «9». Null when it is empty, NaN when it is not a score. */
export function readScore(written: string): number | null {
  const plain = written.trim().replace(",", ".");
  if (!plain) return null;
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(plain)) return Number.NaN;
  const [whole, part = ""] = plain.split(".") as [string, string?];
  return Number(whole) * 1000 + Number(part.padEnd(3, "0"));
}

export const TEAM_RULE = `Equipos: las ${TEAM_COUNTS} mejores notas de cada aparato, sumadas.`;
export const RANKING_RULE = "Suma de las notas. Con la misma suma se comparte el puesto y el siguiente se salta. No es una clasificación oficial.";
