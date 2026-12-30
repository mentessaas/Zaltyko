import { z } from "zod";

import { HARD_MAX_CENTS } from "@/modules/organizations/domain/currencies";

import { DISCIPLINES, PROGRAMME_MAX, type EventDiscipline } from "./competition";

/**
 * Events between clubs (ADR-0038). Pure contract, without database.
 *
 * It is the only place where one club sees something of another, so each side has its own type: what the organiser
 * reads carries the club of each gymnast, and what a club that joined reads carries only its own.
 */

/** Exact flag, off by default. Its pages only exist in the redesign. */
export const CLUB_EVENTS_FLAG = "ZALTYKO_CLUB_EVENTS_ENABLED";

export function isClubEventsFlagOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[CLUB_EVENTS_FLAG] === "true" && env.ZALTYKO_NEW_UI_ENABLED === "true";
}

export { EVENT_LINK_PATH, SAVED_EVENTS_PATH } from "./club-event-link";

export const EVENT_KINDS = {
  friendly: "Amistoso",
  competition: "Competición",
  show: "Exhibición",
  camp: "Campus",
  course: "Curso",
} as const;
export type EventKind = keyof typeof EVENT_KINDS;

export type EventStatus = "open" | "closed" | "cancelled";
/** `sent` waits for the organiser. Withdrawn stays on the list, crossed out. */
export type EntryStatus = "sent" | "accepted" | "refused" | "withdrawn";
/** With access to every site: who opens, joins, sends, decides and downloads. A manager reads. */
export const EVENT_WRITERS: ReadonlySet<string> = new Set(["owner", "admin"]);

export const ENTRY_WORDS: Record<EntryStatus, string> = {
  sent: "Sin contestar",
  accepted: "Dentro",
  refused: "No entra",
  withdrawn: "Baja",
};

/** The names go away this many days after the last day of the event. */
export const NAMES_DAYS = 30;
/** Nobody organises further away than this. */
export const MONTHS_AHEAD = 18;
export const EVENTS_MAX = 60;
export const CATEGORIES_MAX = 30;
export const PLACES_MAX = 2000;
/** A camp in pesos goes well over what one costs in euros. */
export const PRICE_MAX_CENTS = 10_000_000;
export const CLUBS_MAX = 100;
/** How many entries are accepted or refused in one command. */
export const DECIDE_MAX = 500;
/** Of one club in one event. */
export const CLUB_ENTRIES_MAX = 200;
/** The text the direction of a club confirms before it sends names of minors. */
export const DATA_CONFIRM_VERSION = "2026-12-29";

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const day = (words: string) =>
  z.string().refine((value) => {
    if (!ISO_DAY.test(value)) return false;
    // The 31st of February would be read as the 3rd of March: only a day that comes back the same exists.
    const [year, month, date] = value.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(year, month - 1, date)).getUTCDate() === date;
  }, words);
const year = z.number().int().min(1930).max(2100);

/** One line, without double spaces nor what cannot be seen. */
export const line = (max: number, empty: string) =>
  z
    .string()
    .transform((value) => value.normalize("NFC").replace(/[\p{Cf}\p{Cc}]+/gu, " ").replace(/\s+/gu, " ").trim())
    .pipe(z.string().min(1, empty).max(max, `Como mucho ${max} letras.`));
const optionalLine = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => (value ?? "").normalize("NFC").replace(/[\p{Cf}\p{Cc}]+/gu, " ").replace(/\s+/gu, " ").trim() || null)
    .pipe(z.string().max(max, `Como mucho ${max} letras.`).nullable());

export const categorySchema = z
  .object({
    id: z.guid().optional(),
    name: line(80, "Ponle nombre a la categoría."),
    bornFrom: year.nullable(),
    bornTo: year.nullable(),
    places: z.number().int().min(1).max(PLACES_MAX).nullable(),
    programme: z.array(line(60, "Falta el nombre de un aparato.")).max(PROGRAMME_MAX, `Como mucho ${PROGRAMME_MAX} notas por gimnasta.`).default([]),
    ranked: z.boolean().default(true),
  })
  .strict()
  .refine(({ bornFrom, bornTo }) => !bornFrom || !bornTo || bornFrom <= bornTo, {
    message: "El primer año no puede ser posterior al último.",
    path: ["bornTo"],
  });

const poster = {
  kind: z.enum(Object.keys(EVENT_KINDS) as [EventKind, ...EventKind[]]),
  discipline: z.enum(Object.keys(DISCIPLINES) as [EventDiscipline, ...EventDiscipline[]]).nullable().default(null),
  title: line(120, "Ponle nombre al evento."),
  startsOn: day("Pon el día."),
  endsOn: day("Pon el último día."),
  startsAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pon la hora así: 09:30.")
    .nullable(),
  place: line(200, "Di dónde es."),
  closesOn: day("Pon hasta qué día se pueden apuntar."),
  priceCents: z.number().int().min(1).max(HARD_MAX_CENTS, "Ese precio es demasiado alto. Míralo.").nullable(),
  teamPriceCents: z.number().int().min(1).max(HARD_MAX_CENTS, "Ese precio es demasiado alto. Míralo.").nullable().default(null),
  places: z.number().int().min(1).max(PLACES_MAX).nullable(),
  clubPlaces: z.number().int().min(1).max(CLUB_ENTRIES_MAX).nullable().default(null),
  asksJudge: z.boolean().default(false),
  details: z
    .string()
    .nullish()
    .transform((value) => (value ?? "").normalize("NFC").replace(/[\p{Cf}]/gu, "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() || null)
    .pipe(z.string().max(1500, "Como mucho 1.500 letras.").nullable()),
  contact: optionalLine(120),
  categories: z.array(categorySchema).min(1, "Pon al menos una categoría.").max(CATEGORIES_MAX, `Como mucho ${CATEGORIES_MAX} categorías.`),
};
const orderOfDays = (event: { startsOn: string; endsOn: string; closesOn: string }, context: z.RefinementCtx) => {
  if (event.endsOn < event.startsOn) context.addIssue({ code: "custom", path: ["endsOn"], message: "No puede acabar antes de empezar." });
  if (event.closesOn > event.startsOn) context.addIssue({ code: "custom", path: ["closesOn"], message: "Tiene que ser antes del evento, o ese mismo día." });
};
const uniqueCategories = ({ categories }: { categories: { name: string }[] }, context: z.RefinementCtx) => {
  const seen = new Set<string>();
  categories.forEach(({ name }, index) => {
    const key = name.toLocaleLowerCase("es");
    if (seen.has(key)) context.addIssue({ code: "custom", path: ["categories", index, "name"], message: "Ya hay otra categoría que se llama así." });
    seen.add(key);
  });
};

export const createEventSchema = z
  .object({ organizationId: z.guid(), clientRequestId: z.guid(), ...poster })
  .strict()
  .superRefine(orderOfDays)
  .superRefine(uniqueCategories);
export const updateEventSchema = z
  .object({ organizationId: z.guid(), revision: z.number().int().positive(), ...poster })
  .strict()
  .superRefine(orderOfDays)
  .superRefine(uniqueCategories);
export type EventPosterInput = Omit<z.output<typeof createEventSchema>, "organizationId" | "clientRequestId">;

export interface EventCategory {
  id: string;
  name: string;
  bornFrom: number | null;
  bornTo: number | null;
  places: number | null;
  /** What is scored; nothing, there are no scores. */
  programme: string[];
  /** Places are given, not only scores. */
  ranked: boolean;
  /** Artistic: in how many groups they rotate. */
  groups: number;
  /** How many passed when the order was shown. */
  passOf: number | null;
  passesOn: string | null;
  passesAt: string | null;
}
/** What the link says to whoever has it: what a poster would. */
export interface EventPoster {
  kind: EventKind;
  discipline: EventDiscipline | null;
  title: string;
  organiser: string;
  /** Where that club is, in Spanish; null when it is not known. */
  organiserCountry: string | null;
  /** Its logo, by a link of minutes; null when it has none. */
  logoUrl: string | null;
  startsOn: string;
  endsOn: string;
  startsAt: string | null;
  place: string;
  closesOn: string;
  priceCents: number | null;
  teamPriceCents: number | null;
  currency: string;
  places: number | null;
  clubPlaces: number | null;
  asksJudge: boolean;
  details: string | null;
  contact: string | null;
  categories: EventCategory[];
}

/** «2015 a 2016», «2015 o antes», «cualquier año». */
export function bornText({ bornFrom, bornTo }: Pick<EventCategory, "bornFrom" | "bornTo">): string {
  if (bornFrom && bornTo) return bornFrom === bornTo ? `año ${bornFrom}` : `años ${bornFrom} a ${bornTo}`;
  if (bornFrom) return `año ${bornFrom} o después`;
  if (bornTo) return `año ${bornTo} o antes`;
  return "cualquier año";
}

export const fits = ({ bornFrom, bornTo }: Pick<EventCategory, "bornFrom" | "bornTo">, birthYear: number): boolean =>
  (!bornFrom || birthYear >= bornFrom) && (!bornTo || birthYear <= bornTo);

/** The only one that takes her year; with several, or none, the club chooses. */
export function categoryFor(categories: readonly EventCategory[], birthYear: number | null): string | null {
  if (!birthYear) return null;
  const good = categories.filter((category) => fits(category, birthYear));
  return good.length === 1 ? good[0].id : null;
}

/** What a club that joined has already read, in the words of the screen. */
export const CHANGE_WORDS = {
  title: "Nombre",
  startsOn: "Día",
  endsOn: "Último día",
  startsAt: "Hora",
  place: "Lugar",
  closesOn: "Hasta cuándo se apuntan",
  priceCents: "Precio",
  teamPriceCents: "Precio por conjunto",
} as const;
export type ChangedField = keyof typeof CHANGE_WORDS;

export function changesOf(before: Record<ChangedField, string | number | null>, after: Record<ChangedField, string | number | null>) {
  // Of one day before and of one day now, its day says it all.
  const oneDay = [before, after].every(({ startsOn, endsOn }) => startsOn === endsOn);
  return (Object.keys(CHANGE_WORDS) as ChangedField[])
    .filter((field) => before[field] !== after[field] && !(oneDay && field === "endsOn"))
    .map((field) => ({ field, before: before[field], after: after[field] }));
}
