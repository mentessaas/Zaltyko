import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { escapeHtml } from "@/lib/email/escape-html";
import { getCommercialLaunchProfile } from "@/lib/launch/commercial-launch-profile";
import { logger } from "@/lib/logger";
import { getAtRiskAlertRecipient } from "@/modules/habitual-use/domain/flags";
import type { ContractRefund } from "../domain/contract-withdrawal";
import { formatEuroCentsExact } from "../domain/spanish-vat";
import type { SaasStripeEnvironment } from "./saas-billing-config";

const TEMPLATE = "saas-contract-withdrawal";

/** Stripe finished, or a person has to work out the amount, or Stripe did not answer. */
export type WithdrawalOutcome = "done" | "by_hand" | "failed";

export interface WithdrawalNotice {
  environment: SaasStripeEnvironment;
  /** Key of the entry in the audit log. */
  recordKey: string;
  organizationId: string;
  clubName: string;
  subscriptionReference: string;
  /** The words of the club, as they were stored. */
  statement: string;
  receivedAt: Date;
  declarant: { name: string | null; email: string | null };
  refund: ContractRefund | null;
}

const long = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });
const clock = new Intl.DateTimeFormat("es-ES", { timeStyle: "medium", timeZone: "Europe/Madrid" });
const DAY_MS = 24 * 60 * 60 * 1000;

function moment(date: Date): string {
  return `${long.format(date)}, a las ${clock.format(date)} (hora de Madrid)`;
}

function page(subject: string, paragraphs: readonly string[]) {
  return {
    subject,
    text: paragraphs.join("\n\n"),
    html: `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(subject)}</title></head>
<body style="margin: 0; padding: 32px 16px; background-color: #f1f1f7; font-family: Figtree, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;">
<div style="max-width: 600px; margin: 0 auto; padding: 32px 28px 16px; background-color: #ffffff; border-radius: 18px; color: #161a3a; font-size: 16px; line-height: 1.5;">
${paragraphs.map((line) => `<p style="margin: 0 0 16px 0;">${escapeHtml(line)}</p>`).join("\n")}
</div>
</body>
</html>`,
  };
}

/** The receipt the law asks for: what was declared, and its date and time (art. 106 bis TRLGDCU). */
export function buildWithdrawalReceipt(notice: WithdrawalNotice, supportEmail: string) {
  const { refund } = notice;
  const money = !refund
    ? "Te devolvemos lo que pagaste menos los días usados, en 14 días como máximo y por el mismo medio con el que pagaste."
    : refund.refundCents === 0
      ? "No hay nada que devolver."
      : `Te devolvemos ${formatEuroCentsExact(refund.refundCents)}: pagaste ${formatEuroCentsExact(refund.paidCents)} y has usado ${refund.usedDays} de ${refund.totalDays} días. Llega por el mismo medio con el que pagaste, en 14 días como máximo.`;
  return page(`${notice.environment === "test" ? "[Modo prueba] " : ""}Hemos recibido tu desistimiento`, [
    `Hola${notice.declarant.name ? `, ${notice.declarant.name}` : ""}:`,
    `Hemos recibido tu desistimiento el ${moment(notice.receivedAt)}. Guarda este correo: es tu justificante.`,
    `Esto es lo que nos has comunicado: «${notice.statement}»`,
    `Lo ha comunicado: ${[notice.declarant.name, notice.declarant.email].filter(Boolean).join(", ")}.`,
    money,
    "Tu club ya está en el plan Gratis y no te cobraremos nada más. Todos sus datos siguen ahí.",
    `¿Dudas? Escríbenos a ${supportEmail}.`,
  ]);
}

export interface WithdrawalResult {
  outcome: WithdrawalOutcome;
  /** Null until it is given back. */
  refundedCents: number | null;
  receiptSent: boolean;
}

/** For whoever runs Zaltyko: what has been done and what is left for them. */
export function buildWithdrawalAlert(notice: WithdrawalNotice, result: WithdrawalResult) {
  const { refund, subscriptionReference } = notice;
  const amount = refund ? formatEuroCentsExact(refund.refundCents) : "lo pagado menos los días usados";
  const on = (days: number) => long.format(new Date(notice.receivedAt.getTime() + days * DAY_MS));
  const said = {
    done: `Stripe ya ha cancelado la suscripción. Devuelto: ${formatEuroCentsExact(result.refundedCents ?? 0)}.`,
    by_hand: "Stripe ya ha cancelado la suscripción. El dinero no se ha devuelto: no fue un solo pago y hay que calcularlo a mano.",
    failed: "Stripe no ha contestado. Zaltyko lo vuelve a intentar cada mañana y te avisa cuando esté hecho.",
  }[result.outcome];
  const pending = [
    ...(result.outcome === "by_hand"
      ? [`Abre en Stripe la suscripción ${subscriptionReference}, mira todas sus facturas y devuelve lo pagado menos los días usados antes del ${on(14)}.`]
      : []),
    ...(result.outcome === "failed"
      ? [`Si el ${on(3)} no te ha llegado ese aviso, abre en Stripe la suscripción ${subscriptionReference}, cancélala sin prorrateo y devuelve ${amount} antes del ${on(14)}.`]
      : []),
    ...(result.receiptSent ? [] : [`El justificante del club no ha salido. Zaltyko lo intenta cada mañana y te avisa cuando salga. Si el ${on(2)} no te ha llegado ese aviso, mándaselo tú a ${notice.declarant.email ?? "la dirección del club"}.`]),
    ...(result.refundedCents === 0 ? [] : ["Emite la factura rectificativa. El borrador sale solo cuando se devuelve el dinero."]),
  ];
  return page(`${notice.environment === "test" ? "[Modo prueba] " : ""}${notice.clubName} ha desistido del contrato`, [
    `${notice.clubName} ha desistido del plan Club el ${moment(notice.receivedAt)}.`,
    said,
    ...(pending.length ? ["Lo que tienes que hacer tú:", ...pending.map((line) => `- ${line}`)] : ["No tienes que hacer nada."]),
  ]);
}

/**
 * Whether it has gone out, now or before. The sender refuses a key it has seen,
 * also when that time it failed, so each day has its own.
 */
async function send(notice: WithdrawalNotice, to: string, kind: string, content: ReturnType<typeof page>, replyTo: string) {
  const key = `${notice.recordKey}:${kind}:`;
  try {
    const sent = await db.execute(sql`
      select 1 from public.email_logs where status = 'sent' and starts_with(idempotency_key, ${`email:${key}`}) limit 1
    `);
    if (sent.rows.length > 0) return true;
    return await sendEmailWithLogging({
      purpose: "transactional",
      // Leaving our news does not leave the club without its receipt.
      ...(kind === "receipt" ? { legallyRequired: true as const } : {}),
      to,
      ...content,
      replyTo,
      template: TEMPLATE,
      metadata: { organizationId: notice.organizationId, subscriptionReference: notice.subscriptionReference, kind },
      dedupeKey: `${key}${new Date().toISOString().slice(0, 10)}`,
    });
  } catch (error) {
    logger.error("saas_billing.contract_withdrawal_email_failed", error, { organizationId: notice.organizationId, kind });
    return false;
  }
}

/** Neither of them ever throws: the withdrawal is already recorded. */
export async function sendWithdrawalReceipt(notice: WithdrawalNotice): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  if (!notice.declarant.email) return false;
  return send(notice, notice.declarant.email, "receipt", buildWithdrawalReceipt(notice, supportEmail), supportEmail);
}

export async function sendWithdrawalAlert(notice: WithdrawalNotice, result: WithdrawalResult): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  return send(
    notice,
    getAtRiskAlertRecipient() ?? supportEmail,
    // Without the receipt it is not the last word: the round looks for the other one.
    `alert-${result.outcome}${result.receiptSent ? "" : "-no-receipt"}`,
    buildWithdrawalAlert(notice, result),
    notice.declarant.email ?? supportEmail
  );
}
