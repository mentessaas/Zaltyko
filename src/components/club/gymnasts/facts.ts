import { localeOf } from "@/modules/organizations/domain/currencies";
import type { JoinFee } from "@/modules/groups/domain/join-fee";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { FamilyPendingFees, PendingCharge } from "@/modules/owner-directory/application/pending-fees";
import type { AthleteListItem } from "@/modules/owner-directory/application/list-athletes";

/** Read by the page and by the browser: it cannot live in a "use client" file. */
export const GYMNASTS_PAGE = 100;

/** Whole amounts without cents, as each country writes them: "376 €", "$1,250", "$ 150.000". */
export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat(localeOf(currency), {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);

const monthOnly = new Intl.DateTimeFormat("es-ES", { month: "long", timeZone: "UTC" });

/**
 * The fee she has after joining a group, or what is left to do about it. `from`
 * is the first month (YYYY-MM) and `now` what she pays today, when it is known.
 */
export function feeText(fee: JoinFee, group: string, from?: string | null, now?: number | null): string {
  if (fee.source) {
    const amount = `${money(fee.amountCents, fee.currency)} al mes`;
    const since = from ? ` desde ${monthOnly.format(new Date(`${from}-01T00:00:00Z`))}` : "";
    const paid =
      fee.source === "hers" || now === fee.amountCents
        ? `Sigue pagando lo suyo, ${amount}.`
        : now
          ? `Pasa de ${money(now, fee.currency)} a ${amount}${since}.`
          : `Pagará ${amount}${since}.`;
    // Another class of hers without one holds back the invoice of the whole family.
    const others = fee.classesWithoutFee;
    if (!others) return paid;
    return `${paid} Pero tiene ${others === 1 ? "otra clase" : `otras ${others} clases`} sin cuota: hasta ponérsela, no saldrá la de su familia.`;
  }
  switch (fee.reason) {
    case "group_without_fee":
      return `${group} no tiene cuota puesta: falta ponerle la suya.`;
    case "group_fee_unavailable":
    case "group_fee_incomplete":
      return `La cuota de ${group} hay que volver a guardarla: falta ponerle la suya.`;
    default:
      return "Su cuota no está clara: falta revisarla.";
  }
}

/** "Alma Vidal y Noa Campos". */
export const joinNames = (names: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(names);

/** What is past its date or, when nothing is, what is still to come. */
function owed(charges: PendingCharge[], currency: string) {
  if (!charges.length) return null;
  const late = charges.filter(({ overdue }) => overdue);
  const open = late.length ? late : charges;
  return {
    overdue: late.length > 0,
    amount: money(
      open.reduce((sum, { outstandingCents }) => sum + Number(outstandingCents), 0),
      currency
    ),
    since: open.map(({ dueAt }) => dueAt).sort()[0]!,
    names: [...new Set(open.flatMap(({ athleteName }) => athleteName ?? []))],
  };
}

/** Hers and, apart, the rest of the family's: the fee of her sister charged here would be charged twice. */
export const owedBy = ({ charges, currency }: FamilyPendingFees, athleteId: string) => ({
  hers: owed(
    charges.filter((charge) => charge.athleteId === athleteId),
    currency
  ),
  family: owed(
    charges.filter((charge) => charge.athleteId !== athleteId),
    currency
  ),
});

export function ageOf(dateOfBirth: string | null | undefined, now = new Date()): string | null {
  if (!dateOfBirth) return null;
  const [year, month, day] = dateOfBirth.split("-").map(Number) as [number, number, number];
  const before = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day);
  const age = now.getFullYear() - year - (before ? 1 : 0);
  return age < 0 ? null : `${age} ${age === 1 ? "año" : "años"}`;
}

/** Her last marks, oldest first, as the dots are read. */
export const lastMarks = (marks: AthleteListItem["recentAttendance"]) =>
  marks
    .slice(0, 8)
    .map(({ status }) => status)
    .reverse();

const DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];

/** "Lunes y miércoles a las 17:00": days with the same hour together. */
export function scheduleText(schedule: AthleteRecord["classes"][number]["schedule"]): string | null {
  const byHour = new Map<string, string[]>();
  for (const { weekday, startsAt } of schedule) {
    byHour.set(startsAt, [...(byHour.get(startsAt) ?? []), DAYS[weekday - 1] ?? ""]);
  }
  if (!byHour.size) return null;
  const list = new Intl.ListFormat("es", { type: "conjunction" });
  const text = [...byHour].map(([hour, days]) => `${list.format(days)} a las ${hour}`).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * "5 de enero". A day alone («2027-01-05») is that day everywhere. A moment needs the clock of the club: what is due at
 * the end of the 5th in Bogotá is already the 6th in Madrid.
 */
export const longDay = (iso: string, timeZone = "Europe/Madrid") =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: iso.length === 10 ? "UTC" : timeZone }).format(new Date(iso));

/** Only with its country prefix: guessing one could write to a stranger. */
/** With `text`, the message is already written and she only has to send it. */
export function whatsappHref(phone: string, text?: string): string | null {
  const plain = phone.replace(/[^\d+]/g, "").replace(/^00/, "+");
  return /^\+\d{8,15}$/.test(plain) ? `https://wa.me/${plain.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ""}` : null;
}
