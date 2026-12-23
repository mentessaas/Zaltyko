import { z } from "zod";

/** Cuts of the approved design. The database accepts exactly these. */
export const LEOTARD_CUTS = ["v", "diag", "wave", "sun", "gems", "band", "side", "half"] as const;

/** How a group is recognised everywhere. Null means the director has not chosen yet. */
export const groupLeotardSchema = z
  .object({
    /** Hex, so any screen can paint it as it comes. */
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/iu)
      .transform((value) => value.toLowerCase())
      .nullable(),
    cut: z.enum(LEOTARD_CUTS).nullable(),
  })
  .strict();

export type GroupLeotard = z.infer<typeof groupLeotardSchema>;
