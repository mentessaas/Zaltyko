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
const escape = (text: string) => text.replace(/[&<>"']/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[one]!);
const font = "font-family:Figtree,system-ui,-apple-system,'Segoe UI',sans-serif";

/** Null when there is nothing that deserves her time: then nothing is sent. */
export function businessWeekMessage(input: { club: string; tasks: ReadonlyArray<{ id: string; minutes: number }>; href: string; preferencesUrl: string }): OwnerDigestMessage | null {
  const [task, ...rest] = input.tasks;
  if (!task) return null;
  const title = SAID[task.id as AdviceId];
  const button = `Verlo, son ${task.minutes} minutos`;
  const more = rest.length ? `Hay ${rest.length === 1 ? "una cosa" : "dos cosas"} más, sin prisa.` : "Es lo único de esta semana.";
  return {
    subject: `${input.club}: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
    itemCount: input.tasks.length,
    text: `${title}.\n\n${button}: ${input.href}\n\n${more}\n\nSi prefieres no recibir este correo: ${input.preferencesUrl}`,
    html: `<div style="${font};max-width:560px;margin:0 auto;padding:28px 24px;color:#161a3a;">
<p style="margin:0 0 10px;font-size:15px;color:#5a5f80;">${escape(input.club)}</p>
<h1 style="margin:0 0 22px;font-size:28px;line-height:1.1;">${escape(title)}</h1>
<a href="${escape(input.href)}" style="display:inline-block;background:#2340d9;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:14px;font-weight:700;font-size:16px;">${escape(button)}</a>
<p style="margin:22px 0 0;font-size:15px;color:#5a5f80;">${escape(more)}</p>
<p style="margin:26px 0 0;font-size:14px;color:#5a5f80;">¿Prefieres no recibirlo? <a href="${escape(input.preferencesUrl)}" style="color:#5a5f80;">Desactívalo aquí</a>.</p>
</div>`,
  };
}
