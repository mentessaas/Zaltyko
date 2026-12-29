/**
 * The short videos that show how each screen is used, with the words that are read in them. They are made in
 * `videos-demo/` (outside the repository) by pressing this same demo; the files are in `public/videos/demo/`.
 */
export interface DemoGuide {
  title: string;
  href: string;
  seconds: number;
  steps: readonly string[];
}
export const DEMO_GUIDES = {
  hoy: {
    title: "Pasar lista",
    href: "/demo",
    seconds: 21,
    steps: [
      "Abres Zaltyko y ya está la clase de ahora. Todas empiezan como «viene».",
      "Toca solo a quien falta.",
      "Pulsa «Guardar lista» y sigue entrenando.",
      "Hecho. También funciona sin cobertura en el gimnasio.",
    ],
  },
  gimnastas: {
    title: "Encontrar a una gimnasta",
    href: "/demo/gimnastas",
    seconds: 20,
    steps: [
      "Aquí están todas, con su grupo y si deben algo.",
      "Toca un grupo para ver solo el suyo.",
      "Toca su nombre y se abre su ficha.",
      "Asistencia, cuotas, familia y niveles, en un solo sitio.",
    ],
  },
  horario: {
    title: "La semana del club",
    href: "/demo/clases",
    seconds: 16,
    steps: [
      "Cada grupo tiene su maillot: lo reconoces sin leer.",
      "Toca una clase para ver quién la da y cuántas vienen.",
      "Desde aquí cambias la hora, la entrenadora o la anulas.",
    ],
  },
  cobros: {
    title: "Saber quién ha pagado",
    href: "/demo/cuotas",
    seconds: 20,
    steps: [
      "Lo primero que ves es lo que falta por cobrar.",
      "Toca un grupo y mira quién debe.",
      "¿Te paga en mano? «Ya ha pagado».",
      "Lo confirmas y se quita de la lista. Sin buscar en el Excel.",
    ],
  },
  semana: {
    title: "Tu semana",
    href: "/demo/semana",
    seconds: 19,
    steps: [
      "Cada semana, una sola cosa que hacer por tu club.",
      "El mensaje ya está escrito: lo copias y lo mandas.",
      "«Ya está hecho», y a otra cosa.",
      "Cuando acabas, acabas. No hay una lista infinita.",
    ],
  },
  temporada: {
    title: "La temporada de un grupo",
    href: "/demo/temporada",
    seconds: 19,
    steps: [
      "Dices el nivel y la fecha de la competición. Zaltyko reparte el año.",
      "Arriba, si llegan a tiempo a lo que pide su nivel.",
      "Cada semana, qué hacer en cada aparato y cuántas veces.",
      "¿Ya les sale? Cambias su nota y el plan se rehace.",
    ],
  },
  clase: {
    title: "Prepárame la clase",
    href: "/demo/clase?groupId=dec10000-0000-4000-8000-000000000102",
    seconds: 22,
    steps: [
      "Quedan diez minutos y no has preparado nada.",
      "Pulsa «Prepárame la clase».",
      "Ya sabe qué toca hoy. Cambia lo que quieras: el objetivo, el tiempo o el material.",
      "Te monta la clase entera, por partes y con sus minutos.",
    ],
  },
  biblioteca: {
    title: "Qué es cada elemento",
    href: "/demo/biblioteca",
    seconds: 21,
    steps: [
      "Elige aparato y busca por nombre o por número.",
      "En rítmica, con el símbolo que escriben los jueces.",
      "Toca un elemento: cuánto vale y qué lo define.",
      "Para la entrenadora nueva y para la duda de última hora.",
    ],
  },
  familia: {
    title: "Lo que ve la familia",
    href: "/demo/familia",
    seconds: 16,
    steps: [
      "La madre abre el móvil y ve cuándo le toca a su hija.",
      "Sus próximos días de clase, y si alguno se anula, lo ve aquí.",
      "Las cuotas y lo que falta, sin preguntarte por WhatsApp.",
    ],
  },
} as const satisfies Record<string, DemoGuide>;
export type DemoGuideId = keyof typeof DEMO_GUIDES;
export const guideFile = (id: DemoGuideId | "que-es", kind: "mp4" | "jpg") => `/videos/demo/${id}.${kind}`;
