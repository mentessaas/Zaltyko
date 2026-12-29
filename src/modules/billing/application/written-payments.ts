import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { extraJoin, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { directoryAccess, displayName, inSites } from "@/modules/owner-directory/application/access";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import { appendAuditEntry, appendOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

/**
 * Payments that somebody of the club wrote down by hand, to see them and to
 * take back one that was a mistake. What was charged by card or bank is not
 * here: that money moved, and giving it back is a refund.
 */
const ROLES = ["owner", "admin"] as const;
const SHOWN = 24;

export interface WrittenPayment {
  paymentId: string;
  cents: number;
  currency: string;
  method: "cash" | "bank_transfer" | "card_terminal" | "other";
  receivedAt: string;
  /** What it paid: the name of the thing, or the month of the fee. */
  of: Array<{ athleteName: string | null; name: string | null; month: string }>;
}

/** The last ones of a family. */
export async function listWrittenPayments(scope: OwnerScope, familyId: string): Promise<WrittenPayment[]> {
  const access = directoryAccess(scope);
  if (!access.canSeeMoney) throw new OperationalError("FORBIDDEN", "Solo la propiedad o la administración pueden ver los pagos", 403);
  const there = await isExtraChargesInstalled();
  const { rows } = await db.execute(sql`
    select payment.id::text as "paymentId", payment.amount_cents::float8 as cents, payment.currency, payment.manual_method::text as method,
      payment.received_at as "receivedAt",
      jsonb_agg(jsonb_build_object('athleteName', ${displayName(sql.raw("person"))}, 'name', extra.name, 'month', charge.service_period_start::text)
        order by charge.service_period_start, charge.id) as "of"
    from zaltyko.payments as payment
    join zaltyko.payment_allocations as allocation on allocation.organization_id = payment.organization_id and allocation.payment_id = payment.id
    join zaltyko.charges as charge on charge.organization_id = allocation.organization_id and charge.id = allocation.charge_id
    left join zaltyko.invoice_lines as line on line.organization_id = charge.organization_id and line.id = charge.invoice_line_id
    left join zaltyko.enrollments as enrollment on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
    ${extraJoin(there, sql`line`)}
    left join zaltyko.athletes as athlete on athlete.organization_id = charge.organization_id
      and athlete.id = coalesce(line.athlete_id, enrollment.athlete_id, extra.athlete_id)
    left join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where payment.organization_id = ${access.organizationId}::uuid and payment.family_id = ${familyId}::uuid
      and payment.source = 'manual' and payment.status = 'succeeded' and ${inSites(access, sql`payment.location_id`)}
    group by payment.id
    order by payment.received_at desc, payment.created_at desc, payment.id
    limit ${SHOWN}
  `);
  return (rows as unknown as WrittenPayment[]).map((one) => ({ ...one, cents: Number(one.cents), receivedAt: new Date(one.receivedAt).toISOString() }));
}

const undoSchema = z.object({ organizationId: z.guid(), paymentId: z.guid(), actor: operationalActorSchema });

export interface UndonePayment {
  cents: number;
  currency: string;
  replayed: boolean;
}

/**
 * As if it had not been written: what it paid is owed again. The payment stays
 * as failed and the audit keeps what it was and who took it back. Asked twice,
 * the second time finds it done.
 */
export async function undoWrittenPayment(command: z.input<typeof undoSchema>): Promise<UndonePayment> {
  const { organizationId, paymentId, actor } = undoSchema.parse(command);
  const org = sql`${organizationId}::uuid`;
  const key = `payment-undo:${paymentId.toLowerCase()}`;
  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, key);
    const payment = (
      await tx.execute(sql`
        select id::text, location_id::text as "locationId", source::text, status::text, amount_cents::float8 as cents, currency,
          manual_method::text as method, received_at as "receivedAt"
        from zaltyko.payments where organization_id = ${org} and id = ${paymentId}::uuid for update
      `)
    ).rows[0] as
      | { id: string; locationId: string | null; source: string; status: string; cents: number; currency: string; method: string; receivedAt: string | Date }
      | undefined;
    const notFound = () => new OperationalError("NOT_FOUND", "No encontramos ese pago.", 404);
    if (!payment?.locationId) throw notFound();
    await assertOperationalAccess(tx, { organizationId, locationId: payment.locationId, actor, intent: "write", allowedRoles: ROLES }).catch((error: unknown) => {
      // One of a site she does not manage answers as one that does not exist.
      throw error instanceof OperationalError && error.code === "LOCATION_SCOPE_DENIED" ? notFound() : error;
    });
    const cents = Number(payment.cents);
    if (payment.source !== "manual") {
      throw new OperationalError("INVALID_STATE_TRANSITION", "Este pago no se apuntó a mano: para devolverlo hay que hacer una devolución.", 409);
    }
    if (payment.status === "failed") return { cents, currency: payment.currency, replayed: true };
    const refunded = await tx.execute(sql`select 1 from zaltyko.refunds where organization_id = ${org} and payment_id = ${paymentId}::uuid limit 1`);
    if (payment.status !== "succeeded" || refunded.rows.length) {
      throw new OperationalError("INVALID_STATE_TRANSITION", "Este pago tiene una devolución y no se puede quitar.", 409);
    }

    const paid = (
      await tx.execute(sql`
        select charge.id::text, charge.invoice_id::text as "invoiceId", charge.status::text
        from zaltyko.charges as charge
        where charge.organization_id = ${org} and charge.id in (
          select charge_id from zaltyko.payment_allocations where organization_id = ${org} and payment_id = ${paymentId}::uuid)
        order by charge.id for update
      `)
    ).rows as Array<{ id: string; invoiceId: string; status: string }>;
    if (paid.some(({ status }) => status === "void")) {
      throw new OperationalError("INVALID_STATE_TRANSITION", "Lo que pagó ya no está. Escríbenos a hola@zaltyko.com y lo miramos.", 409);
    }
    const allocations = (
      await tx.execute(sql`
        delete from zaltyko.payment_allocations where organization_id = ${org} and payment_id = ${paymentId}::uuid
        returning charge_id::text as "chargeId", amount_cents::float8 as cents
      `)
    ).rows;
    await tx.execute(sql`
      update zaltyko.payments set status = 'failed', version = version + 1, updated_at = clock_timestamp()
      where organization_id = ${org} and id = ${paymentId}::uuid
    `);
    for (const { id } of paid) await settleCharge(tx, organizationId, id);
    for (const id of [...new Set(paid.map(({ invoiceId }) => invoiceId))].sort()) await settleInvoice(tx, organizationId, id);

    const before = { method: payment.method, amountCents: cents, currency: payment.currency, receivedAt: new Date(payment.receivedAt).toISOString(), allocations };
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: payment.locationId,
      eventName: "payment.manual_undone",
      aggregateType: "payment",
      aggregateId: payment.id,
      idempotencyKey: key,
      payload: { paymentId: payment.id, ...before },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId: payment.locationId,
      actorUserId: actor.userId,
      action: "payment.manual_undone",
      targetType: "payment",
      targetId: payment.id,
      idempotencyKey: key,
      before,
      after: { status: "failed" },
    });
    return { cents, currency: payment.currency, replayed: false };
  });
}

/** What is left paid says how it is: the same rule as when a payment comes in (ledger-service, applyPaymentAllocation). */
async function settleCharge(tx: TransactionClient, organizationId: string, chargeId: string): Promise<void> {
  await tx.execute(sql`
    update zaltyko.charges as charge
    set status = case when paid.cents = 0 then 'due' when paid.cents < charge.amount_cents then 'partially_paid' else 'paid' end::zaltyko.charge_status,
      version = charge.version + 1, updated_at = clock_timestamp()
    from (select coalesce(sum(amount_cents), 0) as cents from zaltyko.payment_allocations
      where organization_id = ${organizationId}::uuid and charge_id = ${chargeId}::uuid) as paid
    where charge.organization_id = ${organizationId}::uuid and charge.id = ${chargeId}::uuid
  `);
}

async function settleInvoice(tx: TransactionClient, organizationId: string, invoiceId: string): Promise<void> {
  await tx.execute(sql`
    update zaltyko.invoices as invoice
    set status = case when state.all_paid then 'paid' when state.any_paid then 'partially_paid' else 'issued' end::zaltyko.invoice_status,
      version = invoice.version + 1, updated_at = clock_timestamp()
    from (select bool_and(status = 'paid') as all_paid, bool_or(status in ('paid', 'partially_paid')) as any_paid from zaltyko.charges
      where organization_id = ${organizationId}::uuid and invoice_id = ${invoiceId}::uuid and status <> 'void') as state
    where invoice.organization_id = ${organizationId}::uuid and invoice.id = ${invoiceId}::uuid
  `);
}
