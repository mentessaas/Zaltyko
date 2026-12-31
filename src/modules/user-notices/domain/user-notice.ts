import { z } from "zod";

import { formatSessionWhen } from "@/modules/family-access/domain/family-access-contract";

/**
 * The bell: what one account has to know. Pure contract, without database.
 *
 * No text names a gymnast or a family. A notice says what happened and leads to
 * the screen that checks who may see it, so a name never stays here after the
 * person lost access or the gymnast was erased.
 */

/** Exact flag, off by default. */
export const USER_NOTICES_FLAG = "ZALTYKO_USER_NOTICES_ENABLED";

export function isUserNoticesFlagOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[USER_NOTICES_FLAG] === "true";
}

/** How long a notice is kept and shown. */
export const USER_NOTICE_DAYS = 90;
export const USER_NOTICES_LIMIT = 30;
/** The people one event may reach: the staff of a club, never its families. */
export const USER_NOTICE_RECIPIENT_LIMIT = 200;

export type UserNoticeKind =
  | "session_cancelled"
  | "session_rescheduled"
  | "session_assigned"
  | "session_unassigned"
  | "absence_told"
  | "trial_requested"
  | "team_joined"
  | "job_asked"
  | "event_changed"
  | "event_cancelled";

export type UserNoticeText = { title: string; body: string };

export type UserNotice = {
  id: string;
  title: string;
  body: string;
  /** A path of this site. */
  href: string;
  createdAt: string;
  isNew: boolean;
};

export type UserNotices = { unread: number; notices: UserNotice[] };

/** Opening the bell reads everything up to the newest one shown, also what no longer fits in the list. */
export const markUserNoticesReadSchema = z.object({ upTo: z.guid() }).strict();

export type SessionFacts = {
  className: string;
  locationName: string;
  timeZone: string;
  startsAt: Date;
  endsAt: Date;
};

export function sessionAssignmentText(kind: "session_assigned" | "session_unassigned", session: SessionFacts): UserNoticeText {
  const when = formatSessionWhen(session.startsAt, session.endsAt, session.timeZone);
  return kind === "session_assigned"
    ? { title: `Te toca ${session.className}`.slice(0, 140), body: `${session.locationName}, ${when}.` }
    : {
        title: `Ya no te toca ${session.className}`.slice(0, 140),
        body: `${session.locationName}, ${when}. Ha cambiado quién da esta clase.`,
      };
}

/** Without names: the list has them, already marked. */
export function absenceToldText(count: number, session: SessionFacts): UserNoticeText {
  return {
    title: `${count === 1 ? "Una gimnasta no va" : `${count} gimnastas no van`} a ${session.className}`.slice(0, 140),
    body: `${session.locationName}, ${formatSessionWhen(session.startsAt, session.endsAt, session.timeZone)}. ${
      count === 1 ? "Su familia lo ha avisado y ya sale" : "Sus familias lo han avisado y ya salen"
    } como «Avisó» en la lista.`,
  };
}

export function trialRequestedText(locationName: string): UserNoticeText {
  return { title: "Nueva solicitud de prueba", body: `Ha llegado desde la página de ${locationName}. Cuanto antes contestes, mejor.`.slice(0, 2000) };
}

/** Null for what asks nothing of anybody and is seen in its list: who enters the line, or leaves. */
export function trialBookingText(state: string, locationName: string): UserNoticeText | null {
  const texts: Record<string, UserNoticeText> = {
    booked: { title: "Han reservado una clase de prueba", body: `En ${locationName}. La familia ya tiene su confirmación: no tienes que hacer nada.` },
    asked: { title: "Quieren probar una clase", body: `En ${locationName}. Di si puede venir ese día.` },
    accepted: { title: "Una familia quiere la plaza", body: `En ${locationName}. Crea su ficha y añádela al grupo.` },
    talk: trialRequestedText(locationName),
  };
  return Object.hasOwn(texts, state) ? texts[state]! : null;
}

export const TEAM_JOINED_TEXT: UserNoticeText = {
  title: "Han aceptado tu invitación",
  body: "Ya puede entrar en Zaltyko con su cuenta. En Equipo ves quién es y qué sedes tiene.",
};

/** Without her name: the page of the club says it, to who may answer. */
export const JOB_ASKED_TEXT: UserNoticeText = {
  title: "Te piden confirmar un trabajo",
  body: "Alguien de tu equipo quiere poner tu club en su currículum. Dile si es verdad en Club.",
};

/** A path with the club it is about. */
export function clubHref(path: "/owner/attendance" | "/owner/club" | "/owner/requests" | "/owner/staff", organizationId: string, locationId?: string): string {
  return `${path}?${new URLSearchParams({ organizationId, ...(locationId ? { locationId } : {}) })}`;
}
