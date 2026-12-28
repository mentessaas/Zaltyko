import { sendEmailWithLogging } from "@/lib/email/email-service";
import { escapeHtml } from "@/lib/email/escape-html";
import { getCommercialLaunchProfile } from "@/lib/launch/commercial-launch-profile";
import { logger } from "@/lib/logger";
import type { ContractRefund } from "../domain/contract-withdrawal";
import { formatEuroCentsExact } from "../domain/spanish-vat";
import type { SaasStripeEnvironment } from "./saas-billing-config";

const TEMPLATE = "saas-contract-withdrawal";

export interface WithdrawalNotice {
  environment: SaasStripeEnvironment;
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
const REFUND_TERM_MS = 14 * 24 * 60 * 60 * 1000;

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

/** What Zaltyko has to do about it, in the mailbox somebody reads. */
export function buildWithdrawalAlert(notice: WithdrawalNotice, result: { settled: boolean; receiptSent: boolean }) {
  const amount = notice.refund ? formatEuroCentsExact(notice.refund.refundCents) : "lo pagado menos los días usados";
  const pending = [
    ...(result.settled
      ? []
      : [
          `Abre en Stripe la suscripción ${notice.subscriptionReference}. Si no está cancelada, cancélala ya, sin prorrateo. Devuelve ${amount} antes del ${long.format(new Date(notice.receivedAt.getTime() + REFUND_TERM_MS))}.`,
        ]),
    ...(result.receiptSent ? [] : [`El justificante no ha salido. Mándaselo tú a ${notice.declarant.email ?? "la dirección del club"}.`]),
    ...(notice.refund?.refundCents === 0 ? [] : ["Emite la factura rectificativa cuando se haya devuelto el dinero."]),
  ];
  return page(`${notice.environment === "test" ? "[Modo prueba] " : ""}${notice.clubName} ha desistido del contrato`, [
    `${notice.clubName} ha desistido del plan Club el ${moment(notice.receivedAt)}.`,
    result.settled ? `Stripe ya ha cancelado la suscripción. Devuelto: ${amount}.` : "Stripe no lo ha podido terminar solo.",
    ...(pending.length ? ["Lo que tienes que hacer tú:", ...pending.map((line) => `- ${line}`)] : ["No tienes que hacer nada."]),
  ]);
}

async function send(notice: WithdrawalNotice, to: string, kind: "receipt" | "alert", content: ReturnType<typeof page>, replyTo: string) {
  try {
    return await sendEmailWithLogging({
      purpose: "transactional",
      legallyRequired: true,
      to,
      ...content,
      replyTo,
      template: TEMPLATE,
      metadata: { organizationId: notice.organizationId, subscriptionReference: notice.subscriptionReference, kind },
      dedupeKey: `saas-contract-withdrawal:${notice.environment}:${notice.subscriptionReference}:${kind}`,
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

export async function sendWithdrawalAlert(notice: WithdrawalNotice, result: { settled: boolean; receiptSent: boolean }): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  return send(notice, supportEmail, "alert", buildWithdrawalAlert(notice, result), notice.declarant.email ?? supportEmail);
}
