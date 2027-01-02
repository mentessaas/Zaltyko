import { escapeHtml } from "@/lib/email/escape-html";
import { button, emailFrame, NOT_THE_CLUB, paragraph, SENT_WITH } from "@/lib/email/frame";

import { safeName, type BookingView } from "./booking";

export type BookingMail = "prove" | "booked" | "offered" | "class_off" | "dropped" | "reminder";

interface Written {
  subject: string;
  text: string;
  html: string;
}
type Cloth = Parameters<typeof emailFrame>[0]["cloth"];

/**
 * What the family that asked for a trial gets, and nobody else: each one answers something it did or something it waits for. The address was
 * typed in a public page and nobody has proved that it is theirs, so nothing that was typed goes in, but for a name that can only be a name.
 */
export function bookingMail(mail: BookingMail, view: BookingView, href: string): Written {
  const { club, group, day, bring, price, until } = view;
  const name = safeName(view.name) ?? "tu gimnasta";
  const where = group ? `${group.name}${group.place ? `, en ${group.place}` : ""}` : "";
  const when = day ? `${day.day} a las ${day.time}` : "";
  const come = [
    `${when}, ${where}.`.replace(/^./, (first) => first.toUpperCase()),
    // Not before they prove that the address is theirs: the club writes it freely, and it would go to whoever somebody typed.
    ...(bring && mail !== "prove" ? [`Qué traer: ${bring}`] : []),
    price ? `La prueba cuesta ${price} y se paga allí.` : "La prueba es gratis.",
  ];
  /** In the look of every email of a club to its families. */
  const write = (cloth: Cloth, title: string, subject: string, lines: readonly string[], label: string): Written => ({
    subject,
    text: [...lines, `${label}: ${href}`, NOT_THE_CLUB, SENT_WITH].join("\n\n"),
    html: emailFrame({ subject, from: club, title, cloth, preheader: lines[0]!.replace(/^Hola\. /, ""), body: `${lines.map(paragraph).join("")}${button(label, href)}`, footer: `${escapeHtml(NOT_THE_CLUB)}<br>${escapeHtml(SENT_WITH)}` }),
  });
  switch (mail) {
    case "prove":
      return day
        ? write("cielo", "Falta un paso", `Confirma la clase de prueba en ${club}`, [`Hola. Falta un paso para que ${name} pruebe en ${club}: confirmar que este correo es tuyo.`, ...come, "Hasta que confirmes, el sitio puede llevárselo otra familia. Si no has pedido nada, no hagas nada."], "Confirmar")
        : write("cielo", "Falta un paso", `Confirma la lista de espera de ${club}`, [`Hola. Falta un paso para que ${name} entre en la lista de espera de ${where}, en ${club}: confirmar que este correo es tuyo.`, "Aquí te escribiremos cuando haya una plaza. Si no has pedido nada, no hagas nada."], "Confirmar");
    case "booked":
      return write("esmeralda", "¡Te esperamos!", `Prueba confirmada en ${club}`, [`Hola. ${club} confirma la clase de prueba de ${name}.`, ...come, "Si no puedes venir, dilo en tu reserva y otra familia aprovecha el sitio."], "Ver o cambiar la reserva");
    case "reminder":
      return write("turquesa", "Mañana, clase de prueba", `Mañana, clase de prueba en ${club}`, [`Hola. Mañana ${name} prueba en ${club}.`, ...come, "¿No puedes venir? Dilo en tu reserva y otra familia aprovecha el sitio."], "Ver la reserva");
    case "offered":
      return write("esmeralda", "Hay una plaza", `Hay una plaza en ${club}`, [`Hola. Ha quedado una plaza para ${name} en ${where}, en ${club}.`, `Te la guardamos hasta el ${until}. Si no contestas, pasa a la siguiente familia.`], "Contestar");
    case "class_off":
      return write("mandarina", "Esa clase se ha cancelado", `Se ha cancelado la clase de prueba en ${club}`, [`Hola. La clase en la que ${name} iba a probar en ${club} se ha cancelado. No vengas ese día.`, "Puedes pedir otra fecha en el mismo sitio donde reservaste, o escribir al club."], "Ver la reserva");
    case "dropped":
      return write("noche", "Ya no hay nada reservado", `Tu reserva en ${club}`, [`Hola. ${club} ha cerrado la petición de ${name}, así que ya no hay prueba ni plaza reservada.`, "Si crees que es un error, escribe al club."], "Ver la reserva");
  }
}
