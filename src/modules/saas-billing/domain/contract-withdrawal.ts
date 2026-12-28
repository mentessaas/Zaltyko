import { utcToZonedWallTime, zonedWallTimeToUtc } from "@/modules/family-access/domain/family-access-contract";

/**
 * Right of a consumer to leave the contract within 14 days (arts. 102 to 108
 * TRLGDCU), and the button the law asks for since 25 January 2027 (art. 106
 * bis). Zaltyko does not ask who is a consumer: whoever presses it in time
 * leaves.
 */
export const CONTRACT_WITHDRAWAL_DAYS = 14;

const ZONE = "Europe/Madrid";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOLIDAYS = new Set(["01-01", "01-06", "05-01", "08-15", "10-12", "11-01", "12-06", "12-08", "12-25"]);
// ponytail: a list, not the rule of Easter; the last one is of 2032.
const GOOD_FRIDAYS = new Set(["2027-03-26", "2028-04-14", "2029-03-30", "2030-04-19", "2031-04-11", "2032-03-26"]);

function isWorkingDay(day: Date): boolean {
  const date = day.toISOString().slice(0, 10);
  return ![0, 6].includes(day.getUTCDay()) && !HOLIDAYS.has(date.slice(5)) && !GOOD_FRIDAYS.has(date);
}

/** What the club sees. Shared JSON contract, without server imports. */
export type ContractWithdrawal =
  | {
      status: "available";
      clubName: string;
      billingInterval: "month" | "year";
      contractedAt: string;
      /** Last moment to do it. */
      deadline: string;
      declarant: { name: string | null; email: string | null };
      /** Null when the amount has to be worked out by hand. */
      refund: ContractRefund | null;
    }
  | {
      status: "received";
      receivedAt: string;
      /** What has already been given back. Null while it is pending. */
      refundCents: number | null;
    };

export interface ContractRefund {
  paidCents: number;
  usedDays: number;
  totalDays: number;
  refundCents: number;
}

/**
 * The end of the fourteenth day in Madrid, not counting the day of the
 * contract. When it is a weekend or a holiday it moves to the next working day
 * (Regulation 1182/71, art. 3).
 */
export function withdrawalDeadline(contractedAt: Date): Date {
  const day = new Date(`${utcToZonedWallTime(contractedAt, ZONE).date}T12:00:00Z`);
  const next = () => day.setUTCDate(day.getUTCDate() + 1);
  day.setUTCDate(day.getUTCDate() + CONTRACT_WITHDRAWAL_DAYS);
  while (!isWorkingDay(day)) next();
  next();
  return new Date(zonedWallTimeToUtc(day.toISOString().slice(0, 10), "00:00", ZONE)!.getTime() - 1);
}

/** What is given back: what was paid, less the whole days used (art. 108.4). */
export function contractRefund(input: {
  paidCents: number;
  periodStartedAt: Date;
  periodEndsAt: Date;
  at: Date;
}): ContractRefund {
  const start = input.periodStartedAt.getTime();
  const totalDays = Math.max(1, Math.round((input.periodEndsAt.getTime() - start) / DAY_MS));
  const usedDays = Math.min(totalDays, Math.max(0, Math.floor((input.at.getTime() - start) / DAY_MS)));
  return {
    paidCents: input.paidCents,
    usedDays,
    totalDays,
    refundCents: Math.round((input.paidCents * (totalDays - usedDays)) / totalDays),
  };
}
