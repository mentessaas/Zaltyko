import { z } from "zod";

/**
 * Families answer. A notice may ask one thing, and each gymnast has one answer:
 * yes or no. Pure contract, without database (docs/producto/avisos-con-respuesta.md).
 */

/** Exact flag, off by default. It also needs ZALTYKO_FAMILY_ACCESS_ENABLED. */
export const FAMILY_ANSWERS_FLAG = "ZALTYKO_FAMILY_ANSWERS_ENABLED";

export function isFamilyAnswersFlagOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[FAMILY_ANSWERS_FLAG] === "true";
}

/** A question stays open for this long at most. */
export const QUESTION_MAX_DAYS = 60;
/** Between two reminders, and between the notice and the first one. */
export const REMIND_AFTER_HOURS = 20;
/** Nobody gets the e-mail of a notice that can wait outside these hours of the club. */
export const QUIET_HOURS = { from: 22, to: 8 } as const;

export type FamilyAnswer = "yes" | "no";

/** The last day it can be answered, in the calendar of the site. */
export const questionSchema = z.object({ lastDay: z.iso.date() }).strict();

export const answerSchema = z.object({ noticeId: z.guid(), athleteId: z.guid(), answer: z.enum(["yes", "no"]) }).strict();

export const remindSchema = z.object({ organizationId: z.guid(), locationId: z.guid(), noticeId: z.guid() }).strict();

/** What a family sees of a question. */
export type FamilyQuestion = {
  closesAt: string;
  open: boolean;
  kids: Array<{ athleteId: string; name: string; answer: FamilyAnswer | null }>;
};

/** What the club sees of it. */
export type ClubQuestion = {
  closesAt: string;
  open: boolean;
  remindedAt: string | null;
  canRemind: boolean;
  gymnasts: Array<{
    athleteId: string;
    name: string;
    answer: FamilyAnswer | null;
    /** Somebody of her family has an account and may see her: she can be asked from here. */
    reachable: boolean;
  }>;
};

export function levelPassedText(levelName: string): { title: string; body: string } {
  return { title: `Nivel superado: ${levelName}`.slice(0, 140), body: "Ya puedes ver su diploma, guardarlo o imprimirlo." };
}

export function canRemind(input: { closesAt: Date; remindedAt: Date | null; createdAt: Date; now: Date }): boolean {
  const last = input.remindedAt ?? input.createdAt;
  return input.closesAt > input.now && input.now.getTime() - last.getTime() >= REMIND_AFTER_HOURS * 3_600_000;
}
