/**
 * What a competition between clubs adds to an event (ADR-0039): programme, order of passing and results. Pure, without database, and the
 * same rules for the screen, the paper and what each club reads.
 */

/** What is usually scored, to choose with one press. Whatever else is written by hand. */
export const PROGRAMMES: readonly { label: string; lines: readonly string[] }[] = [
  { label: "Artística femenina", lines: ["Salto", "Paralelas", "Barra", "Suelo"] },
  { label: "Artística masculina", lines: ["Suelo", "Arcos", "Anillas", "Salto", "Paralelas", "Barra fija"] },
  { label: "Rítmica, un ejercicio", lines: ["Ejercicio"] },
  { label: "Rítmica, dos ejercicios", lines: ["Primer ejercicio", "Segundo ejercicio"] },
];
export const PROGRAMME_MAX = 8;
/** In thousandths: 999,999. More than any code gives, and it catches a forgotten comma. */
export const SCORE_MAX = 999_999;

/** Headings that almost every call has, for whoever starts from nothing. */
export const CALL_HEADINGS = "Horario previsto:\nReglamento:\nPremios:\nMúsica (cómo y hasta cuándo):\nLicencia o seguro:\nEntrenadoras y acompañantes:\nFotos y vídeos:";

export interface Passing {
  id: string;
  categoryId: string;
  /** The club that brings it; only to tell two teams with the same name apart. */
  clubId: string;
  team: string | null;
  order: number | null;
}
/** Those of one club with the same team in a category are one: they pass and are scored together. */
export const unitOf = ({ id, categoryId, clubId, team }: Pick<Passing, "id" | "categoryId" | "clubId" | "team">) =>
  team ? `${categoryId} ${clubId} ${team.toLocaleLowerCase("es")}` : id;

/** A draw by chance, category by category. `pick(n)` gives a whole number from 0 to n-1. */
export function draw(entries: readonly Omit<Passing, "order">[], pick: (below: number) => number): Map<string, number> {
  const drawn = new Map<string, number>();
  for (const categoryId of new Set(entries.map((one) => one.categoryId))) {
    const inside = entries.filter((one) => one.categoryId === categoryId);
    const units = [...new Set(inside.map(unitOf))];
    for (let last = units.length - 1; last > 0; last -= 1) {
      const other = pick(last + 1);
      [units[last], units[other]] = [units[other]!, units[last]!];
    }
    for (const one of inside) drawn.set(one.id, units.indexOf(unitOf(one)) + 1);
  }
  return drawn;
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

export const RANKING_RULE = "Suma de las notas. Con la misma suma se comparte el puesto y el siguiente se salta. No es una clasificación oficial.";
