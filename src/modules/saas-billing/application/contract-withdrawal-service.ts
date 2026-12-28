import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";

import { db } from "@/db";
import { organizationSaasSubscriptions } from "@/db/zaltyko-schema";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";
import {
  contractRefund,
  withdrawalDeadline,
  type ContractRefund,
  type ContractWithdrawal,
} from "../domain/contract-withdrawal";
import { sendWithdrawalAlert, sendWithdrawalReceipt } from "./contract-withdrawal-email";
import { grantOrganizationEntitlement, lockOrganizationForSaasMutation } from "./entitlement-service";
import { resolveSaasOwnerScope, type SaasOwnerScope } from "./owner-access";
import { createSaasStripeClient, getSaasStripeConfig, type SaasStripeConfig } from "./saas-billing-config";

/** A second press while the first one is still at Stripe does not start again. */
const SETTLING_MS = 2 * 60 * 1000;

interface Contract {
  id: string;
  subscriptionReference: string;
  customerReference: string;
  planCode: "starter" | "growth" | "network";
  billingInterval: "month" | "year";
  periodStartedAt: Date;
  contractedAt: Date;
  receivedAt: Date | null;
  statement: string | null;
  settled: boolean;
  refundCents: number | null;
}

const day = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

function recordKey(config: SaasStripeConfig, subscriptionReference: string): string {
  return `saas-contract-withdrawal:${config.environment}:${subscriptionReference}`;
}

/**
 * The contract the club pays for, and whether it has already withdrawn from
 * it. It starts when its checkout was completed: changing from monthly to
 * yearly later begins a new period, not a new contract.
 */
async function readContract(
  client: DatabaseClient,
  organizationId: string,
  config: SaasStripeConfig
): Promise<Contract | null> {
  const result = await client.execute(sql`
    select s.id, s.subscription_reference, s.customer_reference, s.plan_code::text as plan_code,
           s.billing_interval::text as billing_interval, s.current_period_started_at,
           coalesce(bought.at, s.current_period_started_at) as contracted_at,
           asked.metadata as asked, settled.metadata as settled
    from zaltyko.organization_entitlements e
    inner join zaltyko.organization_saas_subscriptions s
      on s.organization_id = e.organization_id and s.id = e.subscription_id
    left join lateral (
      select max(o.completed_at) as at
      from zaltyko.organization_saas_checkout_operations o
      where o.organization_id = s.organization_id and o.environment = s.environment
        and o.provider_account_reference = s.provider_account_reference and o.status = 'completed'
    ) bought on true
    left join zaltyko.audit_log asked
      on asked.organization_id = s.organization_id
      and asked.idempotency_key = ${recordKey(config, "")} || s.subscription_reference
    left join zaltyko.audit_log settled
      on settled.organization_id = s.organization_id
      and settled.idempotency_key = asked.idempotency_key || ':settled'
    where e.organization_id = ${organizationId}::uuid
      and s.environment = ${config.environment}
      and s.provider_account_reference = ${config.providerAccountReference}
    limit 1
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  const asked = row.asked as { receivedAt: string; statement: string } | null;
  const settled = row.settled as { refundCents: number } | null;
  return {
    id: row.id as string,
    subscriptionReference: row.subscription_reference as string,
    customerReference: row.customer_reference as string,
    planCode: row.plan_code as Contract["planCode"],
    billingInterval: row.billing_interval as Contract["billingInterval"],
    periodStartedAt: new Date(row.current_period_started_at as string),
    contractedAt: new Date(row.contracted_at as string),
    receivedAt: asked ? new Date(asked.receivedAt) : null,
    statement: asked?.statement ?? null,
    settled: settled !== null,
    refundCents: settled?.refundCents ?? null,
  };
}

/** What the plan screen shows, or null when there is no contract to leave. */
export async function getOwnerContractWithdrawal(input: {
  userId: string;
  organizationId: string;
  at?: Date;
}): Promise<ContractWithdrawal | null> {
  const at = input.at ?? new Date();
  const scope = await resolveSaasOwnerScope(input);
  const config = getSaasStripeConfig();
  if (!config) return null;
  const contract = await readContract(db, scope.organizationId, config);
  if (!contract) return null;
  if (contract.receivedAt) return received(contract.receivedAt, contract.refundCents);
  const deadline = withdrawalDeadline(contract.contractedAt);
  if (at > deadline) return null;
  const [declarant, payment] = await Promise.all([
    readDeclarant(scope.userId),
    readOnlyPayment(createSaasStripeClient(config), contract.subscriptionReference).catch(() => null),
  ]);
  return {
    status: "available",
    clubName: scope.organizationName,
    billingInterval: contract.billingInterval,
    contractedAt: contract.contractedAt.toISOString(),
    deadline: deadline.toISOString(),
    declarant,
    refund: payment && contractRefund({ ...payment, at }),
  };
}

/**
 * The club leaves the contract. What it says is written down first, with its
 * date, and paid access ends in the same step: from then on nothing that fails
 * in Stripe or in the mail can undo it. What cannot be finished here reaches
 * the support mailbox as something to do by hand.
 */
export async function withdrawOwnerContract(input: {
  userId: string;
  organizationId: string;
  at?: Date;
}): Promise<ContractWithdrawal> {
  const at = input.at ?? new Date();
  const config = getSaasStripeConfig();
  if (!config) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "La contratación no está configurada en este entorno", 503, {
      code: "BILLING_CONFIGURATION_UNAVAILABLE",
    });
  }
  const scope = await resolveSaasOwnerScope(input);
  const { contract, first } = await db.transaction(async (tx) => {
    await lockOrganizationForSaasMutation(tx, scope.organizationId);
    const current = await readContract(tx, scope.organizationId, config);
    if (current?.receivedAt) return { contract: current, first: false };
    if (!current || at > withdrawalDeadline(current.contractedAt)) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Ya no hay un contrato del que desistir: el plazo son 14 días desde que se contrata",
        409
      );
    }
    const statement = `Desisto del contrato del plan Club de Zaltyko, pagado por ${current.billingInterval === "year" ? "años" : "meses"}, que hice el ${day.format(current.contractedAt)} para ${scope.organizationName}.`;
    await record(tx, scope, current, recordKey(config, current.subscriptionReference), "saas_contract.withdrawn", {
      receivedAt: at.toISOString(),
      contractedAt: current.contractedAt.toISOString(),
      statement,
    });
    await endPaidAccess(tx, scope.organizationId, current, at);
    return { contract: { ...current, receivedAt: at, statement }, first: true };
  });

  const receivedAt = contract.receivedAt!;
  if (contract.settled || (!first && at.getTime() - receivedAt.getTime() < SETTLING_MS)) {
    return received(receivedAt, contract.refundCents);
  }

  const stripe = createSaasStripeClient(config);
  const payment = await readOnlyPayment(stripe, contract.subscriptionReference).catch(() => null);
  const refund = payment && contractRefund({ ...payment, at: receivedAt });
  const notice = {
    environment: config.environment,
    organizationId: scope.organizationId,
    clubName: scope.organizationName,
    subscriptionReference: contract.subscriptionReference,
    statement: contract.statement!,
    receivedAt,
    declarant: await readDeclarant(scope.userId),
    refund,
  };
  // Before Stripe: the receipt cannot depend on how long the refund takes.
  const receiptSent = await sendWithdrawalReceipt(notice);
  let settled = false;
  try {
    await cancelInStripe(stripe, contract);
    if (refund) {
      const refundReference = await refundInStripe(stripe, contract, payment.paymentIntent, refund);
      await db.transaction((tx) =>
        record(tx, scope, contract, `${recordKey(config, contract.subscriptionReference)}:settled`, "saas_contract.withdrawal_settled", {
          refundCents: refund.refundCents,
          refundReference,
        })
      );
      settled = true;
    }
  } catch (error) {
    logger.error("saas_billing.contract_withdrawal_unsettled", error, {
      organizationId: scope.organizationId,
      subscriptionReference: contract.subscriptionReference,
    });
  }
  await sendWithdrawalAlert(notice, { settled, receiptSent });
  return received(receivedAt, settled ? refund!.refundCents : null);
}

function received(receivedAt: Date, refundCents: number | null): ContractWithdrawal {
  return { status: "received", receivedAt: receivedAt.toISOString(), refundCents };
}

function record(
  tx: TransactionClient,
  scope: SaasOwnerScope,
  contract: Contract,
  idempotencyKey: string,
  action: string,
  metadata: Record<string, unknown>
) {
  return appendAuditEntry(tx, {
    organizationId: scope.organizationId,
    locationId: null,
    actorUserId: scope.userId,
    action,
    targetType: "saas_subscription",
    targetId: contract.id,
    idempotencyKey,
    metadata: { ...metadata, subscriptionReference: contract.subscriptionReference },
  });
}

/** Gratis from now on. The period ends today too, so the club can buy again whenever it wants. */
async function endPaidAccess(tx: TransactionClient, organizationId: string, contract: Contract, at: Date) {
  const until = new Date(Math.max(at.getTime(), contract.periodStartedAt.getTime() + 1));
  await tx
    .update(organizationSaasSubscriptions)
    .set({ currentPeriodEndsAt: until, cancelAtPeriodEnd: true, updatedAt: sql`now()` })
    .where(eq(organizationSaasSubscriptions.id, contract.id));
  await grantOrganizationEntitlement(tx, {
    organizationId,
    planCode: contract.planCode,
    source: "stripe_subscription",
    sourceReference: `contract-withdrawal:${contract.subscriptionReference}`,
    subscriptionId: contract.id,
    trialId: null,
    effectiveFrom: contract.periodStartedAt,
    effectiveUntil: until,
  });
}

async function readDeclarant(userId: string): Promise<{ name: string | null; email: string | null }> {
  const result = await db.execute(sql`
    select nullif(btrim(u.email), '') as email,
           (select nullif(btrim(p.name), '') from public.profiles p where p.user_id = u.id limit 1) as name
    from auth.users u
    where u.id = ${userId}::uuid
    limit 1
  `);
  const row = result.rows[0] as { name: string | null; email: string | null } | undefined;
  return { name: row?.name ?? null, email: row?.email ?? null };
}

interface OnlyPayment {
  paidCents: number;
  periodStartedAt: Date;
  periodEndsAt: Date;
  paymentIntent: string | null;
}

/**
 * The one payment of a contract that is days old. With a second invoice, or
 * one paid in two parts, the sum is not a rule of three any more: null, and a
 * person works it out.
 */
async function readOnlyPayment(stripe: Stripe, subscription: string): Promise<OnlyPayment | null> {
  const invoices = await stripe.invoices.list({ subscription, limit: 100, expand: ["data.payments"] });
  const [invoice, ...others] = invoices.data.filter((candidate) => candidate.status === "paid");
  const period = invoice?.lines.data[0]?.period;
  if (!invoice || others.length || !period || invoice.billing_reason !== "subscription_create") return null;
  const payments = (invoice.payments?.data ?? []).filter((payment) => payment.status === "paid");
  const intent = payments[0]?.payment.payment_intent;
  const paymentIntent = typeof intent === "string" ? intent : (intent?.id ?? null);
  if (invoice.amount_paid > 0 && (payments.length !== 1 || !paymentIntent || payments[0].amount_paid !== invoice.amount_paid)) {
    return null;
  }
  return {
    paidCents: invoice.amount_paid,
    periodStartedAt: new Date(period.start * 1000),
    periodEndsAt: new Date(period.end * 1000),
    paymentIntent,
  };
}

async function cancelInStripe(stripe: Stripe, contract: Contract) {
  const subscription = await stripe.subscriptions.retrieve(contract.subscriptionReference);
  if (subscription.status !== "canceled") {
    await stripe.subscriptions.cancel(
      contract.subscriptionReference,
      { invoice_now: false, prorate: false, cancellation_details: { comment: "Desistimiento dentro de los 14 días" } },
      { idempotencyKey: `zaltyko-saas-withdrawal-cancel-${contract.subscriptionReference}` }
    );
  }
  // A site opened or closed these days left its part waiting for the next
  // invoice. There is none: left there, a later purchase would charge it.
  const pending = await stripe.invoiceItems.list({ customer: contract.customerReference, pending: true, limit: 100 });
  for (const item of pending.data) await stripe.invoiceItems.del(item.id);
}

async function refundInStripe(
  stripe: Stripe,
  contract: Contract,
  paymentIntent: string | null,
  refund: ContractRefund
): Promise<string | null> {
  if (refund.refundCents === 0 || !paymentIntent) return null;
  const result = await stripe.refunds.create(
    {
      payment_intent: paymentIntent,
      amount: refund.refundCents,
      reason: "requested_by_customer",
      metadata: { zaltyko_withdrawal: contract.subscriptionReference },
    },
    { idempotencyKey: `zaltyko-saas-withdrawal-refund-${contract.subscriptionReference}` }
  );
  if (result.status === "failed" || result.status === "canceled") throw new Error(`refund_${result.status}`);
  return result.id;
}
