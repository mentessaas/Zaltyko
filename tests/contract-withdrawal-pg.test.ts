/**
 * Leaving the contract within 14 days, on a disposable PostgreSQL with the real
 * triggers of the plan. Stripe and the mail are not real: what is checked is
 * what is asked of them, and what the club keeps when they fail.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ stripe: {} as Record<string, Record<string, ReturnType<typeof vi.fn>>>, send: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: mocks.send }));
vi.mock("@/modules/saas-billing/application/saas-billing-config", () => ({
  getSaasStripeConfig: () => ({ environment: "test", providerAccountReference: "acct_ciwithdrawal" }),
  createSaasStripeClient: () => mocks.stripe,
}));

import { db } from "@/db";
import {
  getOwnerContractWithdrawal,
  withdrawOwnerContract,
} from "@/modules/saas-billing/application/contract-withdrawal-service";
import { resolveEffectiveOrganizationEntitlement } from "@/modules/saas-billing/application/entitlement-service";

import { disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const DAY = 86_400_000;
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

describe.skipIf(!disposablePgEnabled)("leaving the contract within 14 days", () => {
  /** A club that contracted some days ago, and that maybe changed its period later. */
  async function contract(daysAgo: number, options: { periodDaysAgo?: number } = {}) {
    const { organizationId, owner, member } = await seedAcademy("PRUEBA DESISTIR");
    const short = organizationId.replace(/-/g, "").slice(0, 12);
    const customer = `cus_ciw${short}`;
    const subscription = `sub_ciw${short}`;
    const bought = new Date(Date.now() - daysAgo * DAY - 3_600_000);
    const start = options.periodDaysAgo === undefined ? bought : new Date(Date.now() - options.periodDaysAgo * DAY - 3_600_000);
    const end = new Date(start.getTime() + 30 * DAY);
    const customerId = randomUUID();
    const subscriptionId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.organization_saas_customers (id, organization_id, environment, provider_account_reference,
        customer_reference, status, creation_idempotency_key, creation_request_hash)
      values (${customerId}::uuid, ${organizationId}::uuid, 'test', 'acct_ciwithdrawal', ${customer}, 'ready',
        ${`ci-withdrawal-${organizationId}`}, ${"a".repeat(64)})`);
    await db.execute(sql`
      insert into zaltyko.organization_saas_checkout_operations (organization_id, requested_by_member_id, customer_id,
        environment, provider_account_reference, plan_code, billing_interval, idempotency_key, request_hash,
        stripe_idempotency_key, status, checkout_session_reference, session_expires_at, created_at, completed_at)
      values (${organizationId}::uuid, ${owner.memberId}::uuid, ${customerId}::uuid, 'test', 'acct_ciwithdrawal', 'starter',
        'month', ${`ci-op-${organizationId}`}, ${"b".repeat(64)}, ${`ci-stripe-${organizationId}`}, 'completed',
        ${`cs_ciw${short}`}, now(), ${bought.toISOString()}::timestamptz, ${bought.toISOString()}::timestamptz)`);
    await db.execute(sql`
      insert into zaltyko.organization_saas_subscriptions (id, organization_id, environment, provider_account_reference,
        customer_reference, subscription_reference, price_reference, plan_code, provider_status, billing_interval,
        current_period_started_at, current_period_ends_at, last_synced_at)
      values (${subscriptionId}::uuid, ${organizationId}::uuid, 'test', 'acct_ciwithdrawal', ${customer}, ${subscription},
        'price_ciw', 'starter', 'active', 'month', ${start.toISOString()}::timestamptz, ${end.toISOString()}::timestamptz, now())`);
    await db.execute(sql`
      update zaltyko.organization_entitlements set plan_code = 'starter', source = 'stripe_subscription',
        source_reference = 'stripe-invoice:in_ciw', subscription_id = ${subscriptionId}::uuid,
        effective_from = ${start.toISOString()}::timestamptz, effective_until = ${end.toISOString()}::timestamptz
      where organization_id = ${organizationId}::uuid`);
    mocks.stripe.invoices.list.mockResolvedValue({ data: [invoice(start, end)] });
    return { organizationId, userId: owner.userId, customer, subscription, member, bought };
  }

  function invoice(start: Date, end: Date, changes: Record<string, unknown> = {}) {
    return {
      status: "paid",
      billing_reason: "subscription_create",
      amount_paid: 3000,
      lines: { data: [{ period: { start: seconds(start), end: seconds(end) } }] },
      payments: { data: [{ status: "paid", amount_paid: 3000, payment: { type: "payment_intent", payment_intent: "pi_ciw" } }] },
      ...changes,
    };
  }

  const plan = (organizationId: string) =>
    db.transaction(async (tx) => (await resolveEffectiveOrganizationEntitlement(tx, organizationId)).planCode);
  const records = async (organizationId: string) =>
    (await db.execute(sql`select action, metadata from zaltyko.audit_log where organization_id = ${organizationId}::uuid
      and target_type = 'saas_subscription' order by created_at, action`)).rows as { action: string; metadata: Record<string, unknown> }[];
  const mails = () => mocks.send.mock.calls.map(([mail]) => mail as { to: string; subject: string; text: string; dedupeKey: string });

  beforeEach(() => {
    mocks.send.mockReset().mockResolvedValue(true);
    mocks.stripe.invoices = { list: vi.fn() };
    mocks.stripe.subscriptions = { retrieve: vi.fn().mockResolvedValue({ status: "active" }), cancel: vi.fn().mockResolvedValue({}) };
    mocks.stripe.invoiceItems = { list: vi.fn().mockResolvedValue({ data: [] }), del: vi.fn().mockResolvedValue({}) };
    mocks.stripe.refunds = { create: vi.fn().mockResolvedValue({ id: "re_ciw", status: "succeeded" }) };
  });

  it("says until when, who and how much before anything is pressed", async () => {
    const club = await contract(5);
    const shown = await getOwnerContractWithdrawal(club);

    expect(shown).toMatchObject({
      status: "available",
      billingInterval: "month",
      contractedAt: club.bought.toISOString(),
      declarant: { email: `ci-gc-${club.userId}@example.invalid` },
      refund: { paidCents: 3000, usedDays: 5, totalDays: 30, refundCents: 2500 },
    });
    expect(await records(club.organizationId)).toEqual([]);
    expect(await plan(club.organizationId)).toBe("starter");
  });

  it("writes it down, goes back to Gratis, cancels, gives the money back and sends both mails", async () => {
    const club = await contract(5);
    mocks.stripe.invoiceItems.list.mockResolvedValue({ data: [{ id: "ii_site" }] });
    const at = new Date();

    expect(await withdrawOwnerContract({ ...club, at })).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: 2500 });

    expect(await plan(club.organizationId)).toBe("free");
    expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledWith(
      club.subscription,
      expect.objectContaining({ invoice_now: false, prorate: false }),
      { idempotencyKey: `zaltyko-saas-withdrawal-cancel-${club.subscription}` }
    );
    expect(mocks.stripe.invoiceItems.list).toHaveBeenCalledWith(expect.objectContaining({ customer: club.customer, pending: true }));
    expect(mocks.stripe.invoiceItems.del).toHaveBeenCalledWith("ii_site");
    expect(mocks.stripe.refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: "pi_ciw", amount: 2500 }),
      { idempotencyKey: `zaltyko-saas-withdrawal-refund-${club.subscription}` }
    );
    const [asked, settled] = await records(club.organizationId);
    expect(asked).toMatchObject({ action: "saas_contract.withdrawn", metadata: { receivedAt: at.toISOString(), statement: expect.stringContaining("Desisto del contrato del plan Club") } });
    expect(JSON.stringify(asked)).not.toContain("@");
    expect(settled).toMatchObject({ action: "saas_contract.withdrawal_settled", metadata: { refundCents: 2500, refundReference: "re_ciw" } });
    const [receipt, alert] = mails();
    expect(receipt).toMatchObject({ to: `ci-gc-${club.userId}@example.invalid`, subject: "[Modo prueba] Hemos recibido tu desistimiento" });
    expect(receipt.text).toContain(String(asked.metadata.statement));
    expect(receipt.text).toMatch(/25,00\s€: pagaste 30,00\s€ y has usado 5 de 30 días/);
    expect(receipt.text).toMatch(/a las \d{1,2}:\d{2}:\d{2} \(hora de Madrid\)/);
    expect(alert.to).toBe("hola@zaltyko.com");
    expect(alert.text).toContain("Stripe ya ha cancelado la suscripción");
  });

  it("does nothing twice", async () => {
    const club = await contract(2);
    const once = await withdrawOwnerContract(club);
    expect(await withdrawOwnerContract(club)).toEqual(once);
    expect(await getOwnerContractWithdrawal(club)).toEqual(once);
    expect(mocks.stripe.refunds.create).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });

  it("two presses at once are one", async () => {
    const club = await contract(2);
    const answers = await Promise.all([withdrawOwnerContract(club), withdrawOwnerContract(club)]);
    expect(answers.map((answer) => answer.status)).toEqual(["received", "received"]);
    expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledTimes(1);
    expect(mocks.stripe.refunds.create).toHaveBeenCalledTimes(1);
    expect(await records(club.organizationId)).toHaveLength(2);
  });

  it("stands when Stripe does not answer: the club gets its receipt and Zaltyko a task", async () => {
    const club = await contract(3);
    mocks.stripe.subscriptions.retrieve.mockRejectedValue(new Error("stripe is down"));
    const at = new Date();

    expect(await withdrawOwnerContract({ ...club, at })).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: null });
    expect(await plan(club.organizationId)).toBe("free");
    expect((await records(club.organizationId)).map((row) => row.action)).toEqual(["saas_contract.withdrawn"]);
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
    const [receipt, alert] = mails();
    expect(receipt.text).toMatch(/Te devolvemos 27,00\s€/);
    expect(alert.text).toContain(club.subscription);
    expect(alert.text).toMatch(/Devuelve 27,00\s€ antes del/);

    // Later, with Stripe back, the same press finishes it, by the day it was asked.
    mocks.stripe.subscriptions.retrieve.mockResolvedValue({ status: "canceled" });
    expect(await withdrawOwnerContract({ ...club, at: new Date(at.getTime() + 3 * DAY) })).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: 2700 });
    expect(mocks.stripe.subscriptions.cancel).not.toHaveBeenCalled();
  });

  it("leaves the amount to a person when there is more than one invoice", async () => {
    const club = await contract(8, { periodDaysAgo: 2 });
    const start = new Date(Date.now() - 2 * DAY);
    const twice = invoice(start, new Date(start.getTime() + 30 * DAY));
    mocks.stripe.invoices.list.mockResolvedValue({ data: [twice, twice] });

    expect(await getOwnerContractWithdrawal(club)).toMatchObject({ status: "available", contractedAt: club.bought.toISOString(), refund: null });
    expect(await withdrawOwnerContract(club)).toMatchObject({ status: "received", refundCents: null });
    expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledTimes(1);
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
    expect(mails()[0].text).toContain("lo que pagaste menos los días usados");
  });

  it("a paid contract with nothing charged gives nothing back", async () => {
    const club = await contract(1);
    const start = new Date(Date.now() - DAY);
    mocks.stripe.invoices.list.mockResolvedValue({ data: [invoice(start, new Date(start.getTime() + 30 * DAY), { amount_paid: 0, payments: { data: [] } })] });
    expect(await withdrawOwnerContract(club)).toMatchObject({ refundCents: 0 });
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
  });

  it("is over after the term, and does not exist without a contract", async () => {
    const late = await contract(20);
    expect(await getOwnerContractWithdrawal(late)).toBeNull();
    await expect(withdrawOwnerContract(late)).rejects.toMatchObject({ status: 409 });
    expect(await plan(late.organizationId)).toBe("starter");

    const { organizationId, owner } = await seedAcademy("PRUEBA GRATIS");
    expect(await getOwnerContractWithdrawal({ organizationId, userId: owner.userId })).toBeNull();
    await expect(withdrawOwnerContract({ organizationId, userId: owner.userId })).rejects.toMatchObject({ status: 409 });
    expect(mocks.stripe.subscriptions.cancel).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("belongs to the direction of that club", async () => {
    const club = await contract(1);
    const admin = await club.member("admin");
    const other = await seedAcademy("PRUEBA OTRO CLUB");
    await expect(withdrawOwnerContract({ ...club, userId: admin.userId })).rejects.toMatchObject({ status: 403 });
    await expect(withdrawOwnerContract({ ...club, userId: other.owner.userId })).rejects.toMatchObject({ status: 404 });
    expect(await plan(club.organizationId)).toBe("starter");
  });

  it("does not end twice in the plan's history", async () => {
    const club = await contract(1);
    await withdrawOwnerContract(club);
    const { rows } = await db.execute(sql`select source_reference from zaltyko.organization_entitlement_changes
      where organization_id = ${club.organizationId}::uuid order by revision`);
    expect(rows.map((row) => row.source_reference).slice(-2)).toEqual(["stripe-invoice:in_ciw", `contract-withdrawal:${club.subscription}`]);
  });
});
