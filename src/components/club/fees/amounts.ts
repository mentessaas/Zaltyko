import { MAX_CENTS } from "@/modules/extra-charges/domain/extra-charge";
import { maxCentsIn } from "@/modules/organizations/domain/currencies";
import type { FamilyPendingFees, PendingCharge } from "@/modules/owner-directory/application/pending-fees";

import { money } from "../gymnasts/facts";

const METHODS = [
  { value: "bank_transfer", label: "Transferencia", said: "por transferencia" },
  { value: "cash", label: "Efectivo", said: "en efectivo" },
  { value: "card_terminal", label: "Tarjeta en el club", said: "con tarjeta" },
  { value: "other", label: "Otro", said: "de otra forma" },
] as const;
/** In Spain it is how most families pay. The ledger keeps it with the other ways that are none of the first three. */
const WITH_BIZUM = METHODS.map((way) => (way.value === "other" ? { ...way, label: "Bizum u otro", said: "por Bizum u otro" } : way));
export type Method = (typeof METHODS)[number]["value"];
export const waysToPay = (currency: string) => (currency === "EUR" ? WITH_BIZUM : METHODS);

/** Why what is written is not a price, or null when it is. */
export const priceProblem = (text: string, cents: number | null, currency: string): string | null =>
  !text.trim() ? "Escribe cuánto es." : cents === null || cents <= 0 ? "Eso no es un precio. Escríbelo así: 30 o 30,50." : cents > maxCentsIn(currency, MAX_CENTS) ? `Como mucho, ${money(maxCentsIn(currency, MAX_CENTS), currency)}.` : null;

/** "45", "45,50", "1.250" or "1,250.00": cents, or null when it is not an amount. */
export function parseAmount(text: string, currency = "EUR"): number | null {
  const plain = text.replace(/[\s€$]/g, "");
  if (!/^\d[\d.,]*$/.test(plain)) return null;
  const at = Math.max(plain.lastIndexOf(","), plain.lastIndexOf("."));
  const decimals = at === -1 ? "" : plain.slice(at + 1);
  // With euros a comma is for the cents: "55,555" is a slip, not fifty-five thousand.
  if (currency === "EUR" && /^\d+,\d{3}$/.test(plain)) return null;
  // Three figures after the only mark are thousands: "1.250".
  const isDecimal = at !== -1 && decimals.length <= 2;
  if (at !== -1 && !isDecimal && decimals.length !== 3) return null;
  const whole = (isDecimal ? plain.slice(0, at) : plain).replace(/[.,]/g, "");
  const cents = Number(whole) * 100 + (isDecimal ? Number(decimals.padEnd(2, "0")) : 0);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** As it is written in the box: "45" or "45,50". */
export const amountText = (cents: number) =>
  cents % 100 ? `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}` : String(cents / 100);

/** What the family is asked for: what is past its date or, when nothing is, what is to come. */
export const askedOf = (family: FamilyPendingFees) =>
  Number(family.overdueCents) > 0 ? Number(family.overdueCents) : Number(family.outstandingCents);

export interface PaymentPart {
  charge: PendingCharge;
  cents: number;
}

/** One payment over several fees: the oldest first, each up to what it owes. */
export function splitPayment(cents: number, charges: readonly PendingCharge[]): PaymentPart[] {
  let left = cents;
  return [...charges]
    .sort((one, other) => Date.parse(one.dueAt) - Date.parse(other.dueAt))
    .flatMap((charge): PaymentPart[] => {
      const part = Math.min(left, Number(charge.outstandingCents));
      left -= part;
      return part > 0 ? [{ charge, cents: part }] : [];
    });
}

const month = new Intl.DateTimeFormat("es-ES", { month: "long", timeZone: "UTC" });
/** "diciembre". */
export const monthName = (date: string) => month.format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
