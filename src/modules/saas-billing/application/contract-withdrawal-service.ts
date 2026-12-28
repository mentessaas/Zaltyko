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
  type ContractWithdrawal,
} from "../domain/contract-withdrawal";
import { sendWithdrawalAlert, sendWithdrawalReceipt, type WithdrawalOutcome } from "./contract-withdrawal-email";
import { withdrawalRecordKey, withdrawnPlanReference } from "./contract-withdrawal-record";
import { grantOrganizationEntitlement, lockOrganizationForSaasMutation } from "./entitlement-service";
import { resolveSaasOwnerScope } from "./owner-access";
import {
  createSaasStripeClient,
  getSaasStripeConfig,
  type SaasStripeConfig,
  type SaasStripeEnvironment,
} from "./saas-billing-config";

/** A second press while the first one is still at Stripe does not start again. */
const SETTLING_MS = 2 * 60 * 1000;
/** Somebody is waiting: a Stripe that does not answer is left for the daily round. */
const QUICK = { timeout: 6_000, maxNetworkRetries: 0 } as const;

interface Contract {
  id: string;
  subscriptionReference: string;
  customerReference: string;
  planCode: "starter" | "growth" | "network";
  billingInterval: "month" | "year";
  periodStartedAt: Date;
  contractedAt: Date;
  receivedAt: Date | null;
}

/** A withdrawal as it was stored. It stands on its own: the club may have bought again since. */
interface Withdrawal {
  organizationId: string;
  clubName: string;
  declaredBy: string | null;
  subscriptionId: string;
  subscriptionReference: string;
  customerReference: string;
  statement: string;
  receivedAt: Date;
  /** Nothing is left to do in Stripe, or it is already in somebody's hands. */
  settled: boolean;
  refundCents: number | null;
}

const day = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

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
           asked.metadata ->> 'receivedAt' as received_at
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
      and asked.idempotency_key = ${withdrawalRecordKey(config.environment, "")} || s.subscription_reference
    where e.organization_id = ${organizationId}::uuid
      and s.environment = ${config.environment}
      and s.provider_account_reference = ${config.providerAccountReference}
    limit 1
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: row.id as string,
    subscriptionReference: row.subscription_reference as string,
    customerReference: row.customer_reference as string,
    planCode: row.plan_code as Contract["planCode"],
    billingInterval: row.billing_interval as Contract["billingInterval"],
    periodStartedAt: new Date(row.current_period_started_at as string),
    contractedAt: new Date(row.contracted_at as string),
    receivedAt: row.received_at ? new Date(row.received_at as string) : null,
  };
}

/** The withdrawals of one contract, or all the ones with something left to do. */
async function readWithdrawals(
  environment: SaasStripeEnvironment,
  which: { organizationId: string; subscriptionReference: string } | "unfinished"
): Promise<Withdrawal[]> {
  const prefix = withdrawalRecordKey(environment, "");
  const result = await db.execute(sql`
    select asked.organization_id, o.name as club_name, asked.actor_user_id, asked.target_id, asked.metadata as asked,
           settled.metadata as settled
    from zaltyko.audit_log asked
    inner join zaltyko.organizations o on o.id = asked.organization_id
    left join zaltyko.audit_log settled
      on settled.organization_id = asked.organization_id and settled.idempotency_key = asked.idempotency_key || ':settled'
    where asked.action = 'saas_contract.withdrawn'
      and ${
        which === "unfinished"
          ? sql`starts_with(asked.idempotency_key, ${prefix})
              and (asked.metadata ->> 'receivedAt')::timestamptz between now() - interval '60 days' and now() - interval '2 minutes'
              and (settled.id is null or not exists (
                select 1 from public.email_logs mail where mail.status = 'sent'
                  and (starts_with(mail.idempotency_key, 'email:' || asked.idempotency_key || ':alert-done:')
                    or starts_with(mail.idempotency_key, 'email:' || asked.idempotency_key || ':alert-by_hand:'))))`
          : sql`asked.organization_id = ${which.organizationId}::uuid
              and asked.idempotency_key = ${withdrawalRecordKey(environment, which.subscriptionReference)}`
      }
    order by asked.created_at
    limit 50
  `);
  return result.rows.map((row) => {
    const asked = row.asked as Record<"subscriptionReference" | "customerReference" | "statement" | "receivedAt", string>;
    const settled = row.settled as { refundCents: number | null } | null;
    return {
      organizationId: row.organization_id as string,
      clubName: row.club_name as string,
      declaredBy: row.actor_user_id as string | null,
      subscriptionId: row.target_id as string,
      subscriptionReference: asked.subscriptionReference,
      customerReference: asked.customerReference,
      statement: asked.statement,
      receivedAt: new Date(asked.receivedAt),
      settled: settled !== null,
      refundCents: settled?.refundCents ?? null,
    };
  });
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
  if (contract.receivedAt) {
    const [withdrawal] = await readWithdrawals(config.environment, { ...scope, ...contract });
    return received(withdrawal);
  }
  const deadline = withdrawalDeadline(contract.contractedAt);
  if (at > deadline) return null;
  const [declarant, payment] = await Promise.all([
    readDeclarant(scope.userId),
    readOnlyPayment(createSaasStripeClient(config, QUICK), contract.subscriptionReference).catch(() => null),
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
 * in Stripe or in the mail can undo it. What is not finished here is tried
 * again every day by `finishPendingWithdrawals`.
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
    await appendAuditEntry(tx, {
      organizationId: scope.organizationId,
      locationId: null,
      actorUserId: scope.userId,
      action: "saas_contract.withdrawn",
      targetType: "saas_subscription",
      targetId: current.id,
      idempotencyKey: withdrawalRecordKey(config.environment, current.subscriptionReference),
      metadata: {
        receivedAt: at.toISOString(),
        contractedAt: current.contractedAt.toISOString(),
        statement: `Desisto del contrato del plan Club de Zaltyko, pagado por ${current.billingInterval === "year" ? "años" : "meses"}, que hice el ${day.format(current.contractedAt)} para ${scope.organizationName}.`,
        subscriptionReference: current.subscriptionReference,
        customerReference: current.customerReference,
      },
    });
    await endPaidAccess(tx, scope.organizationId, current, at);
    return { contract: current, first: true };
  });

  const [withdrawal] = await readWithdrawals(config.environment, { ...scope, ...contract });
  if (!withdrawal.settled && (first || at.getTime() - withdrawal.receivedAt.getTime() >= SETTLING_MS)) {
    await finishWithdrawal(config, withdrawal);
    const [finished] = await readWithdrawals(config.environment, { ...scope, ...contract });
    return received(finished);
  }
  return received(withdrawal);
}

/** The daily round: what Stripe or the mail left half done. */
export async function finishPendingWithdrawals(): Promise<{ unfinished: number }> {
  const config = getSaasStripeConfig();
  if (!config) return { unfinished: 0 };
  const pending = await readWithdrawals(config.environment, "unfinished");
  for (const withdrawal of pending) await finishWithdrawal(config, withdrawal);
  return { unfinished: pending.length };
}

function received({ receivedAt, refundCents }: Withdrawal): ContractWithdrawal {
  return { status: "received", receivedAt: receivedAt.toISOString(), refundCents };
}

/** Receipt, Stripe and what is left for a person. Never throws, and can be repeated: each part looks at what is already done. */
async function finishWithdrawal(config: SaasStripeConfig, withdrawal: Withdrawal): Promise<void> {
  const { organizationId, subscriptionReference } = withdrawal;
  const failed = (step: string) => (error: unknown) => {
    logger.error("saas_billing.contract_withdrawal_unfinished", error, { organizationId, subscriptionReference, step });
    return undefined;
  };
  const stripe = createSaasStripeClient(config, QUICK);
  // Undefined when Stripe does not answer; null when a person has to work the amount out.
  const [payment, declarant] = await Promise.all([
    readOnlyPayment(stripe, subscriptionReference).catch(failed("payment")),
    withdrawal.declaredBy ? readDeclarant(withdrawal.declaredBy).catch(failed("declarant")) : undefined,
  ]);
  const refund = payment ? contractRefund({ ...payment, at: withdrawal.receivedAt }) : null;
  const notice = {
    environment: config.environment,
    recordKey: withdrawalRecordKey(config.environment, subscriptionReference),
    organizationId,
    clubName: withdrawal.clubName,
    subscriptionReference,
    statement: withdrawal.statement,
    receivedAt: withdrawal.receivedAt,
    declarant: declarant ?? { name: null, email: null },
    refund,
  };
  // Before Stripe: the receipt cannot depend on how long the refund takes.
  const receiptSent = await sendWithdrawalReceipt(notice);

  const settle = (cents: number | null, refundReference: string | null) =>
    db
      .transaction((tx) =>
        appendAuditEntry(tx, {
          organizationId,
          locationId: null,
          actorUserId: null,
          action: "saas_contract.withdrawal_settled",
          targetType: "saas_subscription",
          targetId: withdrawal.subscriptionId,
          idempotencyKey: `${notice.recordKey}:settled`,
          metadata: { subscriptionReference, refundCents: cents, refundReference },
        })
      )
      .catch(failed("record"));
  let refundedCents = withdrawal.refundCents;
  let outcome: WithdrawalOutcome = !withdrawal.settled ? "failed" : refundedCents === null ? "by_hand" : "done";
  if (!withdrawal.settled) {
    try {
      await cancelInStripe(stripe, withdrawal);
      if (payment === undefined) throw new Error("payment_not_read");
      if (payment && refund) {
        const back = await refundInStripe(stripe, withdrawal, payment.paymentIntent, refund.refundCents);
        refundedCents = back.cents;
        await settle(back.cents, back.reference);
        outcome = "done";
      } else {
        outcome = "by_hand";
      }
    } catch (error) {
      failed("stripe")(error);
    }
  }
  const told = await sendWithdrawalAlert(notice, { outcome, refundedCents, receiptSent });
  if (outcome === "by_hand" && told && !withdrawal.settled) await settle(null, null);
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
    sourceReference: withdrawnPlanReference(contract.subscriptionReference),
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
 * person works it out. An invoice still to be paid counts: it may be paid yet.
 */
async function readOnlyPayment(stripe: Stripe, subscription: string): Promise<OnlyPayment | null> {
  const invoices = await stripe.invoices.list({ subscription, limit: 100, expand: ["data.payments"] });
  const [invoice, ...others] = invoices.data.filter((candidate) => candidate.status !== "void");
  const period = invoice?.lines.data[0]?.period;
  if (invoice?.status !== "paid" || others.length || !period || invoice.billing_reason !== "subscription_create") return null;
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

async function cancelInStripe(stripe: Stripe, contract: Withdrawal) {
  const subscription = await stripe.subscriptions.retrieve(contract.subscriptionReference);
  if (subscription.status !== "canceled") {
    await stripe.subscriptions.cancel(
      contract.subscriptionReference,
      { invoice_now: false, prorate: false, cancellation_details: { comment: "Desistimiento dentro de los 14 días" } },
      { idempotencyKey: `zaltyko-saas-withdrawal-cancel-${contract.subscriptionReference}` }
    );
  }
  // Nothing of this contract may be charged any more: neither an invoice still
  // to be paid, nor the part of a site opened or closed these days, which waits
  // for the next invoice. The club keeps its customer: a later contract has its own.
  const unpaid = await stripe.invoices.list({ subscription: contract.subscriptionReference, status: "open", limit: 100 });
  for (const invoice of unpaid.data) await stripe.invoices.voidInvoice(invoice.id!);
  const pending = await stripe.invoiceItems.list({ customer: contract.customerReference, pending: true, limit: 100 });
  for (const item of pending.data) {
    const owner = item.parent?.subscription_details?.subscription;
    if (owner === contract.subscriptionReference) await stripe.invoiceItems.del(item.id);
  }
}

/** What is still to be given back of what is due. Somebody may have done it by hand in Stripe. */
async function refundInStripe(
  stripe: Stripe,
  { subscriptionReference }: Withdrawal,
  paymentIntent: string | null,
  dueCents: number
): Promise<{ cents: number; reference: string | null }> {
  if (dueCents === 0 || !paymentIntent) return { cents: 0, reference: null };
  const earlier = await stripe.refunds.list({ payment_intent: paymentIntent, limit: 100 });
  const made = earlier.data.filter((refund) => !lost(refund));
  const madeCents = made.reduce((total, refund) => total + refund.amount, 0);
  if (madeCents >= dueCents) return { cents: madeCents, reference: made[0].id };
  const refund = await stripe.refunds.create(
    {
      payment_intent: paymentIntent,
      amount: dueCents - madeCents,
      reason: "requested_by_customer",
      metadata: { zaltyko_withdrawal: subscriptionReference },
    },
    // One that failed is not repeated with its own key: Stripe would answer the same.
    { idempotencyKey: `zaltyko-saas-withdrawal-refund-${subscriptionReference}-${earlier.data.length}` }
  );
  if (lost(refund)) throw new Error(`refund_${refund.status}`);
  return { cents: dueCents, reference: refund.id };
}

function lost(refund: Stripe.Refund): boolean {
  return refund.status === "failed" || refund.status === "canceled";
}
