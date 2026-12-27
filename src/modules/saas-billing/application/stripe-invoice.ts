import type Stripe from "stripe";

/**
 * An invoice with all its lines. Stripe sends the first ten and puts the
 * prorations first, so after some changes of sites the plan is on a later
 * page: with five changes, seen in Stripe's test mode, it was beyond line ten.
 * Each line brings its price id in `pricing.price_details`, unexpanded.
 */
export async function retrieveWholeInvoice(
  stripe: Pick<Stripe, "invoices">,
  reference: string
): Promise<Record<string, unknown>> {
  const invoice = await stripe.invoices.retrieve(reference);
  if (!invoice.lines?.has_more) return invoice as unknown as Record<string, unknown>;
  const data = await stripe.invoices.listLineItems(reference, { limit: 100 }).autoPagingToArray({ limit: 1_000 });
  return { ...invoice, lines: { ...invoice.lines, data, has_more: false } };
}
