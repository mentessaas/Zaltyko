import { plainEmail, type PlainEmail } from "@/lib/email/plain-email";
import { hasGoneOut, sendOnce } from "@/lib/email/send-once";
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
  // One that only goes out at the end still leaves its days to answer.
  const from = new Date(Math.max(notice.eraseOn.getTime(), Date.now() + NOTICE_DAYS * 86_400_000));
  return plainEmail(`${notice.clubName} se va a cerrar en Zaltyko`, [
    "Hola:",
    `Alguien de la dirección ha pedido cerrar ${notice.clubName} en Zaltyko. A partir del ${day.format(from)} borraremos el club y todos sus datos, y después ya no se podrán recuperar.`,
    WHAT_GOES,
    "Hasta ese día podéis seguir usándolo. Si pagabais Club, no se renueva: cuando acabe lo que ya está pagado, el club pasa a Gratis. Descarga antes tus datos: si necesitas las cuotas y los pagos para tus cuentas, son cosa de tu club y no los guardaremos.",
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

/** What the direction has, at the very least, to download its data or take it back. */
export const NOTICE_DAYS = 3;

export type ClosureAlert =
  | { kind: "requested"; paidUntil: Date | null }
  | { kind: "cancelled" }
  | { kind: "untold" }
  | { kind: "done"; erasedAt: Date; paidUntil: Date | null; ownersTold: boolean; paidLate: boolean }
  | { kind: "blocked"; reason: "needs_a_person" | "nobody_told" | "failed" | "half_done" };

const refund = (paidUntil: Date | null, from: Date): string[] =>
  paidUntil && paidUntil > from
    ? [
        `Tiene pagado Club hasta el ${day.format(paidUntil)}. Si contrató como consumidor, hay que devolverle los meses completos que no use (condiciones, apartado 7). Eso lo haces tú en Stripe.`,
      ]
    : [];

/** For whoever runs Zaltyko. */
export function closureAlertEmail(notice: ClosureNotice, alert: ClosureAlert): PlainEmail {
  switch (alert.kind) {
    case "requested":
      return plainEmail(`${notice.clubName} quiere cerrar`, [
        `${notice.clubName} ha pedido cerrar su club. A partir del ${day.format(notice.eraseOn)} se borra solo. Hasta entonces puede echarse atrás.`,
        ...refund(alert.paidUntil, notice.eraseOn),
        "Es buen momento para preguntarle por qué se va.",
      ]);
    case "cancelled":
      return plainEmail(`${notice.clubName} se queda`, [`${notice.clubName} se ha echado atrás: ya no se cierra y no se borra nada.`]);
    case "untold":
      return plainEmail(`A alguien de ${notice.clubName} no le llega el aviso`, [
        `${notice.clubName} se borra a partir del ${day.format(notice.eraseOn)}, y a alguna persona de su dirección no le ha llegado el correo que lo dice.`,
        "Avísale por otro camino. Si no quiere que se borre, puede pararlo en «Plan y facturación».",
      ]);
    case "done": {
      const pending = [
        ...refund(alert.paidUntil, alert.erasedAt),
        ...(alert.paidLate
          ? ["Al borrarlo tenía un contrato en Stripe que Zaltyko no conocía, y lo hemos terminado. Mira si hay que devolverle algo. Eso lo haces tú en Stripe."]
          : []),
        ...(alert.ownersTold ? [] : ["La confirmación no le ha llegado a toda la dirección: el correo no salía. Si alguien pregunta, se borró ese día."]),
      ];
      return plainEmail(`${notice.clubName}, borrado`, [
        `El ${day.format(alert.erasedAt)} se ha borrado ${notice.clubName} con todos sus datos.`,
        ...(pending.length ? pending : ["A la dirección le hemos mandado la confirmación. No tienes que hacer nada."]),
      ]);
    }
    case "blocked": {
      const said = {
        needs_a_person: `Hoy tocaba borrar ${notice.clubName}, pero tiene cobros de familias por Stripe, decisiones de cobro guardadas o una devolución sin terminar, y eso hay que mirarlo antes. No se ha borrado nada.`,
        nobody_told: `Hoy tocaba borrar ${notice.clubName}, pero nadie de su dirección lo sabe desde hace al menos ${NOTICE_DAYS} días, porque el correo no salía. No se borra hasta entonces.`,
        failed: `Hoy tocaba borrar ${notice.clubName} y algo ha fallado. No se ha borrado nada. Zaltyko lo vuelve a intentar mañana.`,
        half_done: `Los datos de ${notice.clubName} ya están borrados, pero queda su contrato en Stripe, algún archivo o alguna cuenta. Zaltyko lo vuelve a intentar mañana.`,
      }[alert.reason];
      const now = alert.reason === "needs_a_person" || alert.reason === "nobody_told";
      return plainEmail(`Falta algo para borrar ${notice.clubName}`, [
        said,
        `El contrato da 30 días más, hasta el ${day.format(new Date(notice.eraseOn.getTime() + 30 * 86_400_000))}. ${now ? "Pídeselo a Claude." : "Si te vuelve a llegar este correo, pídeselo a Claude."}`,
      ]);
    }
  }
}

const closureKey = (notice: Pick<ClosureNotice, "organizationId" | "requestedAt">) =>
  `club-closure:${notice.organizationId}:${notice.requestedAt.toISOString()}`;

/** Somebody who runs the club has known for some days that it will be erased. */
export function hasAnyOwnerKnownInTime(notice: ClosureNotice, at: Date): Promise<boolean> {
  return hasGoneOut(`${closureKey(notice)}:requested:`, new Date(at.getTime() - NOTICE_DAYS * 86_400_000));
}

/** Everything that was written down about these messages, once the club is gone. */
export const closureLogPrefix = (organizationId: string) => `club-closure:${organizationId}:`;

/** Never throws: a mail that does not go out may not stop or undo a closure. It can be asked for every day. */
export async function sendClosureEmail(
  notice: ClosureNotice,
  input: { to: string; email: PlainEmail; kind: string }
): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  try {
    return await sendOnce({
      purpose: "transactional",
      // Leaving our news does not leave anybody without knowing that their data will be erased (RGPD, art. 28.3.g).
      legallyRequired: true,
      to: input.to,
      ...input.email,
      replyTo: supportEmail,
      template: TEMPLATE,
      metadata: { organizationId: notice.organizationId, kind: input.kind },
      key: `${closureKey(notice)}:${input.kind}:${input.to}`,
    });
  } catch (error) {
    logger.error("club_closure.email_failed", error, { organizationId: notice.organizationId, kind: input.kind });
    return false;
  }
}

export function sendClosureAlert(notice: ClosureNotice, alert: ClosureAlert): Promise<boolean> {
  const { supportEmail } = getCommercialLaunchProfile();
  // A closure that is stuck is said again every day; the rest, once.
  const again = alert.kind === "blocked" ? `:${new Date().toISOString().slice(0, 10)}` : "";
  return sendClosureEmail(notice, {
    to: getAtRiskAlertRecipient() ?? supportEmail,
    email: closureAlertEmail(notice, alert),
    kind: `alert-${alert.kind}${again}`,
  });
}
