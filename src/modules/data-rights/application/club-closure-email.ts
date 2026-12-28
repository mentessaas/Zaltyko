import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { plainEmail, type PlainEmail } from "@/lib/email/plain-email";
import { getAppUrl } from "@/lib/env";
import { getCommercialLaunchProfile } from "@/lib/launch/commercial-launch-profile";
import { logger } from "@/lib/logger";
import { getAtRiskAlertRecipient } from "@/modules/habitual-use/domain/flags";

const TEMPLATE = "club-closure";
const day = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

export interface ClosureNotice {
  organizationId: string;
  clubName: string;
  requestedAt: Date;
  eraseOn: Date;
}

function planUrl(organizationId: string): string {
  const url = new URL("/owner/subscription", getAppUrl());
  url.searchParams.set("organizationId", organizationId);
  return url.toString();
}

const WHAT_GOES =
  "Se borran las gimnastas, las familias, los grupos, las clases, las listas, las cuotas y todo lo demás. También las cuentas del equipo y de las familias que no tengan otro club, y la tuya si no tienes ninguno más.";

/** To everybody who runs the club, also to who did not ask for it. */
export function closureRequestedEmail(notice: ClosureNotice, support: string): PlainEmail {
  return plainEmail(`${notice.clubName} se va a cerrar en Zaltyko`, [
    "Hola:",
    `Alguien de la dirección ha pedido cerrar ${notice.clubName} en Zaltyko. A partir del ${day.format(notice.eraseOn)} borraremos el club y todos sus datos, y después ya no se podrán recuperar.`,
    WHAT_GOES,
    "Hasta ese día todo funciona como siempre. Descarga antes tus datos: si necesitas las cuotas y los pagos para tus cuentas, son cosa de tu club y no los guardaremos.",
    `Para descargarlos, o si no quieres cerrar el club, entra en «Plan y facturación»: ${planUrl(notice.organizationId)}`,
    `¿No sabías nada de esto? Entra ahí y pulsa «No cerrar el club», o escríbenos a ${support}.`,
  ]);
}

export function closureReminderEmail(notice: ClosureNotice, support: string): PlainEmail {
  return plainEmail(`En unos días borramos ${notice.clubName}`, [
    "Hola:",
    `A partir del ${day.format(notice.eraseOn)} borraremos ${notice.clubName} y todos sus datos. Después ya no se podrán recuperar.`,
    `Todavía puedes descargarlos, o echarte atrás con «No cerrar el club», en «Plan y facturación»: ${planUrl(notice.organizationId)}`,
    `¿Dudas? Escríbenos a ${support}.`,
  ]);
}

export function closureCancelledEmail(notice: ClosureNotice, support: string): PlainEmail {
  return plainEmail(`${notice.clubName} ya no se cierra`, [
    "Hola:",
    `Alguien de la dirección ha decidido no cerrar ${notice.clubName}. Todo sigue como estaba y no se borra nada.`,
    "Si pagabas Club, habíamos parado la renovación. Para que siga, reactívala en «Plan y facturación», con «Gestionar suscripción».",
    `¿Dudas? Escríbenos a ${support}.`,
  ]);
}

/** The written confirmation the contract promises. */
export function closureDoneEmail(notice: Pick<ClosureNotice, "clubName" | "requestedAt">, erasedAt: Date, support: string): PlainEmail {
  return plainEmail(`Hemos borrado ${notice.clubName}`, [
    "Hola:",
    `El ${day.format(erasedAt)} hemos borrado ${notice.clubName} y todos sus datos, como nos pedisteis el ${day.format(notice.requestedAt)}. Guarda este correo si necesitas demostrarlo.`,
    "Las copias de seguridad desaparecen solas en 30 días. Solo conservamos lo que la ley nos obliga: las facturas de Zaltyko a tu club, si las hubo, y la prueba de lo que se contrató.",
    `Gracias por haber usado Zaltyko. Si algún día quieres volver, puedes crear el club otra vez. ¿Dudas? Escríbenos a ${support}.`,
  ]);
}

export type ClosureAlert =
  | { kind: "requested"; paidUntil: Date | null }
  | { kind: "cancelled" }
  | { kind: "done"; erasedAt: Date }
  | { kind: "blocked"; reason: "needs_a_person" | "failed" | "half_done" };

/** For whoever runs Zaltyko. */
export function closureAlertEmail(notice: ClosureNotice, alert: ClosureAlert): PlainEmail {
  switch (alert.kind) {
    case "requested":
      return plainEmail(`${notice.clubName} quiere cerrar`, [
        `${notice.clubName} ha pedido cerrar su club. A partir del ${day.format(notice.eraseOn)} se borra solo. Hasta entonces puede echarse atrás.`,
        ...(alert.paidUntil && alert.paidUntil > notice.eraseOn
          ? [
              `Tiene pagado Club hasta el ${day.format(alert.paidUntil)}. Si contrató como consumidor, hay que devolverle los meses completos que no use (condiciones, apartado 7). Eso lo haces tú en Stripe.`,
            ]
          : []),
        "Es buen momento para preguntarle por qué se va.",
      ]);
    case "cancelled":
      return plainEmail(`${notice.clubName} se queda`, [`${notice.clubName} se ha echado atrás: ya no se cierra y no se borra nada.`]);
    case "done":
      return plainEmail(`${notice.clubName}, borrado`, [
        `El ${day.format(alert.erasedAt)} se ha borrado ${notice.clubName} con todos sus datos. A la dirección le ha llegado la confirmación. No tienes que hacer nada.`,
      ]);
    case "blocked": {
      const said = {
        needs_a_person: `Hoy tocaba borrar ${notice.clubName}, pero tiene cobros de familias por Stripe o decisiones de cobro guardadas, y eso hay que mirarlo antes. No se ha borrado nada.`,
        failed: `Hoy tocaba borrar ${notice.clubName} y algo ha fallado. No se ha borrado nada. Zaltyko lo vuelve a intentar mañana.`,
        half_done: `Los datos de ${notice.clubName} ya están borrados, pero queda algún archivo o alguna cuenta. Zaltyko lo vuelve a intentar mañana.`,
      }[alert.reason];
      return plainEmail(`Falta algo para borrar ${notice.clubName}`, [
        said,
        `El contrato da 30 días más, hasta el ${day.format(new Date(notice.eraseOn.getTime() + 30 * 86_400_000))}. ${alert.reason === "needs_a_person" ? "Pídeselo a Claude." : "Si te vuelve a llegar este correo, pídeselo a Claude."}`,
      ]);
    }
  }
}

/** Never throws: a mail that does not go out may not stop or undo a closure. */
export async function sendClosureEmail(input: {
  to: string;
  email: PlainEmail;
  kind: string;
  /** Null once the club is gone: then the message leaves no trace of whom it was sent to. */
  organizationId: string | null;
  dedupeKey: string;
}): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  try {
    const sent = await sendEmailWithLogging({
      purpose: "transactional",
      // Leaving our news does not leave anybody without knowing that their data will be erased (RGPD, art. 28.3.g).
      legallyRequired: true,
      to: input.to,
      ...input.email,
      replyTo: supportEmail,
      template: TEMPLATE,
      metadata: input.organizationId ? { organizationId: input.organizationId, kind: input.kind } : { kind: input.kind },
      dedupeKey: input.dedupeKey,
    });
    if (sent && !input.organizationId) {
      await db.execute(sql`delete from public.email_logs where idempotency_key = ${`email:${input.dedupeKey}`}`);
    }
    return sent;
  } catch (error) {
    logger.error("club_closure.email_failed", error, { organizationId: input.organizationId, kind: input.kind });
    return false;
  }
}

export function sendClosureAlert(notice: ClosureNotice, alert: ClosureAlert): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  // A closure that is stuck is said again every day; the rest, once.
  const again = alert.kind === "blocked" ? `:${new Date().toISOString().slice(0, 10)}` : "";
  return sendClosureEmail({
    to: getAtRiskAlertRecipient() ?? supportEmail,
    email: closureAlertEmail(notice, alert),
    kind: `alert_${alert.kind}`,
    organizationId: notice.organizationId,
    dedupeKey: `club-closure:${notice.organizationId}:${notice.requestedAt.toISOString()}:alert-${alert.kind}${again}`,
  });
}
