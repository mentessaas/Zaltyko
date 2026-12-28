/**
 * Petición de inicio inmediato del servicio (arts. 98.8, 103.a y 108.4 TRLGDCU).
 * Una suscripción es un servicio, no un contenido digital: el derecho a
 * desistir no se pierde al empezar, sino al prestarse por completo, y quien
 * desiste paga los días usados. La v1 decía lo contrario (hasta el 28-12-2026). Un club o asociación sin ánimo de lucro puede ser consumidor
 * (art. 3 TRLGDCU), así que toda contratación en España lo pide con una casilla
 * obligatoria antes de pagar. Su versión queda en los metadatos de la sesión y
 * de la suscripción de Stripe como constancia.
 *
 * Si cambia el texto, cambia también la versión.
 */
export const IMMEDIATE_START_CONSENT_VERSION = "desistimiento-14d-v2";

export const IMMEDIATE_START_CONSENT_TEXT =
  "Pido que el servicio empiece ya. Si contrato como consumidor, tengo 14 días para desistir: si lo hago, pagaré solo los días usados. Sé que pierdo ese derecho cuando el servicio contratado se haya prestado por completo.";
