import { isNewUiEnabled } from "@/lib/club-ui/flag";

import { ESSENTIAL_FAQS } from "./essential-public-catalog";

/** The answers that tell how something is done, for the redesigned panel. The questions do not change. */
const CLUB_ANSWERS: Record<string, string> = {
  "¿Puedo traer mis gimnastas desde un Excel?":
    "Sí. Pegas la lista o subes tu Excel (hasta 1.000 filas) y, antes de guardar, ves cómo queda cada gimnasta y su grupo; las que ya estaban no se crean de nuevo. Las cuotas, los pagos y el historial no se importan.",
  "¿Cuánto tardo en empezar?":
    "Puedes empezar hoy: creas tu cuenta, confirmas el correo y montas el club en tres pasos, que son su nombre, tu lista de gimnastas y las horas de cada grupo. Al terminar ya tienes la primera lista.",
  "¿Pueden entrar mis entrenadoras?":
    "Sí, por invitación. Desde Club invitas a cada una y le pasas tú el enlace, por WhatsApp por ejemplo. Con su propia cuenta ve las clases de hoy y pasa lista desde el móvil, sin instalar nada. No ve las cuotas, el plan ni los ajustes del club.",
  "¿Zaltyko cobra a las familias?":
    "No. Preparas las cuotas del mes de cada familia y apuntas tú los pagos que recibes (transferencia, efectivo, tarjeta en el club u otro), así ves quién debe, cuánto y desde cuándo. El plan de tu academia en Zaltyko es aparte y no se mezcla con esas cuotas.",
};

export const CLUB_FAQS = ESSENTIAL_FAQS.map((faq) => ({ ...faq, answer: CLUB_ANSWERS[faq.question] ?? faq.answer }));

/** What is visible and what the structured data says come from here. Server-only. */
export const publicFaqs = () => (isNewUiEnabled() ? CLUB_FAQS : ESSENTIAL_FAQS);
