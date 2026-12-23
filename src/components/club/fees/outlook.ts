import type { InvoiceMonth } from "@/modules/billing/domain/invoice-outlook";

/**
 * What a change takes from her on the invoice of one month: she is no longer
 * on it, or it stops until somebody looks at it. Null when it takes nothing.
 */
export function invoiceLoss({ before, after }: InvoiceMonth): "lost" | "stuck" | null {
  if (after.state === "waits") return before.state === "waits" ? null : "stuck";
  return after.state === "not_on_it" && (before.state === "goes_out" || before.state === "waits") ? "lost" : null;
}
