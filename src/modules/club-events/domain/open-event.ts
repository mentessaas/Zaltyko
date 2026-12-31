import { z } from "zod";

import { createEventSchema, isClubEventsFlagOn, line, type EventKind } from "./club-event";

/** Open events (ADR-0042). Pure contract, without database. */

/** Exact flag, off by default, on top of the one of the events. */
export const OPEN_EVENTS_FLAG = "ZALTYKO_OPEN_EVENTS_ENABLED";
export const isOpenEventsFlagOn = (env: NodeJS.ProcessEnv = process.env): boolean => env[OPEN_EVENTS_FLAG] === "true" && isClubEventsFlagOn(env);

/** Where an event is read by whoever may, without its secret link. */
export const OPEN_EVENT_PATH = "/evento/ver";

export const SEEN_BY = {
  link: ["Solo con el enlace", "Se lo pasas a quien quieras. No sale en ninguna lista."],
  inside: ["Clubes y entrenadoras de Zaltyko", "Lo encuentran dentro, en Eventos."],
  everybody: ["Todo el mundo", "Tiene su página, y la abre cualquiera."],
} as const satisfies Record<string, readonly [string, string]>;
export type SeenBy = keyof typeof SEEN_BY;

/** Without a club there are no gymnasts: a coach by herself opens these. */
export const COACH_KINDS = ["course", "show"] as const satisfies readonly EventKind[];

/** Alive at once, for a coach and for a club that Zaltyko has not checked. */
export const UNCHECKED_EVENTS_MAX = 5;
export const PEOPLE_MAX = 500;
/** The poster and its documents, after the last day. */
export const ARCHIVE_MONTHS = 12;
export const FILES_MAX = 8;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = { "application/pdf": "pdf", "audio/mpeg": "mp3" } as const;
export type FileType = keyof typeof FILE_TYPES;

const seenBy = z.enum(Object.keys(SEEN_BY) as [SeenBy, ...SeenBy[]]);
const somebody = ({ forClubs, forPeople }: { forClubs: boolean; forPeople: boolean }) => forClubs || forPeople;
const NOBODY = { message: "Elige quién puede ir.", path: ["forClubs"] };

export const opennessSchema = z.object({ seenBy, forClubs: z.boolean(), forPeople: z.boolean() }).strict().refine(somebody, NOBODY);
export type Openness = z.output<typeof opennessSchema>;
/** An event as it was until now. */
export const CLOSED: Openness = { seenBy: "link", forClubs: true, forPeople: false };

/** The one of a club, and who sees it. Without it, only with the link. */
export const createOpenableEventSchema = createEventSchema.safeExtend({ openness: opennessSchema.optional() });

const poster = createEventSchema.shape;
/** What a coach writes: a poster without categories, judges nor anything of gymnasts. */
const coachPoster = {
  kind: z.enum(COACH_KINDS),
  title: poster.title,
  startsOn: poster.startsOn,
  endsOn: poster.endsOn,
  startsAt: poster.startsAt,
  place: poster.place,
  priceCents: poster.priceCents,
  places: poster.places,
  details: poster.details,
  contact: poster.contact,
  seenBy,
};
const inOrder = (event: { startsOn: string; endsOn: string }, context: z.RefinementCtx) => {
  if (event.endsOn < event.startsOn) context.addIssue({ code: "custom", path: ["endsOn"], message: "No puede acabar antes de empezar." });
};
export const createCoachEventSchema = z.object({ clientRequestId: z.guid(), ...coachPoster }).strict().superRefine(inOrder);
export const updateCoachEventSchema = z.object({ revision: z.number().int().positive(), ...coachPoster }).strict().superRefine(inOrder);
export type CoachEventInput = Omit<z.output<typeof createCoachEventSchema>, "clientRequestId">;

export const goSchema = z
  .object({
    name: line(120, "Escribe tu nombre."),
    /** Her word: a gymnast goes with her club. */
    adult: z.literal(true, { error: "Solo pueden apuntarse por su cuenta personas mayores de edad." }),
    token: z.string().max(100).optional(),
  })
  .strict();

export interface EventFile {
  id: string;
  name: string;
  type: FileType;
  bytes: number;
  onlyGoing: boolean;
}

/** «Bases», from «Bases_2027 (1).pdf»: what the file is called, for whoever reads it. */
export const fileName = (raw: string): string =>
  raw
    .normalize("NFC")
    .replace(/\.[A-Za-z0-9]{1,5}$/, "")
    .replace(/[\p{Cf}\p{Cc}/\\]+/gu, " ")
    .replace(/_+/g, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 80)
    .trim() || "Documento";

/** The first bytes say what it is, never its name. An MP3 begins with its card, or with a frame. */
export function fileTypeOf(bytes: Uint8Array): FileType | null {
  const starts = (...signature: number[]) => signature.every((value, at) => bytes[at] === value);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (starts(0x49, 0x44, 0x33)) return "audio/mpeg";
  return bytes[0] === 0xff && [0xfa, 0xfb, 0xf2, 0xf3].includes(bytes[1] ?? 0) ? "audio/mpeg" : null;
}
