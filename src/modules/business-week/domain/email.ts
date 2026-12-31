import { button as goTo, emailFrame, link, note, paragraph } from "@/lib/email/frame";
import type { OwnerDigestMessage } from "@/modules/habitual-use/domain/owner-weekly-digest";

import type { AdviceId } from "./advice";

/**
 * The email of the Monday, for whoever has «Tu semana»: the first thing and one button. It says no name: gymnasts are children, and an
 * email goes through more hands than the page it opens.
 */
const SAID: Record<AdviceId, string> = {
  contestar: "Hay quien ha pedido una prueba y espera respuesta",
  decidir: "Hay quien probó o preguntó y no ha dicho si se apunta",
  enlace: "Activa tu enlace para pedir una prueba",
  horario: "Publica los grupos que tienen sitio",
  amiga: "Llena un grupo con una clase abierta",
  ausentes: "Hay gimnastas que han dejado de venir",
  fuga: "Hay un grupo que está perdiendo gimnastas",
  nuevas: "Hay gimnastas que cumplen un mes en el club",
  secundaria: "Hay gimnastas que pasan a secundaria",
  cobrar: "Hay cuotas fuera de plazo",
  listas: "Faltan listas de los últimos días",
  renovar: "Pregunta quién sigue el curso que viene",
};
const INSIDE = "Dentro tienes a quién, qué decir y los pasos, uno detrás de otro.";

/** Null when there is nothing that deserves her time: then nothing is sent. */
export function businessWeekMessage(input: { club: string; tasks: ReadonlyArray<{ id: string; minutes: number }>; href: string; preferencesUrl: string }): OwnerDigestMessage | null {
  const [task, ...rest] = input.tasks;
  if (!task) return null;
  const title = SAID[task.id as AdviceId];
  const button = `Verlo, son ${task.minutes} minutos`;
  const more = rest.length ? `Hay ${rest.length === 1 ? "una cosa" : "dos cosas"} más, sin prisa.` : "Es lo único de esta semana.";
  const subject = `${input.club}: ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
  return {
    subject,
    itemCount: input.tasks.length,
    text: `${title}.\n\n${INSIDE}\n\n${button}: ${input.href}\n\n${more}\n\nSi prefieres no recibir este correo: ${input.preferencesUrl}`,
    html: emailFrame({
      subject,
      title,
      under: input.club,
      cloth: "cielo",
      preheader: more,
      body: `${paragraph(INSIDE)}${goTo(button, input.href)}${note(more)}`,
      footer: `¿Prefieres no recibirlo? ${link("Desactívalo aquí", input.preferencesUrl, "#5a5f80")}.`,
    }),
  };
}
