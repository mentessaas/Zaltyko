import { z } from "zod";

import type { InvoiceMonth } from "@/modules/billing/domain/invoice-outlook";
import { HARD_MAX_CENTS } from "@/modules/organizations/domain/currencies";

/** Up to 100,000.00 € a month, or as much in the currency of the club: a typo is caught before it reaches a family. */
export const MAX_MONTHLY_FEE_CENTS = 10_000_000;

/** `GET .../monthly-fee?organizationId=&amountCents=` */
export const monthlyFeePreviewSchema = z
  .object({ organizationId: z.guid(), amountCents: z.coerce.number().int().positive().max(HARD_MAX_CENTS) })
  .strict();
/** Body of `PUT .../monthly-fee` */
export const monthlyFeeRequestSchema = z
  .object({ organizationId: z.guid(), amountCents: z.number().int().positive().max(HARD_MAX_CENTS) })
  .strict();
export type MonthlyFeeRequest = z.infer<typeof monthlyFeeRequestSchema>;

/**
 * What happens to each gymnast who is in the group today, and to who is not any more but would be invoiced with a fee
 * of the group typed wrong (`corrected`, or `not_in_classes` when it has to be changed by hand).
 */
export type MonthlyFeeMember = {
  athleteId: string;
  athleteName: string;
  /** Her active classes at the site that stay without a fee: they are not of this group, and they hold back the invoice. */
  classesWithoutFee: number;
  /** Her family's invoices before and after, from this month on. Only in the preview. */
  invoices?: InvoiceMonth[];
} & (
  /** She pays nothing yet: the amount, from day 1 of this month or her first day in the class. */
  | { change: "starts"; from: string }
  /**
   * She has the group's fee and no invoice has gone out with it: the new amount takes its place at once, from day 1 of
   * this month or the day it was going to start. Months before keep `currentAmountCents`.
   */
  | { change: "corrected"; from: string; currentAmountCents: number }
  /**
   * She pays the group's fee: the new amount from day 1 of a later month. Until then, `currentAmountCents`; or
   * `alreadySet`, when an earlier change that has not started yet comes first.
   */
  | { change: "changes"; from: string; currentAmountCents: number; alreadySet: { from: string; amountCents: number } | null }
  /** Nothing changes for her. */
  | { change: "none"; reason: MonthlyFeeUnchanged; currentAmountCents: number | null }
);

export type MonthlyFeeUnchanged =
  /** She already pays this very fee. */
  | "same_fee"
  /** She pays another fee, or it cannot be told which: hers stays. If it is clear, the classes of this group take it too (ADR-0033). */
  | "other_fee"
  /** She is in the group but in none of its classes: nothing to charge for yet, and a fee she has stays. */
  | "not_in_classes";

export type MonthlyFeePreview = {
  groupId: string;
  amountCents: number;
  currency: string;
  /** The group's fee today, if any. */
  currentAmountCents: number | null;
  members: MonthlyFeeMember[];
};

/** The same, once done, without `invoices`. `replayed`: the answer of an earlier identical request. */
export type MonthlyFeeResult = MonthlyFeePreview & { pricePlanId: string; replayed: boolean };

/**
 * `details.reason` when the group cannot have a fee: 422 for the first, 503
 * for the second (the column of the candidate SQL does not exist).
 */
export type MonthlyFeeRefusal = "group_without_classes" | "group_fee_unavailable";
