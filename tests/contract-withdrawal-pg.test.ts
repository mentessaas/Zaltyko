/**
 * Leaving the contract within 14 days, on a disposable PostgreSQL with the real
 * triggers of the plan. Stripe and the mail are not real: what is checked is
 * what is asked of them, and what the club keeps when they fail.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ stripe: {} as Record<string, Record<string, ReturnType<typeof vi.fn>>>, send: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/brevo", () => ({ sendEmail: mocks.send }));
vi.mock("@/modules/saas-billing/application/saas-billing-config", () => ({
  getSaasStripeConfig: () => ({ environment: "test", providerAccountReference: "acct_ciwithdrawal" }),
  createSaasStripeClient: () => mocks.stripe,
}));

import { db } from "@/db";
import {
  finishPendingWithdrawals,
  getOwnerContractWithdrawal,
  withdrawOwnerContract,
} from "@/modules/saas-billing/application/contract-withdrawal-service";
import { resolveEffectiveOrganizationEntitlement } from "@/modules/saas-billing/application/entitlement-service";
import type { SaasStripeConfig } from "@/modules/saas-billing/application/saas-billing-config";
import { processSaasBillingWebhook } from "@/modules/saas-billing/application/webhook-service";

import { disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const DAY = 86_400_000;
const MINUTE = 60_000;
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
    const operationId = randomUUID();
    const subscriptionId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.organization_saas_customers (id, organization_id, environment, provider_account_reference,
        customer_reference, status, creation_idempotency_key, creation_request_hash)
      values (${customerId}::uuid, ${organizationId}::uuid, 'test', 'acct_ciwithdrawal', ${customer}, 'ready',
        ${`ci-withdrawal-${organizationId}`}, ${"a".repeat(64)})`);
    await db.execute(sql`
      insert into zaltyko.organization_saas_checkout_operations (id, organization_id, requested_by_member_id, customer_id,
        environment, provider_account_reference, plan_code, billing_interval, idempotency_key, request_hash,
        stripe_idempotency_key, status, checkout_session_reference, session_expires_at, created_at, completed_at)
      values (${operationId}::uuid, ${organizationId}::uuid, ${owner.memberId}::uuid, ${customerId}::uuid, 'test', 'acct_ciwithdrawal', 'starter',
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
    billed(invoice(start, end));
    return { organizationId, userId: owner.userId, customer, subscription, member, bought, operationId, start, end };
  }

  /** Stripe is asked for all of them and for the ones still to be paid. */
  function billed(...invoices: Record<string, unknown>[]) {
    mocks.stripe.invoices.list.mockImplementation(async ({ status }: { status?: string }) => ({
      data: invoices.filter((one) => !status || one.status === status),
    }));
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
  const mails = () => mocks.send.mock.calls.map(([mail]) => mail as { to: string; subject: string; text: string });
  const receipts = () => mails().filter((mail) => mail.subject.endsWith("Hemos recibido tu desistimiento"));
  const alerts = () => mails().filter((mail) => mail.subject.endsWith("ha desistido del contrato"));

  beforeEach(() => {
    mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
    mocks.stripe.invoices = { list: vi.fn(), voidInvoice: vi.fn().mockResolvedValue({}) };
    mocks.stripe.subscriptions = { retrieve: vi.fn().mockResolvedValue({ status: "active" }), cancel: vi.fn().mockResolvedValue({}) };
    mocks.stripe.invoiceItems = { list: vi.fn().mockResolvedValue({ data: [] }), del: vi.fn().mockResolvedValue({}) };
    mocks.stripe.refunds = { list: vi.fn().mockResolvedValue({ data: [] }), create: vi.fn().mockResolvedValue({ id: "re_ciw", status: "succeeded" }) };
  });

  afterEach(() => vi.useRealTimers());

  // The webhook reads a column of a candidate that this database may not have yet.
  const column = sql`extra_location_quantity`;
  let lent = false;
  beforeAll(async () => {
    const { rows } = await db.execute(sql`select 1 from information_schema.columns where table_schema = 'zaltyko'
      and table_name = 'organization_saas_checkout_operations' and column_name = 'extra_location_quantity'`);
    if (rows.length > 0) return;
    await db.execute(sql`alter table zaltyko.organization_saas_checkout_operations add column ${column} integer not null default 0`);
    lent = true;
  });
  afterAll(async () => {
    if (lent) await db.execute(sql`alter table zaltyko.organization_saas_checkout_operations drop column ${column}`);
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
    const item = (id: string, subscription: string) => ({ id, parent: { subscription_details: { subscription } } });
    mocks.stripe.invoiceItems.list.mockResolvedValue({ data: [item("ii_site", club.subscription), item("ii_later_contract", "sub_later")] });
    const at = new Date();

    expect(await withdrawOwnerContract({ ...club, at })).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: 2500 });

    expect(await plan(club.organizationId)).toBe("free");
    expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledWith(
      club.subscription,
      expect.objectContaining({ invoice_now: false, prorate: false }),
      { idempotencyKey: `zaltyko-saas-withdrawal-cancel-${club.subscription}` }
    );
    expect(mocks.stripe.invoiceItems.list).toHaveBeenCalledWith(expect.objectContaining({ customer: club.customer, pending: true }));
    expect(mocks.stripe.invoiceItems.del).toHaveBeenCalledExactlyOnceWith("ii_site");
    expect(mocks.stripe.refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: "pi_ciw", amount: 2500 }),
      { idempotencyKey: `zaltyko-saas-withdrawal-refund-${club.subscription}-0` }
    );
    const [asked, settled] = await records(club.organizationId);
    expect(asked).toMatchObject({ action: "saas_contract.withdrawn", metadata: { receivedAt: at.toISOString(), statement: expect.stringContaining("Desisto del contrato del plan Club") } });
    expect(JSON.stringify(asked)).not.toContain("@");
    expect(settled).toMatchObject({ action: "saas_contract.withdrawal_settled", metadata: { refundCents: 2500, refundReference: "re_ciw" } });
    const [receipt] = receipts();
    const [alert] = alerts();
    expect(receipt).toMatchObject({ to: `ci-gc-${club.userId}@example.invalid`, subject: "[Modo prueba] Hemos recibido tu desistimiento" });
    expect(receipt.text).toContain(String(asked.metadata.statement));
    expect(receipt.text).toMatch(/25,00\s€: pagaste 30,00\s€ y has usado 5 de 30 días/);
    expect(receipt.text).toMatch(/a las \d{1,2}:\d{2}:\d{2} \(hora de Madrid\)/);
    expect(alert.to).toBe("hola@zaltyko.com");
    expect(alert.text).toMatch(/Stripe ya ha cancelado la suscripción\. Devuelto: 25,00\s€/);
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

  it("stands when Stripe does not answer, and the daily round finishes it by the day it was asked", async () => {
    const club = await contract(3);
    mocks.stripe.subscriptions.retrieve.mockRejectedValue(new Error("stripe is down"));
    const at = new Date(Date.now() - 3 * MINUTE);

    expect(await withdrawOwnerContract({ ...club, at })).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: null });
    expect(await plan(club.organizationId)).toBe("free");
    expect((await records(club.organizationId)).map((row) => row.action)).toEqual(["saas_contract.withdrawn"]);
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
    expect(receipts()[0].text).toMatch(/Te devolvemos 27,00\s€/);
    expect(alerts()[0].text).toContain("Stripe no ha contestado");
    expect(alerts()[0].text).toMatch(new RegExp(`${club.subscription}, cancélala sin prorrateo y devuelve 27,00\\s€`));

    mocks.stripe.subscriptions.retrieve.mockResolvedValue({ status: "canceled" });
    await finishPendingWithdrawals();
    expect(await getOwnerContractWithdrawal(club)).toEqual({ status: "received", receivedAt: at.toISOString(), refundCents: 2700 });
    expect(mocks.stripe.subscriptions.cancel).not.toHaveBeenCalled();
    expect(mocks.stripe.refunds.create.mock.calls.filter(([refund]) => refund.metadata.zaltyko_withdrawal === club.subscription)).toHaveLength(1);
    const mine = (mail: { text: string; to: string }) => mail.text.includes(club.subscription) || mail.to.includes(club.userId);
    expect(receipts().filter(mine)).toHaveLength(1);
    expect(alerts().at(-1)!.text).toContain("Stripe ya ha cancelado la suscripción. Devuelto: 27,00");

    mocks.stripe.refunds.create.mockClear();
    await finishPendingWithdrawals();
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
  });

  it.each([
    ["all of it was already given back", [{ id: "re_before", status: "succeeded", amount: 2700 }], null, 2700],
    ["by hand, and more than was due", [{ id: "re_by_hand", status: "pending", amount: 3000 }], null, 3000],
    ["a part, so the rest is", [{ id: "re_part", status: "succeeded", amount: 500 }], 2200, 2700],
    ["one that failed does not count", [{ id: "re_failed", status: "failed", amount: 2700 }], 2700, 2700],
  ])("looks at what Stripe has given back: %s", async (_name, earlier, asked, refundCents) => {
    const club = await contract(3);
    mocks.stripe.refunds.list.mockResolvedValue({ data: earlier });
    expect(await withdrawOwnerContract(club)).toMatchObject({ refundCents });
    if (asked === null) expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
    else expect(mocks.stripe.refunds.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ amount: asked }), { idempotencyKey: expect.stringMatching(/-1$/) });
  });

  it("sends the receipt the next day when the mail was down", async () => {
    const club = await contract(3);
    mocks.send.mockRejectedValue(new Error("BREVO_API_ERROR:500"));
    expect(await withdrawOwnerContract({ ...club, at: new Date(Date.now() - 3 * MINUTE) })).toMatchObject({ refundCents: 2700 });

    mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY });
    await finishPendingWithdrawals();
    const mine = () => receipts().filter((mail) => mail.to.includes(club.userId));
    const told = () => alerts().filter((mail) => (mail as unknown as { replyTo: string }).replyTo.includes(club.userId));
    expect(mine()).toHaveLength(1);
    // Whoever runs Zaltyko had not heard of it either.
    expect(told()).toHaveLength(1);
    expect(told()[0].text).toMatch(/Devuelto: 27,00\s€/);
    expect(told()[0].text).not.toContain("justificante");
    await finishPendingWithdrawals();
    expect(mine()).toHaveLength(1);
    expect(told()).toHaveLength(1);
    expect(mocks.stripe.refunds.create).toHaveBeenCalledTimes(1);
  });

  it("a payment that Stripe announces late does not give the plan back", async () => {
    const club = await contract(3);
    const price = { id: "price_ciw", currency: "eur", type: "recurring", unit_amount: 2397, livemode: false, active: true, recurring: { interval: "month", interval_count: 1 } };
    const metadata = { zaltyko_saas: "true", environment: "test", provider_account_reference: "acct_ciwithdrawal", organization_id: club.organizationId, organization_saas_checkout_operation_id: club.operationId };
    const later = new Date(club.end.getTime() + 30 * DAY);
    mocks.stripe.invoices.retrieve = vi.fn().mockResolvedValue({
      id: "in_ciwlate", status: "paid", currency: "eur", livemode: false, customer: club.customer, subscription: club.subscription, metadata: {},
      lines: { data: [{ price, period: { start: seconds(club.start), end: seconds(later) } }] },
    });
    const announce = () => {
      const id = `evt_ciw${randomUUID()}`;
      return processSaasBillingWebhook({
        event: { id, type: "invoice.paid", created: seconds(new Date()), livemode: false, data: { object: { id: "in_ciwlate", object: "invoice" } } } as unknown as Stripe.Event,
        rawBody: id,
        config: { environment: "test", providerAccountReference: "acct_ciwithdrawal", prices: { starter: { month: "price_ciw", year: null }, growth: { month: null, year: null } }, legacyPrices: { starter: { month: null, year: null } }, locationPrices: { month: "price_a", year: "price_b" } } as unknown as SaasStripeConfig,
      });
    };
    mocks.stripe.subscriptions.retrieve.mockResolvedValue({ id: club.subscription, customer: club.customer, livemode: false, status: "canceled", metadata, items: { data: [{ price, quantity: 1 }] } });

    await withdrawOwnerContract(club);
    expect(await announce()).toMatchObject({ ignored: true });
    expect(await plan(club.organizationId)).toBe("free");
  });

  it("leaves the amount to a person when there is more than one invoice", async () => {
    const club = await contract(8, { periodDaysAgo: 2 });
    const start = new Date(Date.now() - 2 * DAY);
    const twice = invoice(start, new Date(start.getTime() + 30 * DAY));
    billed(twice, twice);

    expect(await getOwnerContractWithdrawal(club)).toMatchObject({ status: "available", contractedAt: club.bought.toISOString(), refund: null });
    expect(await withdrawOwnerContract(club)).toMatchObject({ status: "received", refundCents: null });
    expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledTimes(1);
    expect(mocks.stripe.refunds.create).not.toHaveBeenCalled();
    expect(receipts()[0].text).toContain("lo que pagaste menos los días usados");
    expect(alerts()[0].text).toContain("hay que calcularlo a mano");
    // It is in somebody's hands: the round does not insist.
    expect((await records(club.organizationId)).at(-1)).toMatchObject({ action: "saas_contract.withdrawal_settled", metadata: { refundCents: null } });
  });

  it("an invoice still to be charged is voided, and the amount is for a person", async () => {
    const club = await contract(2);
    const one = invoice(club.start, club.end);
    billed({ ...one, status: "void" }, one);
    expect(await getOwnerContractWithdrawal(club)).toMatchObject({ refund: { refundCents: 2800 } });
    billed({ ...one, id: "in_open", status: "open" }, one);
    expect(await getOwnerContractWithdrawal(club)).toMatchObject({ refund: null });
    expect(await withdrawOwnerContract(club)).toMatchObject({ refundCents: null });
    expect(mocks.stripe.invoices.voidInvoice).toHaveBeenCalledExactlyOnceWith("in_open");
  });

  it("a paid contract with nothing charged gives nothing back", async () => {
    const club = await contract(1);
    const start = new Date(Date.now() - DAY);
    billed(invoice(start, new Date(start.getTime() + 30 * DAY), { amount_paid: 0, payments: { data: [] } }));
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
