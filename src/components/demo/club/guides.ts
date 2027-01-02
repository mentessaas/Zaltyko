/**
 * The short videos that show how each screen is used, with the words that are read in them. They are made in
 * `videos-demo/` (outside the repository) by using this same demo while a made voice tells it; the files are in `public/videos/demo/`.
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
    seconds: 32,
    steps: [
      "Son las cinco y veinte. Abro Zaltyko y la clase que está en el tapiz ya me está esperando.",
      "Todas empiezan como que vienen, así que solo toco a quien falta. Hoy no ha venido Bruna.",
      "Si ha avisado, lo marco aquí. Y si llega tarde, también.",
      "Guardo la lista, y ya está. Han sido dos toques.",
      "Más abajo tengo el resto de la tarde. Y si en el gimnasio no hay cobertura, se guarda en el móvil y se envía sola después.",
    ],
  },
  gimnastas: {
    title: "Encontrar a una gimnasta",
    href: "/demo/gimnastas",
    seconds: 25,
    steps: [
      "Aquí están todas las gimnastas del club, cada una con los colores de su grupo.",
      "Busco a Lola. Escribo su nombre, y aparece.",
      "La toco y se abre su ficha: lo que debe, quién es su familia y si está viniendo.",
      "Y más abajo, cuándo entrena y por qué nivel va.",
      "Si mañana cambia de entrenadora, todo esto sigue aquí.",
    ],
  },
  horario: {
    title: "La semana del club",
    href: "/demo/clases",
    seconds: 24,
    steps: [
      "Esta es la semana del club. Cada grupo lleva su color, y así lo reconozco sin leer.",
      "Paso de día, y veo quién entrena y con quién.",
      "Toco una clase. Desde aquí puedo pasar lista, o cambiarla.",
      "¿Cambia la hora, o la entrenadora? Lo arreglo aquí, para todos los martes.",
    ],
  },
  cobros: {
    title: "Saber quién ha pagado",
    href: "/demo/cuotas",
    seconds: 27,
    steps: [
      "Entro en Cobros, y lo primero que veo es lo que falta. Este mes, trescientos setenta y siete euros.",
      "Y no tengo que buscar: aquí está quién debe, cuánto y desde cuándo.",
      "Toco un grupo, y veo solo el suyo.",
      "Pablo me acaba de pagar en mano. Pulso «Ya ha pagado».",
      "Digo cómo, y lo guardo. Se acabó lo de repasar el Excel por la noche.",
    ],
  },
  semana: {
    title: "Tu semana",
    href: "/demo/semana",
    seconds: 28,
    steps: [
      "Esta pantalla la abro los lunes. Cada semana me dice una sola cosa que hacer por el club.",
      "Hoy toca contestar a Teresa, que pidió una clase de prueba para su hija y sigue esperando.",
      "Y el mensaje ya está escrito, con el grupo donde hay sitio y el día. Lo copio y lo mando.",
      "Le doy a «Ya está hecho». Si tengo cinco minutos más, me da la siguiente. Y si no, por hoy vale.",
    ],
  },
  temporada: {
    title: "La temporada de un grupo",
    href: "/demo/temporada",
    seconds: 37,
    steps: [
      "Base cinco compite en junio. ¿Llegan? Doce de sus trece requisitos, sí.",
      "Zaltyko reparte el año entero: cuándo cargar, cuándo aflojar y cuándo toca control.",
      "Y cada semana, sesión a sesión: qué se hace en cada aparato, y cuántas veces.",
      "Cuando algo ya les sale, cambio su nota, y el plan se rehace desde ahí.",
      "Está en pruebas. Si entrenas, míralo y dinos qué cambiarías.",
    ],
  },
  clase: {
    title: "Prepárame la clase",
    href: "/demo/clase?groupId=dec10000-0000-4000-8000-000000000102",
    seconds: 25,
    steps: [
      "Quedan diez minutos para Iniciación, y no he preparado nada. Pulso «Prepárame la clase».",
      "Ya sabe qué les toca hoy. Puedo cambiar lo que quiero que salga, el tiempo, o el material que tengo.",
      "Y aquí está la clase: con sus partes, sus juegos y sus minutos.",
      "La pongo en el plan, y a entrenar.",
    ],
  },
  biblioteca: {
    title: "Qué es cada elemento",
    href: "/demo/biblioteca",
    seconds: 24,
    steps: [
      "¿Cuánto valía ese elemento? Elijo el aparato, por ejemplo la barra.",
      "Toco uno, y me dice su valor, su número en el Código y qué lo define.",
      "En rítmica, además, cada dificultad lleva el símbolo que escriben los jueces.",
      "Para la entrenadora nueva, y para la duda de última hora.",
    ],
  },
  familia: {
    title: "Lo que ve la familia",
    href: "/demo/familia",
    seconds: 22,
    steps: [
      "Ahora soy la madre de Lola y de Paula. Abro, y veo si hoy entrena.",
      "Tengo dos en el club, y paso de una a otra.",
      "Aquí están sus próximos días. Si un día se anula, lo veo sin preguntar en el grupo.",
      "Y en Cuotas, lo que he pagado y lo que me falta.",
    ],
  },
  // These two have no screen in the demo, which keeps nothing: they were filmed in an invented club and are in «Todo lo que hace».
  campus: {
    title: "Un campus, ya preparado",
    href: "/demo/mas",
    seconds: 61,
    steps: [
      "En Semana Santa no hay clases. Voy a montar un campus, y solo tengo que decir de qué es.",
      "Toco artística, y ya está preparado: las fechas, las horas, el precio y las plazas.",
      "También lo que se hace cada día. Si algo no me encaja, lo cambio. Si me vale, lo publico.",
      "Copio el mensaje, y lo pego en el grupo de las familias.",
      "Ellas abren la página, ven el plan, y se apuntan desde el móvil.",
      "Ponen quién viene, su nombre y un correo. Todavía no se paga nada: primero hay que ver si sale.",
      "Les llega un correo. Pulsan «Confirmar», y la plaza es suya.",
      "Unos días después ya son doce, y el mínimo eran diez. Digo que se hace, y Zaltyko avisa a las familias.",
    ],
  },
  prueba: {
    title: "La prueba se reserva sola",
    href: "/demo/mas",
    seconds: 54,
    steps: [
      "Estoy en mitad de una clase, y una madre me pide una prueba. Le paso mi enlace, y sigo.",
      "Ella elige el deporte, el año en que nació su hija, y si ha hecho gimnasia antes.",
      "Solo ve los grupos que le van, y los días con sitio. Elige uno.",
      "Deja su nombre y su correo, y reserva. Yo no he tenido que contestar a nadie.",
      "Le llega un correo, confirma, y ya tiene su sitio: el día, la hora y qué traer.",
      "Si ese día no puede, lo cambia ella. Y la víspera, Zaltyko se lo recuerda.",
      "¿Y si el grupo está lleno? Entra en la lista de espera. Cuando queda una plaza, Zaltyko le escribe.",
      "Yo solo digo qué grupos se pueden probar, y para qué edades.",
    ],
  },
} as const satisfies Record<string, DemoGuide>;
export type DemoGuideId = keyof typeof DEMO_GUIDES;
export const guideFile = (id: DemoGuideId | "que-es", kind: "mp4" | "jpg") => `/videos/demo/${id}.${kind}`;
