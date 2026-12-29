import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { recordManualPaymentForCharge } from "@/modules/billing/application/ledger-service";
import { listWrittenPayments, undoWrittenPayment } from "@/modules/billing/application/written-payments";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getMonthFees, listPaidFees } from "@/modules/owner-directory/application/club-fees";
import { listPendingFees } from "@/modules/owner-directory/application/pending-fees";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { charge, family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("taking back a payment written by mistake, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  let vidal: Awaited<ReturnType<typeof family>>;

  beforeAll(assertDisposablePostgres);
  beforeEach(async () => {
    club = await seedAcademy(`UNDO ${randomUUID().slice(0, 6)}`, 2);
    const alma = await club.athlete("Alma");
    vidal = await family(club, [alma], { name: "Pilar", email: `ci-undo-${randomUUID()}@example.invalid`, phone: "+34600000000" });
    await charge(club, { family: vidal, athleteId: alma, reference: `U-${randomUUID().slice(0, 6)}`, cents: 4500, dueOn: addDays(club.today, 5), period: `${club.today.slice(0, 7)}-01` });
  });
  const chargeId = async () =>
    String((await db.execute(sql`select id::text from zaltyko.charges where organization_id = ${club.organizationId}::uuid`)).rows[0]!.id);
  const pay = async (amountCents: number, key = `pay-${randomUUID()}`) =>
    (await recordManualPaymentForCharge({ organizationId: club.organizationId, chargeId: await chargeId(), amountCents, method: "cash", receivedAt: new Date().toISOString(), idempotencyKey: key, actor: club.owner })).payment.id;
  const undo = (paymentId: string, actor: Actor = club.owner, organizationId = club.organizationId) => undoWrittenPayment({ organizationId, paymentId, actor });
  const state = async () =>
    (await db.execute(sql`select charge.status::text as charge, invoice.status::text as invoice from zaltyko.charges charge join zaltyko.invoices invoice on invoice.id = charge.invoice_id
      where charge.organization_id = ${club.organizationId}::uuid`)).rows[0];
  const scope = (actor: Actor = club.owner, locationId?: string) => resolveOwnerScope({ userId: actor.userId, organizationId: club.organizationId, locationId });
  const shown = async () => (await listWrittenPayments(await scope(), vidal.familyId)).map(({ cents }) => cents);

  it("the fee is owed again, in every figure of the club", async () => {
    const id = await pay(4500);
    expect(await state()).toEqual({ charge: "paid", invoice: "paid" });
    expect(await listWrittenPayments(await scope(), vidal.familyId)).toMatchObject([{ paymentId: id, cents: 4500, currency: "EUR", method: "cash", of: [{ athleteName: expect.stringContaining("Alma"), name: null }] }]);
    expect(await undo(id)).toEqual({ cents: 4500, currency: "EUR", replayed: false });
    expect(await state()).toEqual({ charge: "due", invoice: "issued" });
    expect(await shown()).toEqual([]);
    expect((await listPendingFees(await scope(), { page: 1, pageSize: 10 })).totals).toMatchObject([{ outstandingCents: 4500 }]);
    expect((await getMonthFees(await scope())).totals).toMatchObject([{ billedCents: 4500, collectedCents: 0 }]);
    // And it can be written again, well this time.
    await pay(4000);
    expect(await state()).toEqual({ charge: "partially_paid", invoice: "partially_paid" });
  });

  it("is still found the next month, until there are new fees", async () => {
    await pay(4500);
    await db.execute(sql`update zaltyko.charges set service_period_start = service_period_start - interval '1 month', service_period_end = service_period_start - interval '1 day' where organization_id = ${club.organizationId}::uuid`);
    const paid = async () => (await listPaidFees(await scope(), { page: 1, pageSize: 10 })).items.map(({ paidCents }) => paidCents);
    expect(await paid()).toEqual([4500]);
    const noa = await club.athlete("Noa");
    const other = await family(club, [noa], { name: "Eva", email: `ci-undo-${randomUUID()}@example.invalid`, phone: "+34600000001" });
    await charge(club, { family: other, athleteId: noa, reference: `V-${randomUUID().slice(0, 6)}`, cents: 3000, paidCents: 3000, dueOn: addDays(club.today, 5), period: `${club.today.slice(0, 7)}-01` });
    expect(await paid()).toEqual([3000]);
  });

  it("takes back one of two and leaves the other", async () => {
    const [first] = [await pay(2000), await pay(2500)];
    expect(await state()).toEqual({ charge: "paid", invoice: "paid" });
    await undo(first!);
    expect([await state(), await shown()]).toEqual([{ charge: "partially_paid", invoice: "partially_paid" }, [2500]]);
  });

  it("asked twice, also at once, is done once, and the audit keeps what it was", async () => {
    const id = await pay(4500);
    const both = await Promise.all([undo(id), undo(id)]);
    expect(both.map(({ replayed }) => replayed).sort()).toEqual([false, true]);
    const { rows } = await db.execute(sql`select actor_user_id::text as actor, before from zaltyko.audit_log where organization_id = ${club.organizationId}::uuid and action = 'payment.manual_undone'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: club.owner.userId, before: { amountCents: 4500, method: "cash", allocations: [{ chargeId: await chargeId(), cents: 4500 }] } });
  });

  it("the same payment sent again after it was taken back does not come back", async () => {
    const key = `pay-${randomUUID()}`;
    await undo(await pay(4500, key));
    await expect(pay(4500, key)).rejects.toMatchObject({ status: 409 });
    expect(await state()).toEqual({ charge: "due", invoice: "issued" });
  });

  it("is for owner and admin within their sites, and never for another club", async () => {
    const id = await pay(4500);
    const [north, south] = club.locationIds;
    const other = await seedAcademy("UNDO OTHER");
    for (const [actor, status] of [[await club.member("manager"), 403], [await club.member("coach", north), 403], [await club.member("admin", south), 404], [other.owner, expect.any(Number)]] as const) {
      await expect(undo(id, actor)).rejects.toMatchObject({ status });
    }
    await expect(undo(id, other.owner, other.organizationId)).rejects.toMatchObject({ status: 404 });
    expect(await state()).toEqual({ charge: "paid", invoice: "paid" });
    await expect(listWrittenPayments(await scope(await club.member("manager")), vidal.familyId)).rejects.toMatchObject({ status: 403 });
    expect(await listWrittenPayments(await scope(await club.member("admin", south), south), vidal.familyId)).toEqual([]);
    expect(await undo(id, await club.member("admin", north))).toMatchObject({ replayed: false });
  });

  it("does not touch what was charged by card, nor one that has a refund", async () => {
    const id = await pay(4500);
    await db.execute(sql`update zaltyko.payments set status = 'partially_refunded' where id = ${id}::uuid`);
    await expect(undo(id)).rejects.toMatchObject({ status: 409 });
    await db.execute(sql`update zaltyko.payments set status = 'succeeded', source = 'provider', processor = 'stripe', environment = 'sandbox', provider_payment_id = ${`pi_${randomUUID()}`}, manual_method = null, manual_reference = null, recorded_by_user_id = null where id = ${id}::uuid`);
    await expect(undo(id)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("devolución") });
    expect(await shown()).toEqual([]);
    expect(await state()).toEqual({ charge: "paid", invoice: "paid" });
  });
});
