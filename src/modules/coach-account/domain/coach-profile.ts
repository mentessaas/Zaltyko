import { z } from "zod";

import { coachLine } from "@/modules/coach-account/domain/coach-account";

/**
 * What a coach tells about herself, and the jobs a club says yes to (ADR-0036,
 * slice B). Pure contract, no database. Only she sees it: nothing here is shared.
 */

export const ENTRY_KINDS = ["job", "qualification", "course", "event"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const ENTRY_TEXT_MAX = 120;
export const COACH_ENTRIES_MAX = 100;
/** The times she may ask the same club in thirty days, also if she deletes the question. */
export const CLUB_QUESTIONS_MAX = 3;

/** Only a club says that, and only by answering. */
const CLAIM = /confirmad[oa]s?\s+por/iu;
const hers = (empty: string) =>
  coachLine(ENTRY_TEXT_MAX, empty, `Hasta ${ENTRY_TEXT_MAX} letras`).refine(
    (value) => !CLAIM.test(value),
    "«Confirmado por» solo lo puede decir un club cuando se lo preguntas"
  );

/** `2019` or `2019-03`. */
const WHEN = /^(19[4-9]\d|20\d{2})(-(0[1-9]|1[0-2]))?$/;
const when = z.string().regex(WHEN, "Elige también el año").nullable().default(null);

/** Before or at the same time, as far as both of them say. */
export function isInOrder(from: string, to: string): boolean {
  const length = Math.min(from.length, to.length);
  return from.slice(0, length) <= to.slice(0, length);
}

export const saveCoachEntrySchema = z
  .object({
    clientRequestId: z.guid(),
    /** Null to write a new one; the revision she saw to change it. */
    expectedRevision: z.number().int().positive().nullable(),
    kind: z.enum(ENTRY_KINDS),
    title: hers("Escribe qué fue"),
    place: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? null : value),
      hers("Escribe dónde").nullable().default(null)
    ),
    startedOn: when,
    endedOn: when,
  })
  .strict()
  .superRefine(({ kind, startedOn, endedOn }, context) => {
    const refuse = (message: string) => context.addIssue({ code: "custom", path: ["endedOn"], message });
    if (!endedOn) return;
    if (kind !== "job") return refuse("Con una fecha basta");
    if (!startedOn) return refuse("Pon también cuándo empezaste");
    if (!isInOrder(startedOn, endedOn)) refuse("Terminaste antes de empezar: revisa las fechas");
  });
export type SaveCoachEntry = z.input<typeof saveCoachEntrySchema>;

export const askClubSchema = z.object({ clubId: z.guid() }).strict();

/** What who runs the club saw when answering: if it is no longer so, the answer is for something else. */
export const answerJobSchema = z
  .object({
    organizationId: z.guid(),
    answer: z.enum(["yes", "no"]),
    startedOn: z.string().regex(WHEN),
    endedOn: z.string().regex(WHEN).nullable(),
  })
  .strict();

export type ClubAnswer = "waiting" | "yes" | "no";

export type CoachEntry = {
  id: string;
  kind: EntryKind;
  title: string;
  place: string | null;
  startedOn: string | null;
  endedOn: string | null;
  /** Null in what she wrote. */
  club: {
    answer: ClubAnswer;
    answeredOn: string | null;
    /** The name the club had for her when it said yes. */
    confirmedName: string | null;
    here: boolean;
    /** The club, when it said no and may be asked again. */
    askAgain: string | null;
  } | null;
  revision: number;
};

/** What a club has not said yes to never leaves her profile. */
export const isOnPaper = ({ club }: CoachEntry): boolean => !club || club.answer === "yes";

/** A club of hers that has not been asked. */
export type AskableClub = { id: string; name: string; checked: boolean; startedOn: string; endedOn: string | null };

export type CoachProfile = { entries: CoachEntry[]; clubs: AskableClub[] };

/** For who runs the club. The name is the one of its own team, never the one she gives herself. */
export type JobQuestion = { id: string; name: string; startedOn: string; endedOn: string | null };

const month = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

/** "marzo de 2019", or "2019" when that is all there is. */
export const whenWord = (value: string): string =>
  value.length === 4 ? value : month.format(new Date(`${value}-01T00:00:00Z`));

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "De marzo de 2019 a 2023", "Desde marzo de 2019", "Junio de 2021". */
export function whenText({ kind, startedOn, endedOn }: Pick<CoachEntry, "kind" | "startedOn" | "endedOn">): string {
  if (!startedOn) return "";
  if (kind !== "job") return capital(whenWord(startedOn));
  if (!endedOn) return `Desde ${whenWord(startedOn)}`;
  return startedOn === endedOn ? capital(whenWord(startedOn)) : `De ${whenWord(startedOn)} a ${whenWord(endedOn)}`;
}

/**
 * What a club was asked. The dates are the ones of her place in its team, so it
 * says "en Zaltyko": she may have been there for years before.
 */
export function clubJobText({ startedOn, endedOn }: { startedOn: string; endedOn: string | null }): string {
  return endedOn
    ? startedOn === endedOn
      ? `en Zaltyko en ${whenWord(startedOn)}`
      : `en Zaltyko de ${whenWord(startedOn)} a ${whenWord(endedOn)}`
    : `en Zaltyko desde ${whenWord(startedOn)}`;
}

/** The last thing first; what has no date, at the end. */
export function byDate(a: CoachEntry, b: CoachEntry): number {
  const last = (entry: CoachEntry) =>
    entry.kind === "job" && entry.startedOn && !entry.endedOn ? "9999" : (entry.endedOn ?? entry.startedOn ?? "");
  return last(b).localeCompare(last(a)) || (b.startedOn ?? "").localeCompare(a.startedOn ?? "");
}
