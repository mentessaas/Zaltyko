import type {
  FamilyAthleteOverview,
  FamilyAttendanceEntry,
  FamilyFee,
  FamilyUpcomingSession,
} from "@/modules/family-portal/application/family-portal-reads";
import { localIsoDate } from "@/modules/family-portal/domain/local-date";
import type { FamilyDiscount } from "@/modules/sister-discount/application/family-sister-discount";

import { joinNames } from "../gymnasts/facts";

const DAY = 86_400_000;
const WEEKDAYS = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
const at = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`);
const write = (date: Date, options: Intl.DateTimeFormatOptions, timeZone = "UTC") =>
  new Intl.DateTimeFormat("es-ES", { ...options, timeZone }).format(date);

export const hourOf = (iso: string, timeZone: string) =>
  write(new Date(iso), { hour: "2-digit", minute: "2-digit" }, timeZone);
export const dayOf = (iso: string, timeZone: string) => localIsoDate(new Date(iso), timeZone);
/** "viernes 26 de diciembre", for a calendar day. */
export const dayName = (isoDate: string) =>
  write(at(isoDate), { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
/** "5 de diciembre", with its year only when it is another one. */
export const shortDay = (isoDate: string, now: Date) =>
  write(at(isoDate), {
    day: "numeric",
    month: "long",
    ...(isoDate.slice(0, 4) === String(now.getUTCFullYear()) ? {} : { year: "numeric" }),
  });
/** "Hoy", "Ayer" or "5 de diciembre", for something that was written then. */
export function agoName(iso: string, timeZone: string, now: Date): string {
  const day = dayOf(iso, timeZone);
  const away = daysFrom(localIsoDate(now, timeZone), day);
  return away === 0 ? "Hoy" : away === -1 ? "Ayer" : shortDay(day, now);
}

const daysFrom = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / DAY);

/** "María José" of "María José Gil": the portal gives the name she goes by and one surname. */
export const firstName = (displayName: string) => displayName.split(" ").slice(0, -1).join(" ") || displayName;

/** "mañana a las 17:00", "el viernes a las 17:00", "el viernes 9 de enero a las 17:00". */
function whenIs(session: FamilyUpcomingSession, now: Date): string {
  const day = dayOf(session.startsAt, session.timezone);
  const away = daysFrom(localIsoDate(now, session.timezone), day);
  const name =
    away === 0 ? "hoy" : away === 1 ? "mañana" : `el ${away < 7 ? write(at(day), { weekday: "long" }) : dayName(day)}`;
  return `${name} a las ${hourOf(session.startsAt, session.timezone)}`;
}

const came = (mark?: FamilyAttendanceEntry["status"]) => mark === "present" || mark === "late";

/**
 * What a family wants to know when it opens it: is she training, or when is the
 * next one. It only says what the club has written down: a class that has
 * started without a list says that, not that she is in it.
 */
export function headline(
  { athlete, classes, upcomingSessions, attendance }: FamilyAthleteOverview,
  groupName: string | null,
  now: Date
): { title: string; detail: string } {
  const name = firstName(athlete.displayName);
  const today = upcomingSessions.filter(
    ({ startsAt, timezone }) => dayOf(startsAt, timezone) === localIsoDate(now, timezone)
  );
  const markOf = ({ startsAt }: FamilyUpcomingSession) =>
    attendance.find(({ sessionStartsAt }) => sessionStartsAt === startsAt)?.status;
  const toldByFamily = ({ sessionId }: FamilyUpcomingSession) =>
    attendance.some((entry) => entry.sessionId === sessionId && entry.byFamily);
  const held = ({ status }: FamilyUpcomingSession) => status !== "cancelled";
  const starts = ({ startsAt }: FamilyUpcomingSession) => new Date(startsAt) > now;
  const after = (skip?: FamilyUpcomingSession) => {
    const next = upcomingSessions.find(
      (session) => held(session) && starts(session) && session !== skip && markOf(session) !== "excused"
    );
    return next ? `Vuelve ${whenIs(next, now)}.` : "No tiene clase en las próximas dos semanas.";
  };
  const place = (session: FamilyUpcomingSession) =>
    `${groupName ?? session.className}, en ${session.locationName}, hasta las ${hourOf(session.endsAt, session.timezone)}.`;

  const live = today.find((session) => held(session) && !starts(session) && new Date(session.endsAt) > now);
  const later = today.find((session) => held(session) && starts(session));
  const ended = today.filter((session) => held(session) && new Date(session.endsAt) <= now).at(-1);

  const session = live ?? later ?? ended;
  if (session) {
    const mark = markOf(session);
    if (mark === "excused") {
      return {
        title: session === later ? `Hoy ${name} no va a clase` : `Hoy ${name} no ha ido a clase`,
        detail: `${toldByFamily(session) ? "El club ya lo sabe." : "El club ya lo sabía."} ${after(session)}`,
      };
    }
    if (mark === "absent") {
      return { title: `Hoy ${name} no ha ido a clase`, detail: `El club le ha puesto falta. ${after(session)}` };
    }
    if (session === later) {
      return { title: `${name} entrena hoy a las ${hourOf(later.startsAt, later.timezone)}`, detail: place(later) };
    }
    if (session === live) {
      return { title: came(mark) ? `${name} está entrenando` : `Es la hora de clase de ${name}`, detail: place(live) };
    }
    return { title: came(mark) ? `${name} ya ha entrenado hoy` : `La clase de ${name} ha terminado`, detail: after() };
  }

  const off = today.find(({ status }) => status === "cancelled");
  if (off) {
    return {
      title: `Hoy ${name} no tiene clase`,
      detail: `Se ha cancelado la de las ${hourOf(off.startsAt, off.timezone)}. ${after()}`,
    };
  }
  if (!classes.length) return { title: name, detail: "Todavía no está en ninguna clase." };
  if (classes.every(({ status }) => status === "paused")) {
    return { title: `${name} está en pausa`, detail: "Ahora no tiene clases. Habla con el club cuando quiera volver." };
  }
  // One of her days, and the timetable has nothing: a holiday, or something the club has not put yet.
  const usual = classes.find(({ status, startsOn, timezone, weekdays }) => {
    const day = localIsoDate(now, timezone);
    const weekday = at(day).getUTCDay() || 7;
    return status !== "paused" && startsOn <= day && weekdays.some(({ isoWeekday }) => isoWeekday === weekday);
  });
  if (usual) {
    const weekday = WEEKDAYS[at(localIsoDate(now, usual.timezone)).getUTCDay()];
    return {
      title: `Hoy ${name} no tiene clase`,
      detail: `Suele entrenar los ${weekday}, pero hoy no hay ninguna en el horario. ${after()}`,
    };
  }
  return { title: `Hoy ${name} descansa`, detail: after() };
}

export interface AbsenceDay {
  sessionId: string;
  /** "hoy", "mañana", "el viernes"; with its hour when she has two classes that day. */
  day: string;
  /** "hoy a las 17:00". */
  when: string;
  told: boolean;
  /** The club wrote it down: the family cannot change it from here. */
  byClub: boolean;
}

/** The classes a family can still give notice of, the next one first. Once it starts, it is the coach's list. */
export function absenceDays({ upcomingSessions, attendance }: FamilyAthleteOverview, now: Date): AbsenceDay[] {
  const open = upcomingSessions.filter(({ status, startsAt }) => status !== "cancelled" && new Date(startsAt) > now);
  return open.flatMap((session) => {
    const mark = attendance.find(({ sessionId }) => sessionId === session.sessionId);
    // She is on the list as here or as missing: there is nothing to give notice of.
    if (mark && mark.status !== "excused") return [];
    const when = whenIs(session, now);
    const day = when.replace(/ a las .*$/, "");
    const twice = open.some((other) => other !== session && whenIs(other, now).startsWith(`${day} a las `));
    return { sessionId: session.sessionId, day: twice ? when : day, when, told: Boolean(mark), byClub: Boolean(mark && !mark.byFamily) };
  });
}

export interface WeekDay {
  day: string;
  name: string;
  number: string;
  today: boolean;
  sessions: Array<{ id: string; hour: string; cancelled: boolean }>;
}

/** The next seven days with the real classes, so one that moved or was cancelled is seen. */
export function nextDays(sessions: FamilyUpcomingSession[], timeZone: string, now: Date): WeekDay[] {
  const today = at(localIsoDate(now, timeZone)).getTime();
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today + index * DAY);
    const day = date.toISOString().slice(0, 10);
    return {
      day,
      name: index === 0 ? "Hoy" : write(date, { weekday: "short" }).replace(".", ""),
      number: write(date, { day: "numeric" }),
      today: index === 0,
      sessions: sessions
        .filter((session) => dayOf(session.startsAt, session.timezone) === day)
        .map((session) => ({
          id: session.sessionId,
          hour: hourOf(session.startsAt, session.timezone),
          cancelled: session.status === "cancelled",
        })),
    };
  });
}

/** "Cuota de diciembre", or its reference when it has no month of its own. */
export function feeName({ label, periodStart, periodEnd, reference }: FamilyFee, now: Date): string {
  if (label) return label;
  if (!periodStart || !periodEnd || periodStart.slice(0, 7) !== periodEnd.slice(0, 7)) return `Cuota ${reference}`;
  const date = at(periodStart);
  const month = write(date, { month: "long" });
  return `Cuota de ${month}${date.getUTCFullYear() === now.getUTCFullYear() ? "" : ` de ${date.getUTCFullYear()}`}`;
}

export const isLate = ({ dueAt, pendingCents }: FamilyFee, timeZone: string, now: Date) =>
  pendingCents > 0 && dayOf(dueAt, timeZone) < localIsoDate(now, timeZone);

/** What is still to pay, one amount for each currency. */
export function totals(fees: FamilyFee[]): Array<{ currency: string; cents: number }> {
  const sums = new Map<string, number>();
  for (const { currency, pendingCents } of fees) {
    if (pendingCents > 0) sums.set(currency, (sums.get(currency) ?? 0) + pendingCents);
  }
  return [...sums].map(([currency, cents]) => ({ currency, cents }));
}

/** "Alma y Vera, nivel superado: Base 3": a notice about somebody starts with her name. */
export function noticeTitle({ kind, title, names = [] }: { kind: string; title: string; names?: string[] }): string {
  if (kind !== "level_passed" || !names.length) return title;
  const who = new Intl.ListFormat("es", { type: "conjunction" }).format(names);
  return `${who}, ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
}

/** A question with its last day in words. */
export const asked = <Q extends { closesAt: string; timezone: string }>(question: Q | null | undefined) =>
  question ? { ...question, until: dayName(dayOf(question.closesAt, question.timezone)) } : null;

/** "Alma, sí. Noa, sin contestar." */
export const saidBy = (kids: Array<{ name: string; answer: "yes" | "no" | null }>) =>
  kids.map(({ name, answer }) => `${name}, ${answer === "yes" ? "sí" : answer === "no" ? "no" : "sin contestar"}.`).join(" ");

/** «Martina paga un 10 % menos y Lola paga un 20 % menos. Ya está quitado de su cuota.» */
export function discountSaid(discounts: readonly FamilyDiscount[]): string {
  const each = discounts.map(({ name, percentOff }) => `${firstName(name)} paga un ${String(percentOff).replace(".", ",")}\u00a0% menos`);
  const from = discounts[0]?.from;
  return `${joinNames(each)}${from ? ` desde ${write(at(`${from}-01`), { month: "long" })}.` : ". Ya está quitado de su cuota."}`;
}
