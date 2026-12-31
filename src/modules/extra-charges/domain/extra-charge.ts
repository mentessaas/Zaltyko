import { less } from "@/modules/sister-discount/domain/sister-discount";
import { seasonOf, SPANISH_COURSE, type Course } from "@/modules/club-rules/domain/course";

/**
 * What a club charges besides the month. Pure: the same rules on the screen, before anything is prepared, and in the server.
 * No price is ever ours: every club has its own and every federation too.
 */
export const EXTRA_KINDS = ["enrolment", "licence", "competition", "kit", "other"] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];

export const EXTRA_LINE_TYPE = "extra_charge";
export const NAME_MAX = 80;
/** So many gymnasts in one request; the screen sends the rest in the next one. */
export const AT_ONCE = 60;
/** Nobody asks a family for more than this in one go: a price with a figure too many is caught. */
export const MAX_CENTS = 500_000;

export interface KindWords {
  label: string;
  hint: string;
  /** «Preparar 34 matrículas». */
  one: string;
  many: string;
  done: string;
  doneMany: string;
  /** What is asked when there is no name to propose. */
  ask?: string;
  example?: string;
  /** «Todas la tienen ya este curso.» */
  already: string;
}

export const KINDS: Readonly<Record<ExtraKind, KindWords>> = {
  enrolment: { label: "Matrícula", hint: "Una vez al curso", one: "matrícula", many: "matrículas", done: "preparada", doneMany: "preparadas", already: "la tienen ya" },
  licence: { label: "Licencia de la federación", hint: "La que tramita el club", one: "licencia", many: "licencias", done: "preparada", doneMany: "preparadas", already: "la tienen ya" },
  competition: { label: "Una competición", hint: "Solo a quien va", one: "inscripción", many: "inscripciones", done: "preparada", doneMany: "preparadas", ask: "¿Qué competición?", example: "Trofeo de Reyes", already: "la tienen ya" },
  kit: { label: "Maillot o equipación", hint: "Un pedido, una vez", one: "maillot", many: "maillots", done: "preparado", doneMany: "preparados", already: "lo tienen ya" },
  other: { label: "Otra cosa", hint: "Le pones tú el nombre", one: "cobro", many: "cobros", done: "preparado", doneMany: "preparados", ask: "¿Qué es?", example: "Campus de Semana Santa", already: "lo tienen ya" },
};

/** A name to begin with, which she can change. A licence ends with the year: in December the one that is asked for is the next. */
export function proposedName(kind: ExtraKind, today: string, course: Course = SPANISH_COURSE): string {
  if (kind === "enrolment") return `Matrícula ${seasonOf(today, course).name}`;
  if (kind === "licence") return `Licencia ${Number(today.slice(0, 4)) + (today.slice(5, 7) === "12" ? 1 : 0)}`;
  return kind === "kit" ? "Maillot de competición" : "";
}

/** One space between words and none around: two spellings of the same thing are the same thing. */
export const cleanName = (written: string): string => written.replace(/\s+/gu, " ").trim();
export const sameThing = (one: string, other: string): boolean => cleanName(one).toLocaleLowerCase("es") === cleanName(other).toLocaleLowerCase("es");

/** Whoever was in the club before this season began. */
export const wasHere = (since: string | null, today: string, course: Course = SPANISH_COURSE): boolean => since !== null && since < seasonOf(today, course).from;

/** So many days to pay, unless the club says another. */
export const DAYS_TO_PAY = 15;
export const later = (today: string, days: number): string => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** What is asked when a girl joins a club that charges an enrolment. */
export interface JoinQuestion {
  /** The one of this season, as the club calls it. */
  name: string;
  /** What it was the last time for whoever was new. */
  cents: number;
  /** Taken off already for being a sister. */
  percentOff?: number;
  currency: string;
  today: string;
  /** Who pays for her already. */
  payer: string | null;
  /** The adults of her family when nobody is written down as who pays: it is said here. */
  adults: Array<{ guardianId: string; name: string }>;
  /** Whoever pays for girls with her same two surnames: offered, never chosen. */
  families: Array<{ familyId: string; payer: string; gymnasts: string[] }>;
}

/** Somebody who came in after the enrolment of this season was charged, and does not have it. */
export interface JoinedWithout {
  athleteId: string;
  name: string;
  givenName: string;
  groupIds: string[];
}

export interface JoinCharged {
  chargeId: string;
  cents: number;
  currency: string;
  payer: string;
  /** Somebody of that family already comes into Zaltyko: they see it. */
  sees: boolean;
}

export interface ExtraGymnast {
  athleteId: string;
  name: string;
  groupIds: string[];
  locationId: string;
  familyId: string | null;
  /** Who pays in her family; without anybody it cannot be prepared. */
  payerName: string | null;
  familyPayerId: string | null;
  /** In two homes at once: nobody is chosen for them. */
  twoFamilies: boolean;
  /** The first day she is in a group or a class of the club. */
  since: string | null;
  /** Less in the enrolment for being a sister, where the club gives it. */
  percentOff?: number;
}

export interface ExtraDraft {
  kind: ExtraKind;
  name: string;
  cents: number;
  /** For whoever was already here last season; null when everybody pays the same. */
  returningCents: number | null;
}

export interface ExtraLine {
  athleteId: string;
  cents: number;
}

/** What each one pays. The server works it out again and refuses a total that is not the one she saw. */
export const linesOf = (gymnasts: readonly Pick<ExtraGymnast, "athleteId" | "since" | "percentOff">[], draft: Pick<ExtraDraft, "cents" | "returningCents"> & Partial<Pick<ExtraDraft, "kind">>, today: string, course: Course = SPANISH_COURSE): ExtraLine[] =>
  gymnasts.map(({ athleteId, since, percentOff }) => ({ athleteId, cents: less(draft.returningCents !== null && wasHere(since, today, course) ? draft.returningCents : draft.cents, draft.kind === "enrolment" ? percentOff : undefined) }));

/** Slices for one request each: a family is never split, and its sisters go in the same invoice. */
export function slices<T extends { familyId: string | null }>(gymnasts: readonly T[], size = AT_ONCE): T[][] {
  const families = new Map<string, T[]>();
  for (const one of gymnasts) families.set(one.familyId ?? "", [...(families.get(one.familyId ?? "") ?? []), one]);
  const all: T[][] = [];
  for (const family of families.values()) {
    const last = all.at(-1);
    if (last && last.length + family.length <= size) last.push(...family);
    else all.push([...family]);
  }
  return all;
}
