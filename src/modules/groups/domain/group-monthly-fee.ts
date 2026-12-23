import { z } from "zod";

/** Up to 100,000.00 a month: a typo is caught before it reaches a family. */
export const MAX_MONTHLY_FEE_CENTS = 10_000_000;

/** `GET .../monthly-fee?organizationId=&amountCents=` */
export const monthlyFeePreviewSchema = z
  .object({ organizationId: z.guid(), amountCents: z.coerce.number().int().positive().max(MAX_MONTHLY_FEE_CENTS) })
  .strict();
/** Body of `PUT .../monthly-fee` */
export const monthlyFeeRequestSchema = z
  .object({ organizationId: z.guid(), amountCents: z.number().int().positive().max(MAX_MONTHLY_FEE_CENTS) })
  .strict();
export type MonthlyFeeRequest = z.infer<typeof monthlyFeeRequestSchema>;

/** What happens to each gymnast who is in the group today. */
export type MonthlyFeeMember = {
  athleteId: string;
  athleteName: string;
} & (
  /** She pays nothing yet: the amount, from day 1 of this month or her first day in the class. */
  | { change: "starts"; from: string }
  /** She pays the group's fee: the new amount from day 1 of a later month. Until then, `currentAmountCents`. */
  | { change: "changes"; from: string; currentAmountCents: number }
  /** Nothing changes for her. */
  | { change: "none"; reason: MonthlyFeeUnchanged; currentAmountCents: number | null }
);

export type MonthlyFeeUnchanged =
  /** She already pays this very fee. */
  | "same_fee"
  /** She pays another fee, or it cannot be told which: hers stays. */
  | "other_fee"
  /** She is in the group but in none of its classes, so there is nothing to charge for yet. */
  | "not_in_classes";

export type MonthlyFeePreview = {
  groupId: string;
  amountCents: number;
  currency: string;
  /** The group's fee today, if any. */
  currentAmountCents: number | null;
  members: MonthlyFeeMember[];
};

/** The same, once done. `replayed`: the answer of an earlier identical request. */
export type MonthlyFeeResult = MonthlyFeePreview & { pricePlanId: string; replayed: boolean };

/**
 * `details.reason` when the group cannot have a fee: 422 for the first, 503
 * for the second (the column of the candidate SQL does not exist).
 */
export type MonthlyFeeRefusal = "group_without_classes" | "group_fee_unavailable";
