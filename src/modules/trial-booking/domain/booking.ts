import { z } from "zod";

import type { Leotard } from "@/lib/club-ui/design";
import { publicTrialRequestSchema } from "@/modules/admissions/domain/trial-request";
import { CLUB_SPORTS, type ClubSport } from "@/modules/club-rules/domain/rules";

/** sent: written, and it holds nothing until whoever has the mailbox presses that it is theirs. */
export type BookingState = "sent" | "talk" | "asked" | "booked" | "waiting" | "offered" | "accepted" | "passed" | "cancelled" | "dropped";
export type Experience = "none" | "some" | "competed";
export const EXPERIENCE_WORDS: Readonly<Record<Experience, string>> = {
  none: "No ha hecho gimnasia",
  some: "Ha hecho un poco de gimnasia",
  competed: "Ya ha competido",
};

/** One class that can be tried: when it is, as the server says it and in the clock of its site. */
export interface TrialDay {
  sessionId: string;
  /** «miércoles 13 de enero». */
  day: string;
  time: string;
  /** Days from today. */
  away: number;
}
export interface TrialOption {
  id: string;
  name: string;
  look: Leotard;
  sport: ClubSport;
  ages: [number, number];
  competes: boolean;
  /** The site, only when the club has several. */
  place: string | null;
  /** «martes y jueves a las 17:00». */
  hours: string;
  /** Empty when nothing can be booked. */
  days: TrialDay[];
  /** No place is left: there is the line. Without days and not full, its next classes already have who tries them. */
  full: boolean;
}
export interface TrialOffer {
  club: string;
  /** The year in the clock of the club. */
  year: number;
  /** «5 €», or null when it is free. */
  price: string | null;
  hold: number;
  auto: boolean;
  /** What each sport is called in the country of the club. */
  words: Readonly<Record<ClubSport, string>>;
  options: TrialOption[];
}

/**
 * What suits somebody. Whoever has competed goes only to a group that competes and that the club has opened; nobody else goes to one.
 * With no sport chosen, all of them by age: the one they turn this year.
 */
export function suits(
  options: readonly TrialOption[],
  { sport, born, experience, year }: { sport: ClubSport | null; born: number; experience: Experience; year: number }
): TrialOption[] {
  const age = year - born;
  return options.filter(
    (one) => (sport === null || one.sport === sport) && age >= one.ages[0] && age <= one.ages[1] && one.competes === (experience === "competed")
  );
}

/** A link in a name would go out in an email of the club: letters, spaces, hyphens and apostrophes, and nothing else. */
export const safeName = (name: string): string | null => (/^[\p{L}\p{M}][\p{L}\p{M}' ’-]{0,39}$/u.test(name) ? name : null);

export const createBookingSchema = publicTrialRequestSchema
  .omit({ locationId: true, message: true })
  .extend({
    athleteBirthYear: z.number().int().min(1940).max(2100),
    sport: z.enum(CLUB_SPORTS).nullable(),
    experience: z.enum(["none", "some", "competed"]),
    /** talk: there is no group for them. wait: it is full. */
    want: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("book"), groupId: z.guid(), sessionId: z.guid() }).strict(),
      z.object({ kind: z.literal("wait"), groupId: z.guid() }).strict(),
      z.object({ kind: z.literal("talk") }).strict(),
    ]),
  })
  .strict();
export type CreateBooking = z.output<typeof createBookingSchema>;

export const bookingKeySchema = z.string().trim().toLowerCase().regex(/^[0-9a-f]{32}$/u);
export const bookingActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), sessionId: z.guid() }).strict(),
  z.object({ action: z.enum(["cancel", "accept", "wait"]) }).strict(),
]);
export type BookingAction = z.output<typeof bookingActionSchema>;

/** From where each thing can be done by the family. */
const FROM: Readonly<Record<BookingAction["action"], readonly BookingState[]>> = {
  // From `sent` it is how the family says that the email is theirs: with the day it chose, with another one, or for the line.
  move: ["sent", "asked", "booked"],
  cancel: ["sent", "asked", "booked", "waiting", "offered", "accepted"],
  accept: ["offered"],
  wait: ["sent", "passed"],
};
export const canDo = (action: BookingAction["action"], state: BookingState): boolean => FROM[action].includes(state);

/** What the family sees of its booking: nothing of the club that is not already in the page where it booked. */
export interface BookingView {
  key: string;
  club: string;
  state: BookingState;
  /** The gymnast, as it was written. */
  name: string;
  group: { name: string; look: Leotard; hours: string; place: string | null } | null;
  day: TrialDay | null;
  /** The class has begun: there is nothing to change. */
  over: boolean;
  /** «viernes 15 de enero a las 18:00». */
  until: string | null;
  bring: string | null;
  price: string | null;
  hold: number;
  /** Its day still has a place. Only matters while nobody has confirmed. */
  open: boolean;
  /** Other days of the same group. */
  others: TrialDay[];
}

/** What each booking says on top. */
export function bookingTitle({ state, name, over, until }: BookingView): string {
  switch (state) {
    case "sent": return over ? "Esa clase ya ha pasado" : "Falta que confirmes";
    case "booked": return over ? "¿Qué tal la prueba?" : "¡Te esperamos!";
    case "asked": return over ? "Esa clase ya ha pasado" : "Petición enviada";
    case "talk": return "Gracias, te escribimos";
    case "waiting": return `${name} está en la lista`;
    case "offered": return until ? `Hay una plaza para ${name}` : "Hay una plaza";
    case "accepted": return `La plaza es de ${name}`;
    case "passed": return "La plaza ha pasado a otra familia";
    case "cancelled": return "Gracias por decirlo";
    case "dropped": return "No hay nada reservado";
  }
}

/** For who runs the club, next to who asked. */
export interface ClubBooking {
  state: BookingState;
  group: string | null;
  when: string | null;
  over: boolean;
  until: string | null;
  sport: ClubSport | null;
  experience: Experience;
  version: number;
}
/** In one line, and what she has to do if anything. The gender of nobody is known. */
export function clubLine(name: string, { state, group, when, over, until }: ClubBooking): { text: string; todo: string | null } {
  const at = group ? ` en ${group}` : "";
  switch (state) {
    case "sent":
      return { text: `La familia de ${name} no ha confirmado su correo todavía.`, todo: "Si pasa un día, escríbele: puede que lo haya puesto mal." };
    case "talk":
      return { text: `${name} no encaja con lo que se puede reservar.`, todo: "Escribe a la familia para quedar." };
    case "asked":
      return over
        ? { text: `${name} pidió probar${at} el ${when}, y nadie contestó.`, todo: "Escribe a la familia." }
        : { text: `${name} quiere probar${at} el ${when}.`, todo: "Di si puede venir ese día." };
    case "booked":
      return over
        ? { text: `${name} tenía su prueba${at} el ${when}.`, todo: "Pregunta qué tal. Si sigue, crea su ficha." }
        : { text: `${name} viene a probar${at} el ${when}.`, todo: null };
    case "waiting":
      return { text: `${name} espera plaza${at}.`, todo: null };
    case "offered":
      return { text: `Se ha ofrecido a ${name} una plaza${at}. Se guarda hasta el ${until}.`, todo: null };
    case "accepted":
      return { text: `${name} quiere la plaza${at}.`, todo: "Crea su ficha y añádela al grupo. La plaza se guarda 30 días." };
    case "passed":
      return { text: `La familia de ${name} no contestó a tiempo a la plaza${at}.`, todo: null };
    case "cancelled":
      return { text: `La familia de ${name} ha dicho que no viene.`, todo: "Puedes descartar la solicitud." };
    case "dropped":
      return { text: `${name} se ha quedado sin prueba${at}: la clase se canceló o la solicitud se descartó.`, todo: null };
  }
}
/** These go by themselves: nobody in the club has to answer them. */
export const BY_THEMSELVES: readonly BookingState[] = ["sent", "booked", "waiting", "offered", "passed", "cancelled", "dropped"];
