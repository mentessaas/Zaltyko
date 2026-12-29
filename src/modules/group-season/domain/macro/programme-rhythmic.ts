/**
 * What the RFEG asks for in the Base levels of rhythmic in 2027, as facts and in our words (ADR-0029). Three documents: technical requirements
 * (E), technical rules (N) and apparatus 2025–2028 (A), and where they say nothing, the FIG Code for juniors, which is what they send to.
 * SOURCED: numbers, years, apparatus, times and names of the apparatus groups. OURS: the element that is proposed in each place, `g` and `after`.
 */
import type { Level, Skill, Spec } from "./programme";
import { FOR_ALL_MEXICO, MEXICO } from "./programme-mexico";

export const RHYTHMIC_APPARATUS = ["libres", "cuerda", "aro", "pelota", "mazas", "cinta"] as const;
export type RhythmicApparatus = (typeof RHYTHMIC_APPARATUS)[number];
export const RHYTHMIC_WORDS: Record<RhythmicApparatus, string> = {
  libres: "Manos libres",
  cuerda: "Cuerda",
  aro: "Aro",
  pelota: "Pelota",
  mazas: "Mazas",
  cinta: "Cinta",
};
export type Kind = "individual" | "conjunto";
/** Whose categories they are: the RFEG, or the Mexican federation (programme-mexico.ts). */
export type Rhythmic = "ES" | "MX";

export interface Category {
  name: string;
  /** Years of birth in 2027, as they are said. */
  born: string;
  /** Page of the technical requirements. */
  page: number;
  time: string;
  /** Seconds of the longest routine. */
  seconds: number;
  /** Body difficulties: how many at most, and what each one can be worth. */
  db: number;
  cap?: string;
  /** Apparatus difficulties, from one to so many, and risks at most. */
  da: number;
  r: number;
  /** Of a group: exchanges and collaborations. */
  de?: number;
  dc?: readonly [number, number];
  throws?: number;
  /** How far apart they are in an exchange. */
  metres?: number;
  /** Where one rotation is enough for a risk, and what else it says of them. */
  risk?: string;
  /** What they compete with in 2027: in the national championship and in the Copa Base. */
  apparatus: RhythmicApparatus;
  cup?: RhythmicApparatus;
  /** With what they begin, when it is more than one. */
  usual?: readonly RhythmicApparatus[];
  /** With free hands, where it is another count: difficulties and risks at most. */
  free?: { db: number; r: number };
  stage: number;
  jumps: readonly string[];
  balances: readonly string[];
  turns: readonly string[];
}

/** Requirements, pages 2 to 4; rules, pages 27, 28, 36 and 37; apparatus, page 6. */
const INDIVIDUAL: readonly Category[] = [
  { name: "Prebenjamín", born: "2019", page: 2, time: "de 1:00 a 1:15", seconds: 75, db: 5, cap: "0,50", da: 5, r: 2, apparatus: "libres", cup: "cuerda", stage: 0, jumps: ["1.2702", "1.901"], balances: ["2.202", "2.101"], turns: ["3.101", "3.1501"] },
  { name: "Benjamín", born: "2018", page: 3, time: "de 1:00 a 1:15", seconds: 75, db: 5, cap: "0,60", da: 6, r: 2, apparatus: "libres", cup: "pelota", stage: 1, jumps: ["1.2103", "1.2702"], balances: ["2.902", "2.202"], turns: ["3.101", "3.1501"] },
  { name: "Alevín", born: "2016 y 2017", page: 4, time: "de 1:10 a 1:20", seconds: 80, db: 6, cap: "0,60", da: 8, r: 3, apparatus: "aro", cup: "mazas", stage: 3, jumps: ["1.2103", "1.3203"], balances: ["2.303", "2.902"], turns: ["3.203", "3.101"] },
  { name: "Infantil", born: "2014 y 2015", page: 4, time: "de 1:15 a 1:30", seconds: 90, db: 6, da: 12, r: 3, apparatus: "pelota", cup: "cuerda", stage: 4, jumps: ["1.2404", "1.3203"], balances: ["2.703", "2.303"], turns: ["3.303", "3.203"] },
  { name: "Cadete", born: "2012 y 2013", page: 4, time: "de 1:15 a 1:30", seconds: 90, db: 6, da: 12, r: 3, apparatus: "mazas", cup: "aro", stage: 5, jumps: ["1.2305", "1.3504"], balances: ["2.703", "2.1003"], turns: ["3.1203", "3.303"] },
  { name: "Juvenil", born: "2011 y antes", page: 4, time: "de 1:15 a 1:30", seconds: 90, db: 6, da: 12, r: 3, apparatus: "aro", cup: "cinta", stage: 6, jumps: ["1.2305", "1.3504"], balances: ["2.705", "2.1003"], turns: ["3.1203", "3.1602"] },
];
/** Requirements, pages 7 to 10; rules, pages 30 to 34; apparatus, page 7. */
const GROUP: readonly Category[] = [
  { ...INDIVIDUAL[0]!, born: "2019 y 2020", page: 7, time: "de 1:45 a 2:00", seconds: 120, da: 0, r: 0, de: 0, dc: [4, 6], throws: 0, cup: undefined },
  { ...INDIVIDUAL[1]!, born: "2018 y 2019", page: 8, time: "de 1:45 a 2:00", seconds: 120, da: 0, r: 0, de: 0, dc: [4, 7], throws: 0, cup: undefined },
  { ...INDIVIDUAL[2]!, born: "de 2016 a 2018", page: 9, time: "de 1:45 a 2:00", seconds: 120, db: 5, da: 0, r: 1, de: 2, dc: [6, 8], throws: 2, apparatus: "pelota", cup: undefined },
  { ...INDIVIDUAL[3]!, born: "de 2014 a 2016", page: 9, time: "de 1:45 a 2:00", seconds: 120, da: 0, r: 1, de: 3, dc: [6, 8], throws: 2, apparatus: "cuerda", cup: undefined },
  { ...INDIVIDUAL[4]!, born: "de 2012 a 2014", page: 10, time: "de 2:15 a 2:30", seconds: 150, da: 0, r: 1, de: 3, dc: [6, 10], throws: 2, apparatus: "aro", cup: undefined },
  { ...INDIVIDUAL[5]!, born: "2012 y antes", page: 10, time: "de 2:15 a 2:30", seconds: 150, da: 0, r: 1, de: 3, dc: [6, 10], throws: 2, apparatus: "aro", cup: undefined },
];
export const CATEGORIES: Record<Kind, readonly Category[]> = { individual: INDIVIDUAL, conjunto: GROUP };
export const categoriesOf = (of: Rhythmic): Record<Kind, readonly Category[]> => (of === "MX" ? MEXICO : CATEGORIES);

const db = (group: 1 | 2 | 3, after: string, more: Partial<Skill>): Skill => ({ name: "", family: "base", g: 2, after: [after], pick: { from: "rhythmic", groups: [group], values: [] }, ...more });

/** The groups of each apparatus in the Code (pages 29 to 33, and 127 of rope for juniors), from the first ones to learn to the high throw. */
const HANDLING: Record<Exclude<RhythmicApparatus, "libres">, ReadonlyArray<readonly [name: string, g: 1 | 2 | 3 | 4, after?: number]>> = {
  cuerda: [
    ["Saltar por dentro de la cuerda, tres seguidos", 1],
    ["Rotaciones de la cuerda, abierta y doblada", 1],
    ["Échappé: soltar un extremo y volver a cogerlo", 2, 1],
    ["Paso por dentro de la cuerda abierta, con un salto grande", 2, 0],
    ["Espirales con un extremo libre", 2, 2],
    ["Lanzamiento alto y recogida con un extremo en cada mano", 3, 2],
  ],
  aro: [
    ["Rodar el aro por el suelo y recogerlo", 1],
    ["Rotaciones del aro alrededor de la mano", 1],
    ["Paso por dentro del aro", 1],
    ["Rotación del aro sobre su eje, en el suelo y en la mano", 2, 1],
    ["Rodamiento grande del aro por el cuerpo", 3, 0],
    ["Lanzamiento alto y recogida del aro", 3, 1],
  ],
  pelota: [
    ["Botes de la pelota, tres seguidos", 1],
    ["Rotaciones de las manos alrededor de la pelota", 1],
    ["Ocho con la pelota y círculos de brazo", 2, 1],
    ["Rodamiento grande de la pelota por el cuerpo", 3, 1],
    ["Recogida de la pelota con una mano", 2, 0],
    ["Lanzamiento alto y recogida de la pelota con una mano", 3, 4],
  ],
  mazas: [
    ["Golpeos rítmicos de las mazas", 1],
    ["Círculos pequeños con una maza en cada mano", 2],
    ["Molinos con las mazas", 3, 1],
    ["Lanzamiento pequeño de las dos mazas, con giro", 3, 1],
    ["Movimientos asimétricos de las dos mazas", 3, 1],
    ["Lanzamiento alto y recogida de las mazas", 3, 1],
  ],
  cinta: [
    ["Serpentinas, tres ondas o más", 1],
    ["Espirales, tres vueltas o más", 2],
    ["Paso por dentro del dibujo de la cinta", 2, 1],
    ["Échappé: el estilete gira en el aire", 3, 0],
    ["Boomerang: soltar, tirar del extremo y recoger", 3, 3],
    ["Lanzamiento alto y recogida de la cinta", 4, 3],
  ],
};
const HANDLED = Object.entries(HANDLING) as Array<[Exclude<RhythmicApparatus, "libres">, (typeof HANDLING)["aro"]]>;

export const RHYTHMIC_SKILL: Record<string, Skill> = {
  "gj-base": { name: "Batida, vuelo y recepción de los saltos", family: "base", g: 1 },
  "gb-base": { name: "Relevé mantenido, 5 s con cada pierna", family: "base", g: 1 },
  "gr-base": { name: "Medio giro en passé, en relevé", family: "base", g: 1 },
  "gj-1": db(1, "gj-base", { name: "Primer salto" }),
  "gj-2": db(1, "gj-base", { name: "Segundo salto" }),
  "gj-3": db(1, "gj-base", { name: "Tercer salto" }),
  "gb-1": db(2, "gb-base", { name: "Primer equilibrio" }),
  "gb-2": db(2, "gb-base", { name: "Segundo equilibrio" }),
  "gb-3": db(2, "gb-base", { name: "Tercer equilibrio" }),
  "gr-1": db(3, "gr-base", { name: "Primera rotación" }),
  "gr-2": db(3, "gr-base", { name: "Segunda rotación" }),
  // Code, page 107: eight seconds with the apparatus always moving.
  "gs-1": { name: "Primera combinación de pasos de danza, 8 s", family: "danza", g: 2 },
  "gs-2": { name: "Segunda combinación de pasos de danza, 8 s, con otro carácter", family: "danza", g: 2, after: ["gs-1"] },
  // Code, page 109: two at least, and 0.30 for each one that is missing.
  "gs-dinamica": { name: "Dos cambios de ritmo claros, con la música", family: "danza", g: 2, after: ["gs-1"] },
  "gk-rot": { name: "Chaînés, voltereta y rueda: dos rotaciones seguidas, sin aparato", family: "acro", g: 2 },
  ...Object.fromEntries(HANDLED.flatMap(([app, all]) => all.map(([name, g, after], i): [string, Skill] => [`ga-${app}-${i}`, { name, family: "base", g, ...(after === undefined ? {} : { after: [`ga-${app}-${after}`] }) }]))),
  // Code, page 56: what makes a difficulty of an element of the apparatus.
  ...Object.fromEntries(
    HANDLED.flatMap(([app, all]): Array<[string, Skill]> => [
      [`ga-${app}-6`, { name: `Dificultad con ${withThe(app)}: el elemento que elijas, con dos criterios a la vez, como fuera de la vista y sin manos`, family: "base", g: 2, after: [`ga-${app}-${all.findIndex(([, g]) => g === 1)}`] }],
      [`ga-${app}-7`, { name: `Dificultad con ${withThe(app)}: recoger de un lanzamiento alto con el elemento que elijas, y un criterio en los dos`, family: "base", g: 2, after: [`ga-${app}-5`] }],
    ])
  ),
  // Code, page 42: a high throw, two whole rotations under it and the catch.
  ...Object.fromEntries(
    HANDLED.flatMap(([app]): Array<[string, Skill]> => [
      // Mexico, page 1: in Clase V, one rotation.
      [`gk-${app}-0`, { name: `Riesgo con ${withThe(app)}: lanzamiento alto, una rotación y recogida`, value: "0,20", family: "acro", g: 2, after: [`ga-${app}-5`] }],
      [`gk-${app}-1`, { name: `Riesgo con ${withThe(app)}: lanzamiento alto, dos rotaciones y recogida`, value: "0,20", family: "acro", g: 2, after: ["gk-rot", `ga-${app}-5`] }],
      [`gk-${app}-2`, { name: `Segundo riesgo con ${withThe(app)}, con otra rotación`, value: "0,20", family: "acro", g: 2, after: [`gk-${app}-1`] }],
    ])
  ),
  "gc-union": { name: "Una dificultad de cada grupo, las cinco a la vez", family: "base", g: 2 },
  "gc-forma": { name: "Seis formaciones distintas, sin perder las distancias", family: "base", g: 2 },
  "gc-cc-1": { name: "Colaboración sin rotación, con las cinco", family: "base", g: 2 },
  "gc-cc-2": { name: "Segunda colaboración sin rotación", family: "base", g: 1 },
  "gc-cc-3": { name: "Tercera colaboración sin rotación", family: "base", g: 2, after: ["gc-cc-1"] },
  "gc-cr-1": { name: "Colaboración con rotación del cuerpo", family: "base", g: 2, after: ["gk-rot"] },
  "gc-cr-2": { name: "Segunda colaboración con rotación", family: "base", g: 2, after: ["gk-rot"] },
  "gc-cr-3": { name: "Tercera colaboración con rotación", family: "base", g: 2, after: ["gc-cr-1"] },
  "gc-la-1": { name: "Colaboración con lanzamiento o recogida múltiple", family: "base", g: 2, after: ["gc-de-1"] },
  "gc-la-2": { name: "Segunda colaboración con lanzamiento o recogida múltiple", family: "base", g: 2, after: ["gc-de-1"] },
  "gc-la-3": { name: "Tercera colaboración con lanzamiento o recogida múltiple", family: "base", g: 2, after: ["gc-la-1"] },
  "gc-de-1": { name: "Primer intercambio, de las cinco", family: "base", g: 1 },
  "gc-de-2": { name: "Segundo intercambio, a más distancia", family: "base", g: 2, after: ["gc-de-1"] },
  "gc-de-3": { name: "Tercer intercambio, con una dificultad", family: "base", g: 2, after: ["gc-de-1"] },
  "gc-de-4": { name: "Cuarto intercambio, con otra dificultad", family: "base", g: 2, after: ["gc-de-2"] },
};
function withThe(app: RhythmicApparatus): string {
  return { libres: "", cuerda: "la cuerda", aro: "el aro", pelota: "la pelota", mazas: "las mazas", cinta: "la cinta" }[app];
}

/** Requirements, page 7 and 11; Code, pages 107 and 109, and for juniors, pages 126 and 227. */
const FOR_ALL_SPAIN: Record<Kind, readonly string[]> = {
  individual: [
    "Menos de 3 dificultades corporales: −0,30",
    "Sin salto, sin equilibrio o sin rotación: −0,30 por cada grupo que falte",
    "Más de un equilibrio de giro lento: −0,30",
    "Dificultad de más valor que el permitido: no cuenta; en las rotaciones cuenta hasta el máximo",
    "Dos combinaciones de pasos de danza de 8 s, y dos cambios de ritmo o efectos con la música, por el Código júnior: −0,30 por cada uno que falte",
  ],
  conjunto: [
    "Cinco gimnastas, y hasta dos reservas",
    "Menos de 3 dificultades sin intercambio: −0,30",
    "Sin salto, sin equilibrio o sin rotación: −0,30 por cada grupo que falte. Una de cada grupo, las cinco a la vez: si no, −0,30",
    "Menos intercambios de los que se piden: −0,30",
    "Cada colaboración que falte: −0,30",
    "Dos combinaciones de pasos de danza de 8 s, y dos cambios de ritmo o efectos con la música, por el Código júnior: −0,30 por cada uno que falte",
  ],
};
export const FOR_ALL_RHYTHMIC: Record<Rhythmic, Record<Kind, readonly string[]>> = { ES: FOR_ALL_SPAIN, MX: FOR_ALL_MEXICO };

const req = (code: string, id: string, choice?: string) => ({ code, skills: [id], ...(choice ? { choice } : {}) });

/** One category with the exercises that this group prepares. */
export function rhythmicLevel(kind: Kind, n: number, exercises?: readonly RhythmicApparatus[], of: Rhythmic = "ES"): Level {
  const one = categoriesOf(of)[kind][n]!;
  const mexico = of === "MX";
  const mine = exercises?.length ? exercises : (one.usual ?? [one.apparatus]);
  const held = mine.filter((app): app is Exclude<RhythmicApparatus, "libres"> => app !== "libres");
  const group = kind === "conjunto";
  /** Who competes with free hands handles something every day too: what the Copa Base asks for, or what comes in the next category. Not judged. */
  const practice: ReadonlyArray<Exclude<RhythmicApparatus, "libres">> = held.length ? held : ["cuerda", "pelota"];
  /** With exchanges there is less room for difficulties without them: one of each group. */
  const free = one.free && mine.includes("libres") ? one.free : undefined;
  const alone = one.de ? Math.min(4, one.db - one.de) : Math.max(held.length || !free ? one.db : 0, free?.db ?? 0);
  const cap = one.cap ? `Cada una, hasta ${one.cap}` : "Cada una, sin límite de valor";
  const DB: Spec = {
    gear: [
      free && !held.length ? `Hasta ${free.db} dificultades` : `Hasta ${one.db} dificultades${one.de ? ", con los intercambios" : ""}`,
      ...(free && held.length && free.db !== one.db ? [`A manos libres, hasta ${free.db}`] : []),
      cap,
      "Mínimo un salto, un equilibrio y una rotación",
    ],
    ...(one.cap ? { vd: one.cap } : {}),
    d: "La nota suma sus valores",
    bonus: [],
    reqs: [
      req("Salto", "gj-1"),
      ...(alone > 3 ? [req("Salto", "gj-2")] : []),
      ...(alone > 6 ? [req("Salto", "gj-3")] : []),
      req("Equilibrio", "gb-1"),
      ...(alone > 4 ? [req("Equilibrio", "gb-2")] : []),
      ...(alone > 7 ? [req("Equilibrio", "gb-3")] : []),
      req("Rotación", "gr-1"),
      ...(alone > 5 ? [req("Rotación", "gr-2")] : []),
    ],
  };
  const AP: Spec = {
    gear: !held.length
      ? ["No se juzga: se compite a manos libres", one.cup && !group ? "Para la Copa Base y para el año que viene" : "Para el año que viene"]
      : group
        ? [`${mine.map((app) => RHYTHMIC_WORDS[app]).join(" y ")}, cinco iguales`]
        : [`De 1 a ${one.da} dificultades de aparato`, `Hasta ${one.r} riesgos${free && free.r !== one.r ? `, y a manos libres, hasta ${free.r}` : ""}`, ...(one.risk ? [one.risk] : [])],
    d: held.length && !group ? "Los elementos de aparato, y con ellos las dificultades" : "Los elementos de aparato",
    bonus: [],
    reqs: held.length
      ? held.flatMap((app) => [
          ...HANDLING[app].map((_, i) => req("Base", `ga-${app}-${i}`)),
          // Of the Mexican programme, a risk too in the routine with free hands: two rotations in a row.
          ...(free && app === held[0] ? [req("R", "gk-rot", "a manos libres")] : []),
          ...(group ? [] : [req("DA", `ga-${app}-6`), req("DA", `ga-${app}-7`), req("R", `gk-${app}-${one.risk ? 0 : 1}`, one.r > 2 ? "no es obligatorio: suma, y con uno se empieza" : "no es obligatorio: suma")]),
        ])
      : practice.flatMap((app) => HANDLING[app].flatMap(([, g], i) => (g <= (one.stage ? 2 : 1) && i < 3 ? [req("Base", `ga-${app}-${i}`)] : []))),
    comp: group || !held.length || one.r < 3 ? [] : held.map((app) => `gk-${app}-2`),
  };
  const CJ: Spec = {
    gear: [`De ${one.dc?.[0]} a ${one.dc?.[1]} colaboraciones`, ...(one.de ? [`${mexico ? "" : "Mínimo "}${one.de} intercambios${one.metres ? `, a ${one.metres} metros` : ""}`] : ["Sin intercambios"])],
    d: "Lo que hacen juntas",
    bonus: [],
    reqs: [
      req("Unísono", "gc-union"),
      req("Dibujo", "gc-forma", "el número es nuestro"),
      ...Array.from({ length: one.de ?? 0 }, (_, i) => req("DE", `gc-de-${i + 1}`)),
      req("CC", "gc-cc-1"),
      req("CC", "gc-cc-2"),
      ...(one.throws === 3 ? [req("CC", "gc-cc-3")] : []),
      req("CR", "gc-cr-1"),
      req("CR", "gc-cr-2"),
      ...(one.throws === 3 ? [req("CR", "gc-cr-3")] : []),
      ...Array.from({ length: one.throws ?? 0 }, (_, i) => req("Lanz.", `gc-la-${i + 1}`)),
    ],
  };
  const EJ: Spec = {
    gear: [`Dura ${one.time}`, ...mine.map((app) => RHYTHMIC_WORDS[app])],
    d: "Dos combinaciones de pasos de danza",
    bonus: [],
    reqs: [req("S", "gs-1"), req("S", "gs-2"), req("Música", "gs-dinamica", "o efectos con la música")],
  };
  return {
    id: mexico ? one.name : `${group ? "Conj." : "Ind."} ${one.name}`,
    name: mexico ? one.name : `${one.name} Base${group ? ", conjunto" : ""}`,
    ...(mexico ? { by: "fmg" as const } : {}),
    sport: "gr",
    stage: one.stage,
    page: one.page,
    time: one.time,
    kind: "obligatorio",
    apps: ["DB", "AP", ...(group ? (["CJ"] as const) : []), "EJ"],
    exercises: mine.map((app) => RHYTHMIC_WORDS[app]),
    handles: practice.map((app) => RHYTHMIC_WORDS[app]),
    seconds: one.seconds,
    group,
    propose: Object.fromEntries(
      ([["gj", one.jumps], ["gb", one.balances], ["gr", one.turns]] as const).flatMap(([id, figs]) => figs.map((fig, i) => [`${id}-${i + 1}`, fig]))
    ),
    spec: { DB, AP, CJ, EJ },
  };
}
/** The categories of one kind, each one with what it competes with; the one of this group, with its own exercises. */
export const rhythmicLevels = (kind: Kind, n: number, exercises?: readonly RhythmicApparatus[], of: Rhythmic = "ES"): readonly Level[] =>
  categoriesOf(of)[kind].map((_, i) => rhythmicLevel(kind, i, i === n ? exercises : undefined, of));
