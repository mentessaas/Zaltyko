import { z } from "zod";

import { CLUB_SPORTS, type ClubSport } from "@/modules/club-rules/domain/rules";
import { daysBetween, isDay } from "@/modules/group-season/domain/dates";
import { publicTrialRequestSchema } from "@/modules/admissions/domain/trial-request";

import { breaksEven, decideFor, type CampProposal, type DayLine } from "./proposal";

/** Thirty days after it ends, or after it is called off, the names go away. */
export const CAMP_NAMES_DAYS = 30;
/** Before that: whoever never confirmed is taken away, and whoever is out and is owed nothing is forgotten. */
export const UNCONFIRMED_DAYS = 3;
export const OUT_DAYS = 7;
/** The names last as long as the camp is ahead: it cannot be ahead for ever. */
export const CAMP_AHEAD_DAYS = 550;
export const CAMP_CONSENT_VERSION = "2026-12-31";

const line = (min: number, max: number) => z.string().trim().min(min).max(max).refine((text) => !/[\p{Cc}\p{Cf}]/u.test(text), "No se entiende");
const date = z.string().refine(isDay, "No es un día");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u);

/** What the club decides of its camp. `cost` is only for itself. */
export const campInputSchema = z
  .object({
    sport: z.enum(CLUB_SPORTS),
    // It goes in emails to addresses that anybody can type: no links in it.
    name: line(3, 60).refine((text) => !/[/:@<>]|[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(text), "Sin enlaces"),
    place: line(1, 120).nullable(),
    startsOn: date,
    endsOn: date,
    opensAt: time,
    closesAt: time,
    decideOn: date,
    priceCents: z.number().int().min(0).max(100_000_000),
    costCents: z.number().int().min(0).max(1_000_000_000).nullable(),
    places: z.number().int().min(1).max(200),
    minimum: z.number().int().min(1).max(200),
    ageFrom: z.number().int().min(2).max(99),
    ageTo: z.number().int().min(2).max(99),
    bring: line(1, 400).nullable(),
    outsiders: z.boolean(),
    showsPlan: z.boolean(),
    day: z.array(z.object({ at: time, what: line(1, 120) }).strict()).max(20),
    week: z.array(z.string().trim().max(160)).max(14),
  })
  .strict()
  .superRefine((camp, context) => {
    const wrong = (path: keyof typeof camp, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (camp.endsOn < camp.startsOn) wrong("endsOn", "Acaba antes de empezar.");
    else if (daysBetween(camp.startsOn, camp.endsOn) > 13) wrong("endsOn", "Un campus dura dos semanas como mucho. Haz otro para el resto.");
    if (camp.closesAt <= camp.opensAt) wrong("closesAt", "Acaba antes de empezar el día.");
    if (camp.decideOn > camp.startsOn) wrong("decideOn", "Decide antes de que empiece.");
    if (camp.minimum > camp.places) wrong("minimum", "El mínimo no puede pasar de las plazas.");
    if (camp.ageTo < camp.ageFrom) wrong("ageTo", "Revisa las edades.");
  });
export type CampInput = z.output<typeof campInputSchema>;

/** The proposal as it is, ready to publish. Null when there is something of it that only the club knows. */
export function readyCamp(sport: ClubSport, { why: _why, ages: [ageFrom, ageTo], startsOn, endsOn, priceCents, ...camp }: CampProposal, today: string): CampInput | null {
  if (startsOn === null || endsOn === null || priceCents === null) return null;
  return { ...camp, sport, place: null, startsOn, endsOn, decideOn: decideFor(startsOn, today), priceCents, costCents: null, ageFrom, ageTo, outsiders: true, showsPlan: true };
}

export const createCampSchema = z.object({ organizationId: z.guid(), clientRequestId: z.guid(), camp: campInputSchema }).strict();
const seen = { organizationId: z.guid(), version: z.number().int().positive() };
export const campCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("change"), ...seen, camp: campInputSchema }).strict(),
  z.object({ action: z.enum(["go", "cancel"]), ...seen }).strict(),
]);
export type CampCommand = z.output<typeof campCommandSchema>;
export const signupCommandSchema = z.object({ organizationId: z.guid(), action: z.enum(["paid", "unpaid", "remove", "erase"]) }).strict();
export type SignupCommand = z.output<typeof signupCommandSchema>["action"];

export type CampStatus = "open" | "going" | "cancelled";
export type SignupState = "sent" | "in" | "waiting" | "out";

export interface Camp extends CampInput {
  id: string;
  currency: string;
  status: CampStatus;
  token: string;
  version: number;
}
export interface ClubSignup {
  id: string;
  state: SignupState;
  /** Null once erased. */
  name: string | null;
  birthYear: number | null;
  contact: string | null;
  email: string | null;
  phone: string | null;
  ours: boolean;
  paidOn: string | null;
}

/** How the camp is, in the numbers that decide. */
export function campCount(camp: Pick<Camp, "places" | "minimum" | "priceCents" | "costCents">, signups: ReadonlyArray<Pick<ClubSignup, "state" | "paidOn">>) {
  const inside = signups.filter(({ state }) => state === "in");
  const income = inside.length * camp.priceCents;
  return {
    in: inside.length,
    waiting: signups.filter(({ state }) => state === "waiting").length,
    unconfirmed: signups.filter(({ state }) => state === "sent").length,
    missing: Math.max(0, camp.minimum - inside.length),
    left: Math.max(0, camp.places - inside.length),
    income,
    /** What stays, or what is missing when it is below zero. Null when the club has not said what it costs. */
    result: camp.costCents === null ? null : income - camp.costCents,
    paid: inside.filter(({ paidOn }) => paidOn).length,
    /** Paid and not coming any more: it has to be given back. */
    owed: signups.filter(({ state, paidOn }) => state === "out" && paidOn).length,
    even: breaksEven(camp.costCents, camp.priceCents),
  };
}

export const signupKeySchema = z.string().trim().toLowerCase().regex(/^[0-9a-f]{32}$/u);
/** The same as whoever asks for a trial, of one camp. */
export const createSignupSchema = publicTrialRequestSchema
  .omit({ locationId: true, message: true, linkToken: true })
  .extend({ campToken: signupKeySchema, athleteBirthYear: z.number().int().min(1900).max(2100), ours: z.boolean() })
  .strict();
export type CreateSignup = z.output<typeof createSignupSchema>;
export const signupActionSchema = z.object({ action: z.enum(["confirm", "leave"]) }).strict();
export type SignupAction = z.output<typeof signupActionSchema>["action"];

/** What anybody with the link sees: nothing of what it costs the club nor of who goes. */
export interface PublicCamp {
  token: string;
  club: string;
  sport: ClubSport;
  /** «artística femenil» in Mexico. */
  sportName: string;
  name: string;
  /** «Del 22 al 26 de marzo». */
  when: string;
  hours: string;
  place: string | null;
  /** «80 €», or null when it is free. */
  price: string | null;
  ages: [number, number];
  /** The year it starts: from it come the years of birth. */
  year: number;
  bring: string | null;
  outsiders: boolean;
  day: DayLine[];
  /** «lunes 22» and what there is. Empty when the club does not show it. */
  week: Array<{ day: string; what: string }>;
  minimum: number;
  /** «viernes 12 de marzo». */
  decide: string;
  status: CampStatus;
  full: boolean;
  /** It has begun, or it is called off: nobody signs up. */
  closed: boolean;
}
export interface PlaceView {
  key: string;
  name: string;
  state: SignupState;
  camp: PublicCamp;
  paid: boolean;
}

/** What the page of a place says on top. */
export function placeTitle({ name, state, camp }: PlaceView): string {
  if (camp.status === "cancelled") return `No se hace: ${camp.name}`;
  switch (state) {
    case "sent": return camp.closed ? "Ya no se puede apuntar" : "Falta que confirmes";
    case "in": return camp.status === "going" ? "¡Se hace! Os esperamos" : `${name} tiene su plaza`;
    case "waiting": return `${name} está en la lista`;
    case "out": return `${name} ya no tiene plaza`;
  }
}
