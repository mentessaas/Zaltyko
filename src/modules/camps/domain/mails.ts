import { escapeHtml } from "@/lib/email/escape-html";
import { button, emailFrame, NOT_THE_CLUB, paragraph, SENT_WITH } from "@/lib/email/frame";
import { safeName } from "@/modules/trial-booking/domain/booking";

import type { PlaceView } from "./camp";
import { madeIf } from "./proposal";

export type CampMail = "prove" | "place" | "going" | "changed" | "off" | "removed";
type Cloth = Parameters<typeof emailFrame>[0]["cloth"];

/**
 * What the family that signed up gets: each one answers something it did or something it waits for. The address was typed in a public page and
 * nobody has proved that it is theirs, so nothing that they typed goes in, but for a name that can only be a name. And until they prove it, nothing
 * either of what the club writes freely: a club that is not one could send anybody a link in our name. No subject has a name: they stay in the log.
 */
export function campMail(mail: CampMail, { name: written, camp, paid }: PlaceView, href: string): { subject: string; text: string; html: string } {
  const name = safeName(written) ?? "tu gimnasta";
  const { club } = camp;
  const what = mail === "prove" ? [`${camp.when}, ${camp.hours}.`] : [`${camp.when}, ${camp.hours}${camp.place ? `, en ${camp.place}` : ""}.`, ...(camp.bring ? [`Qué traer: ${camp.bring}`] : [])];
  const pay = camp.price ? (paid ? [] : [`Son ${camp.price}. Se paga al club, por donde siempre.`]) : ["Es gratis."];
  const write = (cloth: Cloth, title: string, subject: string, lines: readonly string[], label: string) => ({
    subject,
    text: [...lines, `${label}: ${href}`, NOT_THE_CLUB, SENT_WITH].join("\n\n"),
    html: emailFrame({ subject, from: club, title, cloth, preheader: lines[0]!.replace(/^Hola\. /, ""), body: `${lines.map(paragraph).join("")}${button(label, href)}`, footer: `${escapeHtml(NOT_THE_CLUB)}<br>${escapeHtml(SENT_WITH)}` }),
  });
  switch (mail) {
    case "prove":
      return write("cielo", "Falta un paso", `Confirma tu plaza: ${camp.name}`, [
        `Hola. Falta un paso para apuntar a ${name} a «${camp.name}», de ${club}: confirmar que este correo es tuyo.`, ...what,
        "Hasta que confirmes, el sitio puede llevárselo otra familia. Si no has pedido nada, no hagas nada.",
      ], "Confirmar");
    case "place":
      return write("esmeralda", "Hay sitio", `Hay sitio: ${camp.name}`, [
        `Hola. Ha quedado una plaza en «${camp.name}», de ${club}, y es de ${name}.`, ...what, ...(camp.status === "going" ? pay : [`${madeIf(camp.minimum)} Lo sabrás el ${camp.decide}, y no pagas hasta entonces.`]),
        "Si ya no puede venir, dilo en su página y otra familia aprovecha el sitio.",
      ], "Ver su plaza");
    case "going":
      return write("esmeralda", "¡Se hace!", `Se hace: ${camp.name}`, [`Hola. «${camp.name}», de ${club}, se hace, y ${name} tiene su plaza.`, ...what, ...pay, "Si tiene una alergia o toma algo, cuéntaselo al club en persona."], "Ver su plaza");
    case "changed":
      return write("mandarina", "Hay un cambio", `Cambia ${camp.name}`, [`Hola. ${club} ha cambiado algo de «${camp.name}». Así queda:`, ...what, camp.price ? `Cuesta ${camp.price}.` : "Es gratis.", "Si así ya no os va bien, dilo en su página y otra familia aprovecha el sitio."], "Ver cómo queda");
    case "off":
      return write("noche", "No se hace", `No se hace: ${camp.name}`, [`Hola. ${club} ha cancelado «${camp.name}», así que no vengáis esos días.`, ...(paid ? ["Si ya lo habías pagado, el club te lo devuelve."] : []), "Sentimos el cambio de planes."], "Ver la página");
    case "removed":
      return write("noche", "Ya no tiene plaza", `Tu plaza en ${camp.name}`, [`Hola. ${club} ha quitado a ${name} de «${camp.name}».`, "Si crees que es un error, escribe al club."], "Ver la página");
  }
}
