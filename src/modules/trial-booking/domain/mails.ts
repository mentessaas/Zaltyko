import { plainEmail, type PlainEmail } from "@/lib/email/plain-email";

import { safeName, type BookingView } from "./booking";

export type BookingMail = "prove" | "booked" | "offered" | "class_off" | "dropped" | "reminder";

/**
 * What the family that asked for a trial gets, and nobody else: each one answers something it did or something it waits for. The address was
 * typed in a public page and nobody has proved that it is theirs, so nothing that was typed goes in, but for a name that can only be a name.
 */
export function bookingMail(mail: BookingMail, view: BookingView, href: string): PlainEmail {
  const { club, group, day, bring, price, until } = view;
  const name = safeName(view.name) ?? "tu gimnasta";
  const where = group ? `${group.name}${group.place ? `, en ${group.place}` : ""}` : "";
  const when = day ? `${day.day} a las ${day.time}` : "";
  const come = [
    `${when}, ${where}.`.replace(/^./, (first) => first.toUpperCase()),
    ...(bring ? [`Qué traer: ${bring}`] : []),
    price ? `La prueba cuesta ${price} y se paga allí.` : "La prueba es gratis.",
  ];
  const page = (label: string) => ({ label, href });
  switch (mail) {
    case "prove":
      return day
        ? plainEmail(`Confirma la clase de prueba en ${club}`, [`Hola. Falta un paso para que ${name} pruebe en ${club}: confirmar que este correo es tuyo.`, ...come, "Hasta que confirmes, el sitio puede llevárselo otra familia. Si no has pedido nada, no hagas nada."], page("Confirmar"))
        : plainEmail(`Confirma la lista de espera de ${club}`, [`Hola. Falta un paso para que ${name} entre en la lista de espera de ${where}, en ${club}: confirmar que este correo es tuyo.`, "Aquí te escribiremos cuando haya una plaza. Si no has pedido nada, no hagas nada."], page("Confirmar"));
    case "booked":
      return plainEmail(`Prueba confirmada en ${club}`, [`Hola. ${club} confirma la clase de prueba de ${name}.`, ...come, "Si no puedes venir, dilo en tu reserva y otra familia aprovecha el sitio."], page("Ver o cambiar la reserva"));
    case "reminder":
      return plainEmail(`Mañana, clase de prueba en ${club}`, [`Hola. Mañana ${name} prueba en ${club}.`, ...come, "¿No puedes venir? Dilo en tu reserva y otra familia aprovecha el sitio."], page("Ver la reserva"));
    case "offered":
      return plainEmail(`Hay una plaza en ${club}`, [`Hola. Ha quedado una plaza para ${name} en ${where}, en ${club}.`, `Te la guardamos hasta el ${until}. Si no contestas, pasa a la siguiente familia.`], page("Contestar"));
    case "class_off":
      return plainEmail(`Se ha cancelado la clase de prueba en ${club}`, [`Hola. La clase en la que ${name} iba a probar en ${club} se ha cancelado. No vengas ese día.`, "Puedes pedir otra fecha en el mismo sitio donde reservaste, o escribir al club."], page("Ver la reserva"));
    case "dropped":
      return plainEmail(`Tu reserva en ${club}`, [`Hola. ${club} ha cerrado la petición de ${name}, así que ya no hay prueba ni plaza reservada.`, "Si crees que es un error, escribe al club."], page("Ver la reserva"));
  }
}
