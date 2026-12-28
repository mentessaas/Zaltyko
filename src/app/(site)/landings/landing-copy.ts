/**
 * Copy of the discipline, country and migration landing pages (stage 3 of the
 * public site, 04-12-2026). Every claim was checked against production code
 * on that date; the comment above each block names where. Keep visible text
 * and structured data identical: the FAQ JSON-LD is built from these arrays.
 */

export type LandingSlug =
  | "gimnasia-artistica"
  | "gimnasia-ritmica"
  | "espana"
  | "mexico"
  | "pasar-de-excel";

export type LandingFaq = { question: string; answer: string };

/** «Claro desde el principio»: what works today and what does not yet. */
export type LandingFact = { kind: "yes" | "not-yet"; text: string };

export type LandingCopy = {
  slug: LandingSlug;
  path: `/${LandingSlug}`;
  /** Short name for the cross links and the footer. */
  linkLabel: string;
  metaTitle: string;
  metaDescription: string;
  /** Huge outlined word behind the hero (aria-hidden). */
  ghost: string;
  /** H1 = titleLead + " " + titleTape (the second part goes on tape). */
  titleLead: string;
  titleTape: string;
  lead: string;
  /** The heading of the redesigned page, when it says it another way. */
  web?: { title: string; lead: string };
  ticks: readonly [string, string, string];
  facts: readonly LandingFact[];
  faqs: readonly LandingFaq[];
  closeTitle: string;
  closeText: string;
};

/**
 * Element library: 1.301 reviewed entries (564 WAG + 737 MAG) in
 * src/modules/element-library/data, applied in production on 27-11-2026 with
 * ZALTYKO_ELEMENT_LIBRARY_ENABLED and ..._DESCRIPTIONS_ENABLED on. Included in
 * every plan (src/lib/plans/catalog.ts, Free: «Niveles, diplomas, guiones de
 * sesión y biblioteca»). Used by level templates and session plan blocks
 * (CatalogElementPicker). Animations are switched off: never mention them.
 */
export const ARTISTIC: LandingCopy = {
  slug: "gimnasia-artistica",
  path: "/gimnasia-artistica",
  linkLabel: "Gimnasia artística",
  metaTitle: "Software para academias de gimnasia artística",
  metaDescription:
    "Biblioteca con los 1.301 elementos del Código de Puntuación 2025-2028, femenino y masculino, niveles con diploma, asistencia y cuotas para tu academia de gimnasia artística.",
  ghost: "1.301",
  titleLead: "Artística,",
  titleTape: "elemento a elemento.",
  lead: "Los 1.301 elementos del Código de Puntuación 2025-2028, femenino y masculino, con su grupo, su valor y una descripción en español. Los añades a tus niveles y al guion de cada sesión.",
  web: {
    title: "El software de tu club de artística",
    lead: "Listas, cuotas y niveles, con los 1.301 elementos del Código 2025-2028 ya dentro.",
  },
  ticks: [
    "Biblioteca incluida también en Gratis",
    "564 elementos femeninos y 737 masculinos",
    "Niveles RFEG 2027 listos para cargar",
  ],
  facts: [
    {
      kind: "yes",
      text: "Elementos de artística femenina y masculina del Código 2025-2028, con número, grupo y valor.",
    },
    {
      kind: "yes",
      text: "Niveles propios con elementos de la biblioteca o escritos por tu equipo, y diploma al pasar de nivel.",
    },
    {
      kind: "yes",
      text: "Elementos de la biblioteca en los bloques del guion de cada sesión.",
    },
    {
      kind: "yes",
      text: "Niveles del programa técnico RFEG 2027 listos para cargar: Base 1 a Base 10 en femenina y Base 1 a Base 5 en masculina.",
    },
    {
      kind: "not-yet",
      text: "Todavía no hay vídeos ni animaciones de cada elemento.",
    },
    {
      kind: "not-yet",
      text: "Zaltyko no está vinculado a ninguna federación ni gestiona licencias ni competiciones.",
    },
  ],
  faqs: [
    {
      question: "¿Vienen cargados los niveles de la RFEG?",
      answer:
        "Sí. Puedes cargar los niveles del programa técnico RFEG 2027: Base 1 a Base 10 en artística femenina y Base 1 a Base 5 en masculina, con lo que pide cada aparato. Se cargan como una copia que puedes editar. Consulta siempre el documento oficial antes de competir: Zaltyko no está afiliado a la RFEG.",
    },
    {
      question: "¿De dónde salen los elementos?",
      answer:
        "Del Código de Puntuación 2025-2028 de gimnasia artística femenina y masculina: de cada elemento tomamos su número, su grupo y su valor. Las descripciones las hemos escrito nosotros en español, con el vocabulario de los gimnasios de España, y están revisadas una a una.",
    },
    {
      question: "¿La biblioteca está en el plan Gratis?",
      answer:
        "Sí. La biblioteca, los niveles, los diplomas y los guiones de sesión están en todos los planes, también en Gratis.",
    },
    {
      question: "¿Puedo crear mis propios niveles?",
      answer:
        "Sí. Cada academia crea sus niveles: eliges sus elementos de la biblioteca o los escribes tú, y marcas cuáles son obligatorios. Cuando una gimnasta tiene todos los obligatorios, la pasas de nivel y sale su diploma.",
    },
  ],
  closeTitle: "Monta tu primer nivel esta tarde",
  closeText:
    "Empieza gratis, busca los elementos en la biblioteca y pasa lista en la pista.",
};

/**
 * Rhythmic: skill levels support the apparatus body/rope/hoop/ball/clubs/
 * ribbon (SKILL_APPARATUS_BY_DISCIPLINE, label «Manos libres» for body). The
 * element library has the 139 body difficulties of the Code (70 jumps, 36
 * balances, 33 rotations; data/fig-rg-2025-2028), which go in a level or a
 * session of any apparatus. Apparatus handling is not in it: never claim it.
 */
export const RHYTHMIC: LandingCopy = {
  slug: "gimnasia-ritmica",
  path: "/gimnasia-ritmica",
  linkLabel: "Gimnasia rítmica",
  metaTitle: "Software para clubes de gimnasia rítmica",
  metaDescription:
    "Niveles por aparato con diploma, grupos y horarios, pase de lista desde el móvil y cuotas de las familias para tu club de gimnasia rítmica.",
  ghost: "ARO",
  titleLead: "Rítmica,",
  titleTape: "aparato a aparato.",
  lead: "Niveles por aparato con su diploma: manos libres, cuerda, aro, pelota, mazas y cinta. Y el horario de cada grupo, el pase de lista y las cuotas de las familias en el mismo sitio.",
  ticks: [
    "Gratis hasta 30 gimnastas",
    "Sin tarjeta",
    "Niveles y diplomas incluidos",
  ],
  facts: [
    {
      kind: "yes",
      text: "Niveles con elementos por aparato, obligatorios u opcionales, y diploma al pasar de nivel.",
    },
    {
      kind: "yes",
      text: "Biblioteca con 139 saltos, equilibrios y rotaciones del Código 2025-2028, cada uno con su símbolo, su valor y una descripción en español.",
    },
    {
      kind: "yes",
      text: "Grupos y conjuntos con su horario, pase de lista desde el móvil y cuotas de cada familia.",
    },
    {
      kind: "not-yet",
      text: "La biblioteca de rítmica todavía no trae los manejos de aparato ni los preacrobáticos: esos los escribe tu equipo.",
    },
    {
      kind: "not-yet",
      text: "Zaltyko no gestiona inscripciones ni resultados de competiciones, y no está vinculado a ninguna federación.",
    },
  ],
  faqs: [
    {
      question: "¿Puedo tener niveles distintos por aparato?",
      answer:
        "Sí. Cada elemento de un nivel lleva su aparato: manos libres, cuerda, aro, pelota, mazas o cinta. Así ves qué ha conseguido cada gimnasta con cada uno.",
    },
    {
      question: "¿Sirve para conjuntos?",
      answer:
        "Sí, como grupo: creas el grupo del conjunto con su horario y sus gimnastas, y pasas lista como en cualquier otra clase.",
    },
    {
      question: "¿Hay biblioteca de elementos de rítmica?",
      answer:
        "Sí. Trae 139 saltos, equilibrios y rotaciones del Código 2025-2028, cada uno con su símbolo, su valor y una descripción en español. Los añades a tus niveles o al guion de una sesión, con el aparato que toque. Los manejos de aparato y los preacrobáticos los escribes tú.",
    },
  ],
  closeTitle: "Tu primer nivel de aro, hoy",
  closeText:
    "Empieza gratis, escribe tus niveles por aparato y pasa lista desde el móvil.",
};

/**
 * Spain: EUR only, Europe/Madrid and Atlantic/Canary
 * (ADMINISTRATIVE_MARKET_REGISTRY.ES), live SaaS checkout enabled, prices with
 * VAT in mainland Spain and the Balearic Islands (catalog FAQ). Library texts
 * use Spanish gym vocabulary (counts computed from the data on 04-12-2026).
 */
export const SPAIN: LandingCopy = {
  slug: "espana",
  path: "/espana",
  linkLabel: "España",
  metaTitle: "Software para academias de gimnasia en España",
  metaDescription:
    "Precios en euros con IVA incluido, la hora de la Península o de Canarias en cada sede y el vocabulario de los gimnasios de España. Empieza gratis.",
  ghost: "29 €",
  titleLead: "Tu club en España,",
  titleTape: "con el precio claro.",
  lead: "Precios en euros con el IVA incluido, la hora de la Península o de Canarias en cada sede, los niveles del programa técnico RFEG 2027 listos para cargar y la biblioteca de artística escrita con el vocabulario de vuestros gimnasios.",
  ticks: ["Gratis hasta 30 gimnastas", "Club: 29\u00a0€ al mes con IVA", "Sin tarjeta"],
  facts: [
    {
      kind: "yes",
      text: "Precios con el IVA incluido en la Península y Baleares.",
    },
    {
      kind: "yes",
      text: "Cada sede con la hora de la Península o de Canarias.",
    },
    {
      kind: "yes",
      text: "Niveles del programa técnico RFEG 2027 listos para cargar en artística: Base 1 a Base 10 en femenina y Base 1 a Base 5 en masculina.",
    },
    { kind: "yes", text: "Atención por correo en español." },
    {
      kind: "not-yet",
      text: "El plan Club será para academias de la Península y Baleares. Si la tuya tributa en Canarias, Ceuta o Melilla, de momento tienes Gratis.",
    },
    {
      kind: "not-yet",
      text: "Zaltyko no cobra a las familias ni les emite facturas: registras tú los pagos que recibes.",
    },
    {
      kind: "not-yet",
      text: "Zaltyko no está vinculado a ninguna federación ni gestiona licencias ni competiciones.",
    },
  ],
  faqs: [],
  closeTitle: "Empieza hoy con tu club",
  closeText:
    "Empieza gratis y sin tarjeta. Prueba Club 30 días cuando quieras.",
};

/** The catalog FAQs reused on the Spain page, by question (price, families, minors). */
export const SPAIN_FAQ_QUESTIONS = [
  "¿Cuánto cuesta? ¿Hay un plan gratis?",
  "¿Zaltyko cobra a las familias?",
  "¿Qué pasa con los datos de los menores?",
] as const;

/**
 * Mexico: MXN only and twelve time zones (ADMINISTRATIVE_MARKET_REGISTRY.MX),
 * live SaaS checkout disabled (COMMERCIAL_MARKET_REGISTRY.MX), no fiscal
 * receipts, no federation features (OwnerSetupForm notice), MX vocabulary
 * layer switched off in production (ZALTYKO_ELEMENT_LIBRARY_LOCAL_VOCABULARY_ENABLED unset).
 */
export const MEXICO: LandingCopy = {
  slug: "mexico",
  path: "/mexico",
  linkLabel: "México",
  metaTitle: "Software para academias de gimnasia en México",
  metaDescription:
    "Grupos, clases, pase de lista y cuotas en pesos mexicanos, con la zona horaria de cada sede. Empieza gratis en México: hasta 30 gimnastas.",
  ghost: "MXN",
  titleLead: "En México,",
  titleTape: "empieza hoy y gratis.",
  lead: "Tu academia trabaja en pesos mexicanos y cada sede con su zona horaria, de Tijuana a Cancún. El plan Gratis ya está abierto: hasta 30 gimnastas y dos personas en el equipo.",
  ticks: ["Gratis hasta 30 gimnastas", "Sin tarjeta", "Cuotas en pesos (MXN)"],
  facts: [
    {
      kind: "yes",
      text: "Cuotas en pesos mexicanos y cada sede con su zona horaria.",
    },
    {
      kind: "yes",
      text: "Grupos, clases, pase de lista, niveles, diplomas y biblioteca en el plan Gratis.",
    },
    {
      kind: "not-yet",
      text: "Todavía no se puede contratar Club desde México. Puedes usar Gratis y probar Club 30 días, sin tarjeta.",
    },
    {
      kind: "not-yet",
      text: "Zaltyko no emite comprobantes fiscales (CFDI) ni cobra a las familias.",
    },
    {
      kind: "not-yet",
      text: "Sin funciones de ninguna federación mexicana, y la biblioteca usa el vocabulario de España.",
    },
  ],
  faqs: [
    {
      question: "¿Cuánto cuesta en México?",
      answer:
        "Puedes usar el plan Gratis sin coste: hasta 30 gimnastas y dos personas en el equipo. Todavía no publicamos precio de Club para México.",
    },
    {
      question: "¿Emite facturas o CFDI?",
      answer:
        "No. Registras a mano los pagos que recibes de cada familia y ves qué está pendiente; Zaltyko no emite comprobantes fiscales.",
    },
    {
      question: "¿Cuándo llegan las funciones para México?",
      answer:
        "No tienen fecha comprometida. Si quieres que prioricemos México, escríbenos desde Contacto y cuéntanos qué necesita tu academia.",
    },
  ],
  closeTitle: "Abre tu academia en pesos",
  closeText:
    "Crea tu cuenta gratis desde México. Si necesitas algo de tu país, cuéntanoslo.",
};

/**
 * Excel import: src/modules/athlete-import. XLSX (first sheet, stored values,
 * no formulas) or CSV (UTF-8 or Windows-1252; `;`, `,` or tab), 1.000 data
 * rows, duplicates by name and date of birth, groups must already exist
 * (GROUP_NOT_FOUND), full groups are skipped (GROUP_FULL), plan limit checked
 * in the preview. Fees, payments and history are not imported (catalog FAQ).
 * Do not state which plan includes it: the public catalog lists it in Club
 * but the code does not gate it.
 */
export const EXCEL: LandingCopy = {
  slug: "pasar-de-excel",
  path: "/pasar-de-excel",
  linkLabel: "Pasar de Excel a Zaltyko",
  metaTitle: "Pasar de Excel a Zaltyko: importa tus gimnastas",
  metaDescription:
    "Sube tu Excel o CSV con gimnastas, tutores y grupo. Vista previa fila a fila, sin duplicados y hasta 1.000 filas de una vez.",
  ghost: ".XLSX",
  titleLead: "Del Excel a Zaltyko,",
  titleTape: "sin teclear de nuevo.",
  lead: "Subes la hoja de tus gimnastas con sus tutores y su grupo. Ves cada fila antes de guardar y las repetidas no se crean dos veces. Hasta 1.000 filas de una vez.",
  ticks: [
    "Excel (.xlsx) o CSV",
    "Hasta 1.000 filas",
    "Vista previa antes de guardar",
  ],
  facts: [
    {
      kind: "yes",
      text: "Gimnastas con su fecha de nacimiento, su grupo y los datos de su tutor.",
    },
    {
      kind: "yes",
      text: "Si tu plan no tiene sitio para todas, la vista previa te lo dice antes de guardar.",
    },
    {
      kind: "not-yet",
      text: "Las cuotas, los pagos y el historial de asistencia no se importan: se quedan en tu Excel.",
    },
    {
      kind: "not-yet",
      text: "Las fórmulas no se calculan: se lee el valor que guardó la hoja.",
    },
  ],
  faqs: [
    {
      question: "¿Qué pasa con las filas repetidas?",
      answer:
        "Si una fila tiene el mismo nombre y la misma fecha de nacimiento que una gimnasta de la academia, se marca como repetida y no se crea de nuevo.",
    },
    {
      question: "¿Sirve el CSV que guarda Excel en español?",
      answer:
        "Sí. Se leen CSV separados por punto y coma, coma o tabulador, guardados en UTF-8 o con la codificación que usa Excel en español.",
    },
    {
      question: "¿Tengo que crear antes los grupos?",
      answer:
        "Sí, si tu Excel trae la columna de grupo: el grupo tiene que existir en Zaltyko con el mismo nombre. Si un grupo está lleno, esa fila se queda fuera y la vista previa te lo dice.",
    },
  ],
  closeTitle: "Trae tu Excel hoy",
  closeText:
    "Crea tu academia, crea tus grupos y sube la hoja. En unos minutos tienes a tus gimnastas dentro.",
};

export const LANDINGS: readonly LandingCopy[] = [
  ARTISTIC,
  RHYTHMIC,
  SPAIN,
  MEXICO,
  EXCEL,
];

/** Element counts per apparatus in the live library (src/modules/element-library/data, 04-12-2026). */
export const LIBRARY_COUNTS = {
  GAF: [
    { apparatus: "Salto", count: 83 },
    { apparatus: "Paralelas asimétricas", count: 178 },
    { apparatus: "Barra de equilibrio", count: 198 },
    { apparatus: "Suelo", count: 105 },
  ],
  GAM: [
    { apparatus: "Suelo", count: 96 },
    { apparatus: "Caballo con arcos", count: 108 },
    { apparatus: "Anillas", count: 139 },
    { apparatus: "Salto", count: 83 },
    { apparatus: "Paralelas", count: 180 },
    { apparatus: "Barra fija", count: 131 },
  ],
} as const;

/** Library entries whose name or description uses each word as a whole word (04-12-2026). */
export const SPANISH_GYM_WORDS = [
  { word: "mortal", entries: 472 },
  { word: "pino", entries: 181 },
  { word: "paloma", entries: 105 },
  { word: "molino", entries: 95 },
  { word: "rondada", entries: 83 },
  { word: "flik-flak", entries: 60 },
  { word: "plancha", entries: 53 },
  { word: "kippe", entries: 34 },
  { word: "vuelta de plantas", entries: 15 },
] as const;

/**
 * RFEG 2027 level templates: src/modules/skill-levels/data/federation/rfeg-2027
 * (GAF «Nivel Base 1–10», programa técnico GAF 2027; GAM «Base 1–5», programa
 * técnico de Base 2027). Importable as an editable copy since 03-12-2026
 * (PR 417, ZALTYKO_FEDERATION_LEVEL_TEMPLATES_ENABLED on in production), not
 * gated by plan. Announced on the artistic landing from 05-12-2026.
 */
export const RFEG_LEVELS = {
  GAF: { label: "Artística femenina", levels: 10 },
  GAM: { label: "Artística masculina", levels: 5 },
} as const;
