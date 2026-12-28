import { sql } from "drizzle-orm";
import type Stripe from "stripe";

import type { DatabaseClient } from "@/lib/db-transactions";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { createSaasStripeClient, getSaasStripeConfig, type SaasStripeEnvironment } from "./saas-billing-config";

/**
 * Ends a contract at once: cancelled, and nothing of it charged any more,
 * neither an invoice still to be paid nor the part of a site opened or closed
 * lately, which waits for the next invoice. The club keeps its customer in
 * Stripe: a later contract has its own. It can be repeated.
 */
export async function endContractInStripe(
  stripe: Stripe,
  contract: { subscriptionReference: string; customerReference: string },
  comment: string
): Promise<void> {
  const { subscriptionReference: reference } = contract;
  const subscription = await stripe.subscriptions.retrieve(reference);
  if (subscription.status !== "canceled") {
    await stripe.subscriptions.cancel(
      reference,
      { invoice_now: false, prorate: false, cancellation_details: { comment } },
      { idempotencyKey: `zaltyko-saas-withdrawal-cancel-${reference}` }
    );
  }
  const unpaid = await stripe.invoices.list({ subscription: reference, status: "open", limit: 100 });
  for (const invoice of unpaid.data) await stripe.invoices.voidInvoice(invoice.id!);
  const pending = await stripe.invoiceItems.list({ customer: contract.customerReference, pending: true, limit: 100 });
  for (const item of pending.data) {
    if (item.parent?.subscription_details?.subscription === reference) await stripe.invoiceItems.del(item.id);
  }
}

export interface OpenContract {
  subscriptionReference: string;
  customerReference: string;
  renews: boolean;
  paidUntil: Date;
}

/** What the club is paying Zaltyko for, or null when nothing can be charged any more. */
export async function readOpenContract(client: DatabaseClient, organizationId: string): Promise<OpenContract | null> {
  const result = await client.execute(sql`
    select subscription_reference, customer_reference, cancel_at_period_end, current_period_ends_at
    from zaltyko.organization_saas_subscriptions
    where organization_id = ${organizationId}::uuid
      and provider_status in ('active', 'past_due', 'unpaid', 'paused', 'trialing', 'incomplete')
    limit 1
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  return row
    ? {
        subscriptionReference: row.subscription_reference as string,
        customerReference: row.customer_reference as string,
        renews: row.cancel_at_period_end !== true,
        paidUntil: new Date(row.current_period_ends_at as string),
      }
    : null;
}

/** Stripe of this environment. A contract without it cannot be ended, and that must be known. */
export function requireSaasStripe(): { stripe: Stripe; environment: SaasStripeEnvironment } {
  const config = getSaasStripeConfig();
  if (!config) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "No hemos podido hablar con el sistema de pagos. Vuelve a intentarlo.", 503, {
      code: "BILLING_CONFIGURATION_UNAVAILABLE",
    });
  }
  return { stripe: createSaasStripeClient(config, { timeout: 8_000, maxNetworkRetries: 1 }), environment: config.environment };
}
