import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { isClubEventsFlagOn } from "@/modules/club-events/domain/club-event";

import { isSaasCheckoutEnabled } from "./commercial-launch-profile";
import { ESSENTIAL_FAQS } from "./essential-public-catalog";

/** Said wherever the price of Club is, until it can be paid for. */
export const CLUB_SALE_NOTE = isSaasCheckoutEnabled("live")
  ? null
  : "Contratar Club todavía no está abierto; la prueba de 30 días, sí.";

/** The answers that tell how something is done, for the redesigned panel. The questions do not change. */
const CLUB_ANSWERS: Record<string, string> = {
  "¿Cuánto cuesta? ¿Hay un plan gratis?": [
    "Sí: Gratis cuesta 0 €, con hasta 30 gimnastas y dos personas en el equipo. Club cuesta 29 € al mes o 290 € al año, con el IVA incluido en la Península y Baleares, y lo pruebas 30 días sin tarjeta.",
    CLUB_SALE_NOTE,
    "En México todavía no publicamos precio; puedes empezar gratis desde cualquier país.",
  ]
    .filter(Boolean)
    .join(" "),
  "¿Puedo traer mis gimnastas desde un Excel?":
    "Sí. Pegas la lista o subes tu Excel (hasta 1.000 filas) y, antes de guardar, ves cómo queda cada gimnasta y su grupo; las que ya estaban no se crean de nuevo. Las cuotas, los pagos y el historial no se importan.",
  "¿Cuánto tardo en empezar?":
    "Puedes empezar hoy: creas tu cuenta, confirmas el correo y montas el club en tres pasos, que son su nombre, tu lista de gimnastas y las horas de cada grupo. Al terminar ya tienes la primera lista.",
  "¿Pueden entrar mis entrenadoras?":
    "Sí, por invitación. En el menú, abres «Club», la invitas y le pasas tú el enlace, por WhatsApp por ejemplo. En Gratis cabe una persona además de ti. Con su propia cuenta ve las clases de hoy y pasa lista desde el móvil, sin instalar nada. No ve las cuotas, el plan ni los ajustes del club.",
  "¿Zaltyko cobra a las familias?":
    "No. Preparas las cuotas del mes de cada familia y apuntas tú los pagos que recibes (transferencia, efectivo, tarjeta en el club u otro), así ves quién debe, cuánto y desde cuándo. El plan de tu academia en Zaltyko es aparte y no se mezcla con esas cuotas.",
  "¿Qué pasa con los datos de los menores?": [
    "Cada academia ve solo lo suyo.",
    isClubEventsFlagOn() && "Si va a un evento de otro club, elige ella qué nombres manda, y en Zaltyko se borran 30 días después.",
    "Una entrenadora ve las clases de sus sedes, sin las cuotas, y las observaciones de cada gimnasta solo las lee tu equipo. Los permisos y la información a las familias siguen siendo cosa del club.",
  ]
    .filter(Boolean)
    .join(" "),
  "¿Qué pasa al terminar la prueba o si cancelo?":
    "La prueba de Club dura 30 días, una vez cada 12 meses, y no pide tarjeta. Al terminar vuelves a Gratis y no se borra nada. Si tienes más gimnastas de las que caben en Gratis, lo ves todo, pero no puedes cambiar nada hasta que archives las que sobran o contrates Club.",
};

export const CLUB_FAQS = ESSENTIAL_FAQS.map((faq) => ({ ...faq, answer: CLUB_ANSWERS[faq.question] ?? faq.answer }));

/** What is visible and what the structured data says come from here. Server-only. */
export const publicFaqs = () => (isNewUiEnabled() ? CLUB_FAQS : ESSENTIAL_FAQS);
