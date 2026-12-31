import type { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";

import { joinNames } from "../gymnasts/facts";
import { monthName } from "./amounts";

/** What the server says of a month at one site: every family, its lines and what holds it back. */
export type MonthQuote = Awaited<ReturnType<typeof getMonthlyInvoiceOptions>>;
type QuotedFamily = MonthQuote["families"][number];

export interface ReadyFamily {
  familyId: string;
  payerId: string;
  payerName: string;
  girls: Array<{ athleteId: string; name: string; cents: number }>;
  /** What the whole family stops paying for being sisters. */
  lessCents?: number;
  cents: number;
  currency: string;
  hash: string;
  /** What the director has to know before: a class that does not count yet, a change of class. */
  notes: string[];
}

export interface HeldFamily {
  key: string;
  who: string;
  what: string;
  /**
   * Where it is put right: the fee of her group, or the previous screen, which
   * starts what is missing on day 1 of the month. Her record starts it today,
   * and the month would still be waiting.
   */
  where: "fee" | "detail";
  /** Only who pays is missing: it is said on this same screen. */
  payer?: true;
  /** To open the record of one of them. */
  athleteId?: string;
}

export interface Month {
  ready: ReadyFamily[];
  held: HeldFamily[];
  /** Already prepared. */
  done: string[];
  /** They pay for the first time next month. */
  later: string[];
}

const NO_NAME = "Gimnasta sin nombre";
const nameOf = (name: string | null) => name?.trim() || NO_NAME;
const unique = (names: string[]) => [...new Set(names)];

function notesOf(family: QuotedFamily): string[] {
  return [
    ...(family.changedClass ?? []).map(
      ({ athleteName, leftClasses }) =>
        `${nameOf(athleteName)} ha cambiado de clase: este mes paga lo de ${joinNames(leftClasses.map(({ className }) => className))}.`
    ),
    ...(family.countingFromNextMonth ?? []).map(
      ({ athleteName, className, countsFrom }) =>
        `${nameOf(athleteName)} empieza a pagar ${className} en ${monthName(countsFrom)}.`
    ),
  ];
}

type Hold = Pick<HeldFamily, "what" | "where" | "payer"> & { of?: Enrollment[] };
type Enrollment = QuotedFamily["enrollments"][number];

/** Why a family has to wait, in the order it is worth putting right. */
function holdOf(family: QuotedFamily): Hold | null {
  const has = (...codes: string[]) => codes.some((code) => family.blockingReasons.includes(code));
  const of = (test: (code: string) => boolean) => family.enrollments.filter((item) => item.blockingReasons.some(test));
  const changed = of((code) => code.startsWith("CLASS_CHANGE_"));
  if (has("INVOICE_VOIDED", "PERIOD_INVOICED_WITHOUT_SITE_VOIDED"))
    return { what: "Su cuota de este mes está anulada", where: "detail" };
  if (changed.length)
    return {
      what: family.existingInvoiceId
        ? "Su cuota ya salió, y no cuenta su clase nueva"
        : "Ha cambiado de clase: hay que ver qué le toca",
      where: "detail",
      of: changed,
    };
  if (family.existingInvoiceId) return null;
  if (has("PRICE_ASSIGNMENT_REQUIRED")) {
    const without = of((code) => code === "PRICE_ASSIGNMENT_REQUIRED");
    const alone = new Set(without.map(({ athleteId }) => athleteId)).size === new Set(family.athleteNames).size;
    return {
      what: alone ? "Falta su cuota" : "Falta su cuota, y hasta ponérsela no sale la de su familia",
      where: "fee",
      of: without,
    };
  }
  if (has("ATHLETE_TARIFF_CONFLICT", "PRICE_ASSIGNMENT_AMBIGUOUS"))
    return { what: "Tiene dos cuotas distintas", where: "detail" };
  if (has("TARIFF_COVERAGE_INCOMPLETE")) return { what: "Su cuota no incluye todas sus clases", where: "detail" };
  if (has("FAMILY_PAYER_REQUIRED")) return { what: "Falta decir quién paga", where: "detail", payer: true };
  if (has("PERIOD_INVOICED_WITHOUT_SITE")) return { what: "Ya tiene una cuota de este mes, sin sede", where: "detail" };
  // Several adults and none is the one who pays: it is not for us to choose.
  if (family.canIssue && !payerOf(family)) return { what: "Hay que elegir quién paga", where: "detail" };
  return { what: "Hay algo que revisar", where: "detail" };
}

const payerOf = ({ payers }: QuotedFamily) =>
  payers.length === 1 ? payers[0] : payers.find(({ isPrimary }) => isPrimary);

/** Every family in its place: to prepare, waiting for something, prepared, or not until next month. */
export function sortMonth(quote: MonthQuote): Month {
  const month: Month = { ready: [], held: [], done: [], later: [] };
  for (const family of quote.families) {
    const who = joinNames(unique(family.athleteNames.map(nameOf)));
    const payer = payerOf(family);
    if (
      family.canIssue &&
      payer &&
      family.quoteHash &&
      family.currency &&
      family.totalAmountCents !== null &&
      !family.conflicts.length
    ) {
      month.ready.push({
        familyId: family.familyId,
        payerId: payer.familyPayerId,
        payerName: payer.displayName?.trim() || "Sin nombre",
        girls: family.lines.map(({ athleteId, athleteName, amountCents }) => ({
          athleteId,
          name: nameOf(athleteName),
          cents: amountCents,
        })),
        cents: family.totalAmountCents,
        ...(family.lines.some(({ sister }) => sister) ? { lessCents: family.lines.reduce((sum, { sister, amountCents }) => sum + (sister ? sister.wholeCents - amountCents : 0), 0) } : {}),
        currency: family.currency,
        hash: family.quoteHash,
        notes: notesOf(family),
      });
      continue;
    }
    if (family.existingInvoiceId && !family.existingInvoiceVoided) month.done.push(who);
    const counted = family.enrollments.filter(({ status, leftOn }) => status === "active" || leftOn !== undefined);
    if (!family.existingInvoiceId && family.blockingReasons.includes("COUNTING_FROM_NEXT_MONTH")) {
      month.later.push(...unique((family.countingFromNextMonth ?? []).map(({ athleteName }) => nameOf(athleteName))));
      continue;
    }
    // Nobody in a class: there is nothing to pay.
    if (!family.existingInvoiceId && !counted.length) continue;
    const hold = holdOf(family);
    if (hold) {
      const { of = [], what, where, payer: noPayer } = hold;
      month.held.push({
        key: family.familyId,
        who: of.length ? joinNames(unique(of.map(({ athleteName }) => nameOf(athleteName)))) : who,
        what,
        where,
        ...(noPayer ? { payer: noPayer, athleteId: family.enrollments[0]?.athleteId } : {}),
      });
    }
  }
  const alone = new Map(quote.unassignedEnrollments.map((item) => [item.athleteId, nameOf(item.athleteName)]));
  for (const [athleteId, who] of alone)
    month.held.push({ key: athleteId, who, what: "Falta su familia", where: "detail" });
  month.ready.sort((one, other) => (one.girls[0]?.name ?? "").localeCompare(other.girls[0]?.name ?? "", "es"));
  return month;
}

/** "2026-12" and how many months away. */
export function monthAway(period: string, months: number): string {
  const [year, month] = period.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
}

/** The 5th of the month or, when it has gone by, a week from today. */
export function usualDueDate(period: string, today: string): string {
  const fifth = `${period}-05`;
  if (fifth >= today) return fifth;
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 7)).toISOString().slice(0, 10);
}

/** The last day that can be chosen: two months after the later of that month and this one. A typed year is caught. */
export const lastDueDate = (period: string, today: string) =>
  `${monthAway(period > today.slice(0, 7) ? period : today.slice(0, 7), 2)}-28`;

/** The same family, month, amount and date are always the same request: repeating it never makes two. */
export const monthKey = (period: string, { familyId, payerId, hash }: ReadyFamily, dueDate: string) =>
  `club-month:${period}:${familyId}:${payerId}:${dueDate}:${hash.slice(0, 32)}`;
