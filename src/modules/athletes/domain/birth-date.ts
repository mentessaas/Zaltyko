import { z } from "zod";

/** The day somebody was born: a real one, not in the future. */
export const birthDateSchema = z.iso
  .date()
  .refine((value) => value >= "1900-01-01" && value <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
