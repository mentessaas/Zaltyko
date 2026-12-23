import { z } from "zod";

/** Why joining gave no fee. The enrollment is made anyway and the director is asked. */
export const JOIN_FEE_DOUBTS = [
  /** Her classes at this site have different fees. */
  "different_fees",
  /** Her fee ends, or another one is already set for later. */
  "fee_changes",
  /** The only class with a fee is pending, on trial or paused. */
  "fee_on_inactive_class",
  /** She pays at another site of the academy. */
  "other_site",
  "group_without_fee",
  /** The group's plan was archived, or is no longer a monthly fee with an amount. */
  "group_fee_unavailable",
  /** The group's plan does not cover one of its classes. */
  "group_fee_incomplete",
] as const;

const givenFee = z.object({
  athleteId: z.guid(),
  /** `hers`: the fee she already pays. `group`: she paid nothing and takes the group's. */
  source: z.enum(["hers", "group"]),
  pricePlanId: z.guid(),
  amountCents: z.number().int().nonnegative(),
  currency: z.string(),
});
const noFee = z.object({ athleteId: z.guid(), source: z.null(), reason: z.enum(JOIN_FEE_DOUBTS) });

/** The fee of one gymnast's new classes, as answered and as kept for retries. */
export const joinFeeSchema = z.union([givenFee, noFee]);
export type JoinFee = z.infer<typeof joinFeeSchema>;
