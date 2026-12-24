/**
 * What people ask, in the words of the screens they are looking at. When a
 * button changes its name, its answer changes here (tests/club-after-list.test.tsx).
 */
export type HelpFor = "direccion" | "entrenadora" | "familia";

export interface Answer {
  ask: string;
  say: string;
}

const LIST: Answer = {
  ask: "¿Cómo paso lista?",
  say: "En Hoy, abre la clase. Todas empiezan como que vienen: toca solo a las que faltan y pulsa «Guardar lista». Si avisó o llegó tarde, márcalo junto a su nombre.",
};
const MISTAKE: Answer = {
  ask: "Me he equivocado en una lista",
  say: "Abre la clase y pulsa «Corregir». Si es de otro día, búscala en Horario, tócala y pulsa «Ver la lista».",
};
const NO_SIGNAL: Answer = {
  ask: "¿Y si no hay cobertura en el gimnasio?",
  say: "Pasa lista igual. Se queda guardada en tu móvil y se envía sola cuando vuelve la conexión.",
};
const PROGRESS: Answer = {
  ask: "¿Dónde apunto una nota o lo que ha conseguido?",
  say: "Cuando guardes la lista, toca a la gimnasta. También puedes hacerlo desde su ficha, en Gimnastas.",
};

export const ANSWERS: Record<HelpFor, readonly Answer[]> = {
  direccion: [
    LIST,
    MISTAKE,
    {
      ask: "¿Cómo añado una gimnasta?",
      say: "Pulsa el «+» de arriba, escribe su nombre y elige su grupo. Si tienes la lista en Excel, desde ahí mismo puedes traerla entera.",
    },
    {
      ask: "¿Cómo pongo o cambio el horario?",
      say: "En Horario, pulsa «Crear una clase» para una nueva. Para cambiar una que ya existe, o cancelarla un día, tócala.",
    },
    {
      ask: "¿Cómo apunto que una familia ha pagado?",
      say: "En Cobros, busca a la familia y pulsa «Ya ha pagado». El importe sale puesto: compruébalo y guarda.",
    },
    {
      ask: "¿Cómo entra mi entrenadora?",
      say: "En Club, pulsa «Invitar al equipo». Te damos un enlace para que se lo pases por WhatsApp. No verá las cuotas.",
    },
    {
      ask: "¿Qué ven las familias?",
      say: "El horario, la asistencia, los niveles y las cuotas de su gimnasta, y nada de las demás. Las invitas desde Club, en «Acceso y avisos de las familias».",
    },
    {
      ask: "¿Cómo aviso a las familias?",
      say: "En Club, pulsa «Escribir a las familias». Elige a quién, escribe el aviso y, si quieres, pide un «Sí» o un «No» por cada gimnasta. Ahí mismo ves quién ha contestado.",
    },
    PROGRESS,
    NO_SIGNAL,
  ],
  entrenadora: [
    LIST,
    MISTAKE,
    NO_SIGNAL,
    PROGRESS,
    {
      ask: "No veo una de mis clases",
      say: "Ves las clases de las sedes donde entrenas. Si falta alguna, díselo a la dirección del club para que te añada su sede.",
    },
  ],
  familia: [
    {
      ask: "¿Cómo aviso de que hoy no va?",
      say: "En Hoy, pulsa el botón que hay debajo de su nombre, «Hoy no va». Para otra fecha, «Avisar de otro día». Su entrenadora la encontrará ya marcada en la lista.",
    },
    {
      ask: "¿Cómo contesto a lo que pregunta el club?",
      say: "Lo tienes arriba, en Hoy. Pulsa «Sí» o «No» para cada gimnasta. Puedes cambiarlo hasta el último día.",
    },
    {
      ask: "¿Cómo pago la cuota?",
      say: "En Cuotas ves lo que queda por pagar y hasta cuándo. Se paga en el club.",
    },
    {
      ask: "No veo las cuotas, o falta una de mis gimnastas",
      say: "Las cuotas solo las ve quien las paga. Si falta algo tuyo, dilo en el club: ellos deciden qué ve cada familia.",
    },
    {
      ask: "¿Quién puede ver los datos de mi gimnasta?",
      say: "Su club y las personas de su familia que el club haya invitado. Las demás familias no la ven.",
    },
  ],
};

export const HELP_EMAIL = "hola@zaltyko.com";

export function helpMail(subject: string): string {
  return `mailto:${HELP_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
