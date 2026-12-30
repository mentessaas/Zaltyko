/**
 * The help guides for the redesigned panel: same addresses, the steps of the
 * new screens with the names of their buttons. They replace articles.ts when
 * the switch stays on.
 */
import { CLUB_SALE_NOTE } from "@/lib/launch/public-faqs";

import { helpCategories, type HelpArticle, type HelpCategory } from "./articles";

const GUIDES: Record<string, Partial<Pick<HelpArticle, "title" | "summary">> & Pick<HelpArticle, "steps">> = {
  "crear-cuenta": {
    summary: "Tu correo, una contraseña y a montar el club.",
    steps: [
      "Pulsa «Crear mi club gratis».",
      "Escribe tu nombre, tu correo y una contraseña.",
      "Abre el enlace que te llega al correo, en el mismo navegador.",
      "Empieza a montar el club: son tres pasos.",
    ],
  },
  "configurar-academia": {
    title: "Montar el club en tres pasos",
    summary: "El nombre, tu lista de gimnastas y las horas de cada grupo.",
    steps: [
      "Escribe el nombre del club y qué se entrena.",
      "Pega la lista de tus gimnastas o sube tu Excel, y corrige lo que haga falta.",
      "Pon los días y las horas de cada grupo.",
      "Al terminar, en Hoy te espera la primera lista.",
    ],
  },
  "agregar-atletas": {
    title: "Añadir una gimnasta",
    summary: "Un nombre y un grupo: ya sale en sus listas.",
    steps: [
      "Pulsa el «+» de arriba.",
      "Escribe su nombre y elige su grupo.",
      "Desde ese momento sale en las listas de ese grupo.",
      "¿Son muchas? Desde el mismo «+» traes tu Excel entero.",
    ],
  },
  "editar-atletas": {
    summary: "Su nombre, su cumpleaños y el teléfono de su familia, desde su ficha.",
    steps: [
      "En Gimnastas, búscala por su nombre o por el de alguien de su familia.",
      "Tócala para abrir su ficha.",
      "Abajo del todo, pulsa «Cambiar sus datos», cámbialos y guarda.",
      "El teléfono de su madre o de su padre está en «Familia»: pulsa «Cambiar teléfono o correo».",
    ],
  },
  "asignar-clases": {
    title: "Cambiar a una gimnasta de grupo",
    summary: "En un paso: deja las listas del grupo viejo y sale en las del nuevo.",
    steps: [
      "Abre su ficha en Gimnastas.",
      "En «Entrena», pulsa «Cambiar o dejar el grupo» y toca el grupo nuevo.",
      "Antes de confirmar ves en qué listas sale y cuánto pagará.",
      "Si va a entrenar en los dos, pulsa «Añadir a otro grupo».",
      "Si solo deja el grupo y no pasa a otro, pulsa «A ninguno, solo lo deja».",
      "Si no viene unas semanas, por una lesión o un viaje, pulsa «No viene unas semanas»: guarda su sitio y no sale en las listas. Al volver, «Vuelve a entrenar».",
      "Si se va del club, baja del todo en su ficha y pulsa «Deja el club»: se guarda su historial y puede volver.",
    ],
  },
  "crear-clases": {
    title: "Crear una clase",
    summary: "Grupo, días, hora y quién la da.",
    steps: [
      "En Horario, pulsa «Crear una clase».",
      "Elige el grupo, los días, la hora y quién la da.",
      "Guarda: las gimnastas del grupo ya están en su lista.",
    ],
  },
  "gestionar-horarios": {
    title: "Cambiar una clase de hora o de día",
    summary: "Para siempre o solo por un día.",
    steps: [
      "En Horario, toca la clase y pulsa «Cambiar la clase».",
      "Elige si cambia todas las semanas o solo ese día.",
      "Pon la hora nueva y guarda.",
      "Si es solo un día, las familias con acceso reciben un aviso.",
    ],
  },
  "control-asistencia": {
    summary: "Todas empiezan como que vienen: tocas solo a las que faltan.",
    steps: [
      "En Hoy, abre la clase.",
      "Toca a las que no han venido.",
      "Pulsa «Guardar lista».",
      "Sin cobertura también: se queda en el móvil y se envía sola.",
    ],
  },
  "configurar-planes-precio": {
    title: "Poner lo que paga cada grupo",
    summary: "Un importe al mes por grupo, viendo antes a quién le cambia.",
    steps: [
      "En Cobros, abre «Cuánto paga cada grupo».",
      "Escribe el importe al mes.",
      "Mira a quién le cambia y desde qué mes.",
      "Guarda. Quien entre después en el grupo ya la tendrá puesta.",
    ],
  },
  "procesar-pagos": {
    title: "Apuntar un pago",
    summary: "Zaltyko no cobra a las familias: apuntas tú lo que recibes.",
    steps: [
      "En Cobros, abre «Cuotas del mes» y prepara las de todas las familias.",
      "Cuando alguien pague, busca a su familia en «Deben» y pulsa «Ya ha pagado».",
      "Di cuánto y cómo ha pagado, y guarda.",
      "Cuando no debe nada, pasa a «Pagadas».",
    ],
  },
  "gestionar-impagos": {
    title: "Recordar una cuota",
    summary: "Primero quien lleva más tiempo sin pagar.",
    steps: [
      "En Cobros, las cuotas más atrasadas salen las primeras.",
      "Pulsa «Recordar»: ves el correo antes de enviarlo.",
      "Si falta su correo, la pantalla te lo dice y te lleva a su ficha.",
    ],
  },
  "roles-y-accesos": {
    title: "Qué ve cada persona",
    summary: "Dirección, entrenadoras y familias: cada una, lo suyo.",
    steps: [
      "La dirección lo ve todo.",
      "Las entrenadoras ven Hoy, Horario y las gimnastas de su sede. Nunca las cuotas.",
      "Cada familia ve a su gimnasta y a nadie más.",
      "Para que una madre o un padre entre, abre la ficha de su gimnasta y en «Familia» pulsa «Darle acceso».",
      "Para invitar a alguien, entra en Club y pulsa «Invitar al equipo».",
    ],
  },
  "contactar-soporte": {
    title: "Escribirnos",
    summary: "Por correo, en español, de lunes a viernes.",
    steps: [
      "Desde dentro, abre tu cuenta y pulsa «Ayuda».",
      "O escribe a hola@zaltyko.com y cuéntanos qué querías hacer.",
      "No mandes contraseñas ni datos de las gimnastas.",
    ],
  },
};

const CATEGORIES: Record<string, Pick<HelpCategory, "title" | "description">> = {
  "Primeros pasos": { title: "Primeros pasos", description: "De la cuenta a la primera lista" },
  "Gestión de gimnastas": { title: "Gimnastas", description: "Añadirlas, cambiarlas y moverlas de grupo" },
  "Clases y horarios": { title: "Horario y listas", description: "Las clases y quién viene" },
  "Pagos y cobros": { title: "Cobros", description: "Cuotas, pagos y recordatorios" },
  "Seguridad y soporte": { title: "Tu equipo y nosotros", description: "Quién ve qué, y cómo escribirnos" },
};

export const clubHelpCategories: HelpCategory[] = helpCategories.map((category) => ({
  ...category,
  ...CATEGORIES[category.title],
  articles: category.articles.map((article) => ({
    ...article,
    category: CATEGORIES[article.category]?.title ?? article.category,
    ...GUIDES[article.slug],
  })),
}));

export const clubHelpFaqs = [
  {
    question: "¿Cómo añado a una gimnasta?",
    answer: "Pulsa el «+» de arriba, escribe su nombre y elige su grupo. Desde ese momento sale en sus listas.",
  },
  {
    question: "¿Cómo se pasa lista?",
    answer:
      "En Hoy, abre la clase. Todas empiezan como que vienen: tocas solo a las que faltan y pulsas «Guardar lista».",
  },
  {
    question: "¿Zaltyko cobra las cuotas a las familias?",
    answer:
      "Todavía no. Apuntas tú los pagos que recibes y ves quién debe, cuánto y desde cuándo. Cuando se active, el cobro automático irá incluido en el plan Club sin coste adicional.",
  },
  {
    question: "¿Cómo cambio de plan?",
    answer: ["En Club, abre «Ver el plan y las facturas».", CLUB_SALE_NOTE, "Las cuotas de tus familias van aparte y no se mezclan."]
      .filter(Boolean)
      .join(" "),
  },
];
