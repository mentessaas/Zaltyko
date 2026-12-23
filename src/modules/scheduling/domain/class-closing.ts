import { z } from "zod";

/** Query of `GET` and body of `POST /classes/{classTemplateId}/close`. */
export const classClosingSchema = z.object({ organizationId: z.guid(), lastDay: z.string().date() }).strict();
export type ClassClosingRequest = z.infer<typeof classClosingSchema>;

export type ClassClosingGymnast = {
  athleteId: string;
  athleteName: string;
  /** This was her only class at this site: she is in none here from then on. */
  leftWithoutClass: boolean;
  /**
   * Her family's invoice of the month of `lastDay`, at this site.
   * - `issued`: already out, nothing changes.
   * - `drops_out`: not out yet, and closing takes her off it unless she joins
   *   another class.
   * - `waits`: not out yet. She is in other classes that her fee does not
   *   include, so it stops until she has another fee.
   * - `unaffected`: not out yet, and she stays on it or was not paying here.
   */
  invoice: "issued" | "drops_out" | "waits" | "unaffected";
};

export type ClassClosingPreview = {
  classTemplateId: string;
  className: string;
  lastDay: string;
  /** Month of `lastDay` (YYYY-MM), the one `invoice` is about. */
  month: string;
  gymnasts: ClassClosingGymnast[];
  /** Sessions after `lastDay` that disappear from the timetable. */
  sessionsRemoved: number;
  /** Start of the sessions of the last week of the class with no attendance yet: once closed, their list cannot be taken. */
  listsNotTaken: string[];
};

export type ClassClosingResult = ClassClosingPreview & { replayed: boolean };

/**
 * `details.reason` of a refusal (409 unless said):
 * - `last_day_in_future` (422): a class can only be closed today or on a past day.
 * - `last_day_before_start` (422): before the class started.
 * - `already_closed`: it already ended.
 * - `lists_taken_after`: attendance was taken after `lastDay`. `details.lastTakenOn` says which day.
 */
export type ClassClosingRefusal = "last_day_in_future" | "last_day_before_start" | "already_closed" | "lists_taken_after";
