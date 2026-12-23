/**
 * What a change would do to the monthly invoices of some gymnasts: the quote
 * as it is, the change made for real, the quote again, and everything undone.
 * A preview made of this cannot say something different from what happens.
 */
import type { TransactionClient } from "@/lib/db-transactions";
import type { InvoiceMonth, InvoiceOutlook } from "@/modules/billing/domain/invoice-outlook";

import type { MonthlyInvoiceOptionsInput } from "./inputs";
import { buildMonthlyInvoiceOptions } from "./quote";

type Quote = Awaited<ReturnType<typeof buildMonthlyInvoiceOptions>>;

const NOT_ON_IT: InvoiceOutlook = { state: "not_on_it", amountCents: null };

function outlookOf(quote: Quote, athleteId: string): InvoiceOutlook {
  if (quote.unassignedEnrollments.some((item) => item.athleteId === athleteId && item.status === "active")) {
    return { state: "waits", amountCents: null };
  }
  const families = quote.families.filter((family) => family.enrollments.some((item) => item.athleteId === athleteId));
  if (families.some((family) => family.existingInvoiceId !== null && !family.existingInvoiceVoided)) {
    return { state: "issued", amountCents: null };
  }
  for (const family of families) {
    const line = family.lines.find((item) => item.athleteId === athleteId);
    if (line && family.canIssue) return { state: "goes_out", amountCents: line.amountCents };
    const counts = family.enrollments.some(
      (item) =>
        item.athleteId === athleteId &&
        (item.status === "active" || item.leftOn !== undefined) &&
        !family.countingFromNextMonth?.some((next) => next.enrollmentId === item.enrollmentId)
    );
    // Without her on it, a family that waits for a sister is not hers to tell.
    if (line || counts) return { state: "waits", amountCents: line?.amountCents ?? null };
  }
  return NOT_ON_IT;
}

class Undo extends Error {}

/** `change` runs in a savepoint that is always rolled back. The actor must be able to read invoices. */
export async function foreseeInvoices(
  tx: TransactionClient,
  input: Omit<MonthlyInvoiceOptionsInput, "servicePeriod"> & { months: readonly string[]; athleteIds: readonly string[] },
  change: (tx: TransactionClient) => Promise<unknown>
): Promise<Map<string, InvoiceMonth[]>> {
  const { months, athleteIds, ...scope } = input;
  const outlook = async (client: TransactionClient) => {
    const byMonth = new Map<string, Map<string, InvoiceOutlook>>();
    for (const month of months) {
      const quote = await buildMonthlyInvoiceOptions(client, { ...scope, servicePeriod: month });
      byMonth.set(month, new Map(athleteIds.map((id) => [id, outlookOf(quote, id)])));
    }
    return byMonth;
  };
  if (athleteIds.length === 0) return new Map();

  const before = await outlook(tx);
  let after = before;
  await tx
    .transaction(async (savepoint) => {
      await change(savepoint);
      after = await outlook(savepoint);
      throw new Undo();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Undo)) throw error;
    });

  return new Map(
    athleteIds.map((id) => [
      id,
      months.map((month) => {
        const was = before.get(month)!.get(id)!;
        // An invoice that is out stays out, although she is no longer in a class of that month.
        return { month, before: was, after: was.state === "issued" ? was : after.get(month)!.get(id)! };
      }),
    ])
  );
}

/** From the month of `day` to the one after `today`, without those in between that nobody asked about. */
export function monthsAround(today: string, day = today): string[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  return [...new Set([day.slice(0, 7), today.slice(0, 7), next])];
}
