import { and, eq, inArray, sql, or, gte } from "drizzle-orm";

import { db } from "@/db";
import { emailLogs } from "@/db/schema";
import { sendEmail } from "@/lib/brevo";
import { config } from "@/config";
import { isAcademyBlockedFromSending } from "@/lib/academy-status";
import { logger } from "@/lib/logger";
import { hasPositiveMarketingConsent } from "@/lib/directory/communications";
import { hasMarketingOptOut } from "@/lib/email/marketing-consent";
import {
  isEmailNotificationEnabled,
  type ClassReminderTiming,
} from "@/lib/notifications/preferences";

/** Times one message may be refused by the provider before it is given up. */
const MAX_REJECTED_ATTEMPTS = 5;

export interface SendEmailOptions {
  purpose?: "transactional" | "marketing";
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  template?: string;
  tenantId?: string;
  academyId?: string;
  userId?: string;
  /** Profile id of the recipient, used for preference enforcement. */
  profileId?: string;
  /** Typed notification key shown in the user's preferences screen. */
  notificationType?: string;
  classReminderTiming?: ClassReminderTiming;
  metadata?: Record<string, unknown>;
  dedupeKey?: string;
  /**
   * Comunicación transaccional que la ley obliga a enviar (p. ej. la
   * confirmación de la contratación, LSSI art. 28). Solo salta el gate de baja
   * de marketing (`hasMarketingOptOut`): una baja de comunicaciones comerciales
   * no puede impedir una confirmación legal. Siguen aplicando las preferencias
   * de notificación, la elegibilidad de la academia y la dedupe. No tiene
   * efecto con `purpose: "marketing"`. Usarla solo en envíos con obligación
   * legal revisada (hoy: contract-confirmation-email.ts y el justificante de
   * contract-withdrawal-email.ts, TRLGDCU art. 106 bis, y el aviso de que un
   * club se va a borrar de club-closure-email.ts, RGPD art. 28.3.g).
   */
  legallyRequired?: true;
}

/** True means explicit API acceptance. False also covers gated, duplicate,
 * simulated or unconfirmed attempts; real transport errors still reject. */
export async function sendEmailWithLogging(options: SendEmailOptions): Promise<boolean> {
  const {
    to,
    subject,
    html,
    text,
    replyTo,
    template,
    tenantId,
    academyId,
    userId,
    profileId,
    notificationType,
    classReminderTiming,
    metadata,
    dedupeKey,
  } = options;
  const normalizedRecipient = to.trim().toLowerCase();
  if (options.purpose === "marketing" && !(await hasPositiveMarketingConsent(normalizedRecipient))) return false;

  // The settings screen controls typed notifications, so enforce that policy
  // in the shared sender. Untyped emails (welcome, access, support, etc.) keep
  // their existing operational semantics and are not silently reclassified.
  if (
    profileId &&
    notificationType &&
    !(await isEmailNotificationEnabled(profileId, notificationType, classReminderTiming))
  ) {
    logger.info("Email omitido: preferencia de notificación deshabilitada", {
      profileId,
      notificationType,
      template: template ?? "transactional",
    });
    return false;
  }

  // La baja firmada se persiste en email_logs. Aplicar el gate aquí, en el
  // emisor común, evita que un cron o un nuevo caller pueda saltársela.
  // Excepción explícita: un correo transaccional legalmente obligatorio.
  const legallyRequired =
    options.legallyRequired === true && options.purpose !== "marketing";
  if (!legallyRequired && (await hasMarketingOptOut(normalizedRecipient))) {
    logger.info("Email omitido: destinatario dado de baja", { template: template ?? "transactional" });
    return false;
  }

  // Última barrera común para emisores transaccionales que ya aportan
  // academyId. Así un caller nuevo no puede saltarse el contrato de status.
  if (academyId) {
    const eligibility = await isAcademyBlockedFromSending(academyId);
    if (eligibility.blocked) {
      logger.warn("Email omitido: academia no elegible", {
        academyId,
        reason: eligibility.reason,
        template: template ?? "transactional",
      });
      return false;
    }
  }

  if (dedupeKey) {
    // Los logs pending de más de 1h se consideran huérfanos (proceso muerto
    // entre insert y envío) y no bloquean reintentos.
    const staleCutoff = new Date(Date.now() - 60 * 60 * 1000);
    const [existing] = await db
      .select({ id: emailLogs.id })
      .from(emailLogs)
      .where(
        and(
          eq(emailLogs.template, template ?? "transactional"),
          inArray(emailLogs.status, ["pending", "sent"]),
          sql`${emailLogs.metadata} ->> 'dedupeKey' = ${dedupeKey}`,
          or(
            inArray(emailLogs.status, ["sent"]),
            gte(emailLogs.createdAt, staleCutoff)
          )
        )
      )
      .limit(1);
    if (existing) return false;
  }

  // Crear log antes de enviar. Con dedupeKey se rellena idempotencyKey para
  // que el índice único de la tabla respalde la dedupe ante carreras.
  const [logEntry] = await db
    .insert(emailLogs)
    .values({
      tenantId: tenantId || null,
      academyId: academyId || null,
      userId: profileId ?? userId ?? null,
      toEmail: normalizedRecipient,
      subject,
      template: template || null,
      status: "pending",
      idempotencyKey: dedupeKey ? `email:${dedupeKey}` : null,
      metadata: dedupeKey ? { ...(metadata ?? {}), dedupeKey } : metadata || null,
    })
    .onConflictDoNothing()
    .returning({ id: emailLogs.id });

  // Carrera: otra petición insertó el mismo dedupeKey → este envío cede.
  if (!logEntry) return false;

  try {
    const delivery: unknown = await sendEmail({
      to,
      subject,
      html,
      ...(text ? { text } : {}),
      replyTo: replyTo ?? process.env.BREVO_REPLY_TO ?? config.brevo.supportEmail,
    });

    const acceptance = delivery !== null && typeof delivery === "object" && !Array.isArray(delivery)
      ? delivery as Record<string, unknown> : null;
    if (!acceptance || acceptance.simulated !== false ||
      typeof acceptance.messageId !== "string" || !acceptance.messageId.trim()) {
      // A simulation or an incomplete/malformed provider result is not acceptance.
      // Keep the durable attempt and never persist raw provider payloads here.
      await db.update(emailLogs).set({
        status: "failed",
        errorMessage: acceptance?.simulated === true
          ? "EMAIL_DELIVERY_SIMULATED" : "EMAIL_ACCEPTANCE_UNCONFIRMED",
      }).where(eq(emailLogs.id, logEntry.id));
      return false;
    }

    // Sent means explicit API acceptance, not recipient Inbox delivery.
    await db
      .update(emailLogs)
      .set({
        status: "sent",
        sentAt: new Date(),
      })
      .where(eq(emailLogs.id, logEntry.id));
    return true;
  } catch (error: unknown) {
    const providerError =
      error instanceof Error && error.message.startsWith("BREVO_API_ERROR:") ? error.message : null;
    // A refused key, no credits or too many requests: nothing left, so the same message may
    // be tried again and the failed row gives its unique key back. Any other
    // failure keeps it: the message could have left (5xx, network) or will
    // never be accepted (4xx).
    let retryable = Boolean(dedupeKey) && /^BREVO_API_ERROR:(401|402|403|429)$/.test(providerError ?? "");
    if (retryable) {
      // A cron that runs every few minutes must not try all day.
      const failures = await db
        .select({ id: emailLogs.id })
        .from(emailLogs)
        .where(and(eq(emailLogs.status, "failed"), sql`${emailLogs.metadata} ->> 'dedupeKey' = ${dedupeKey}`))
        .limit(MAX_REJECTED_ATTEMPTS - 1);
      retryable = failures.length < MAX_REJECTED_ATTEMPTS - 1;
    }
    logger.error("email.delivery_failed", undefined, {
      template: template ?? "transactional",
      code: providerError ?? "EMAIL_DELIVERY_FAILED",
    });
    await db
      .update(emailLogs)
      .set({
        status: "failed",
        errorMessage: providerError ?? "EMAIL_DELIVERY_FAILED",
        ...(retryable ? { idempotencyKey: null } : {}),
      })
      .where(eq(emailLogs.id, logEntry.id));

    throw error;
  }
}
