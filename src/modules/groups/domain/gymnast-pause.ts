import { z } from "zod";

import type { InvoiceMonth } from "@/modules/billing/domain/invoice-outlook";

/** Query of `GET` and body of `POST /athletes/{athleteId}/pause`. */
export const gymnastPauseSchema = z.object({ organizationId: z.guid(), to: z.enum(["pause", "back"]) }).strict();
export type PauseWay = z.infer<typeof gymnastPauseSchema>["to"];

export type GymnastPausePreview = {
  athleteId: string;
  to: PauseWay;
  /** Names of what stops, or goes on, from today at each site. */
  groups: string[];
  classes: string[];
  /** Pausing: what goes on as it is, because it has not started (its first day) or she is only trying it (null). */
  stays?: Array<{ name: string; startsOn: string | null }>;
  /** Coming back: what is no longer there, and leaves her record. */
  over?: string[];
  /** Her family's invoices of this month and the next, before and after, at each site. Not for who does not see money. */
  invoices?: Array<{ locationId: string; months: InvoiceMonth[] }>;
};
export type GymnastPauseResult = Pick<GymnastPausePreview, "athleteId" | "to"> & { replayed: boolean };
