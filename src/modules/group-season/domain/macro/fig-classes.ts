import type { App, Sport } from "./programme";

/**
 * SOURCED. What the International Federation asks of each class of its age group programme, edition 1, 2021: a free document that says of itself that
 * it can be recommended to every coach and to every federation. Facts in our own words, with their page; nothing of its text or its drawings.
 * It is the guide of a level that the club writes, in any country, and the programme of whoever does not have another one.
 * OURS: which class goes with each point of our scale.
 */
export interface FigClass {
  /** As it is called there: «P3», for whoever takes part; «HP3», for high performance. */
  id: string;
  /** Where it is on our scale. */
  stage: number;
  /** The age to begin in it, on 31 December of that year. */
  from: number;
  page: number;
  asks: Partial<Record<App, string>>;
  /** In artistic, high performance has a compulsory exercise too. */
  both?: boolean;
}
const MANUAL = "https://www.gymnastics.sport/site/pages/education/agegroup-";
export const FIG_MANUAL: Readonly<Record<Sport, string>> = { gaf: `${MANUAL}wag-manual-e.pdf`, gam: `${MANUAL}mag-manual-e.pdf`, gr: `${MANUAL}rg-manual-e.pdf` };
/** Under this age it does not recommend formal competitions (article 1 of each one). */
export const FIG_YOUNGEST: Readonly<Record<Sport, number>> = { gaf: 7, gam: 8, gr: 7 };

const WOMEN: readonly FigClass[] = [
  {
    id: "P1", stage: 1, from: 7, page: 35,
    asks: {
      VT: "paloma a caer de espaldas en una colchoneta de 80 cm, o mortal adelante en plancha desde el trampolín",
      UB: "una sola banda: vuelta atrás a subir al apoyo, impulso a la horizontal, vuelta atrás y vuelos",
      BB: "voltereta adelante, salto en extensión, medio giro, paso por el pino, balanza y salida de rondada",
      FX: "paloma de una pierna y rueda, spagat, voltereta atrás, pino y voltereta, zancada, arco adelante, medio giro y rondada",
    },
  },
  {
    id: "P2", stage: 3, from: 9, page: 47,
    asks: {
      VT: "paloma, o mortal adelante en plancha desde el trampolín",
      UB: "una sola banda: dos kippes, impulsos a la horizontal, vuelta atrás, vuelos y salida en poltrón",
      BB: "arco atrás, zancada, rueda, medio giro, balanza y salida de mortal adelante",
      FX: "paloma, mortal adelante, voltereta atrás a pino, zancada, giro completo, y rondada con dos flic-flacs",
    },
  },
  {
    id: "P3", stage: 5, from: 9, page: 28,
    asks: {
      VT: "paloma, sola o con medio giro o giro completo, o medio giro en la entrada",
      UB: "balanceo largo, un paso entre bandas, un kippe y la salida",
      BB: "dos elementos de danza unidos, un giro, un acrobático y la salida",
      FX: "un pasaje con dos elementos de danza, un mortal, un elemento con 150° de apertura y la salida",
    },
  },
  {
    id: "P4", stage: 7, from: 12, page: 29,
    asks: {
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada, o Yurchenko",
      UB: "balanceo con medio giro a la altura de la banda, un circular en la misma banda, un paso entre bandas y la salida",
      BB: "dos elementos de danza unidos, un giro sobre un pie, un acrobático y la salida",
      FX: "un pasaje con dos elementos de danza, un mortal, un elemento con 180° de apertura y la salida",
    },
  },
  {
    id: "HP3", stage: 8, from: 11, page: 30, both: true,
    asks: {
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada, Tsukahara o Yurchenko",
      UB: "balanceo con medio giro al pino, un circular de valor B, un paso entre bandas del Código y la salida",
      BB: "dos elementos de danza unidos, un giro completo, una serie acrobática con un vuelo y la salida",
      FX: "un pasaje de danza, un acrobático adelante, otro atrás y la salida con mortal",
    },
  },
  {
    id: "HP4", stage: 9, from: 13, page: 31, both: true,
    asks: {
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada con giro en la salida, Tsukahara o Yurchenko",
      UB: "balanceo con medio giro al pino, un circular de valor B, un paso entre bandas del Código y la salida",
      BB: "dos elementos de danza unidos, un giro completo, una serie acrobática con dos vuelos y la salida",
      FX: "un pasaje de danza; una línea con dos mortales; además, un doble mortal o un mortal con giro completo; y la salida con un mortal de valor B",
    },
  },
];
const MEN: readonly FigClass[] = [
  {
    id: "P1", stage: 1, from: 8, page: 34,
    asks: {
      FX: "voltereta lanzada, rueda, voltereta atrás, spagat lateral 2 s, pino 1 s y rondada",
      PH: "cinco molinos en la seta",
      SR: "suspensión invertida carpada y vela, 2 s cada una, y tres vuelos",
      VT: "paloma a caer de espaldas en una colchoneta de 80 cm, o mortal adelante en plancha desde el trampolín",
      PB: "ángulo abierto y ángulo, 2 s cada uno, balanceos y salida lateral",
      HB: "vuelta canaria al apoyo, impulso a la horizontal, vuelta atrás y vuelos",
    },
  },
  {
    id: "P2", stage: 3, from: 10, page: 44,
    asks: {
      FX: "paloma, mortal adelante, spagat 2 s, subir al pino, dos ruedas, balanza 2 s, y rondada con flic-flac",
      PH: "en la seta: molinos, medio spindle y un molino con giro",
      SR: "subida al apoyo, ángulo 2 s, pino de hombros 2 s, dislocación adelante y salida de mortal atrás en plancha",
      VT: "paloma, o mortal adelante en plancha desde el trampolín",
      PB: "vuelos en suspensión, carpa invertida 2 s, subida atrás desde los brazos, ángulo 2 s, ángulo en V, paso por el pino y salida con medio giro",
      HB: "subida atrás al apoyo, vuelta atrás, vuelo con medio giro y kippe",
    },
  },
  {
    id: "P3", stage: 5, from: 10, page: 28,
    asks: {
      FX: "un elemento no acrobático, un acrobático adelante, otro atrás y la salida",
      PH: "un elemento de molino, uno de una pierna y la salida",
      SR: "ángulo, un kippe o un elemento de balanceo y la salida",
      VT: "paloma, sola o con medio giro o giro completo, o medio giro en la entrada",
      PB: "un elemento en el apoyo, uno en suspensión o en apoyo braquial y la salida",
      HB: "balanceo largo, un kippe y la salida",
    },
  },
  {
    id: "P4", stage: 7, from: 13, page: 29,
    asks: {
      FX: "un elemento no acrobático, un acrobático adelante, otro atrás y la salida",
      PH: "un giro de 90°, una tijera y la salida por wende o por el pino",
      SR: "un kippe o un elemento de balanceo, un mantenimiento de fuerza que no sea el ángulo y la salida",
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada, o Yurchenko",
      PB: "pino 2 s, un elemento en suspensión y la salida",
      HB: "balanceo con medio giro a la altura de la barra, un circular cerca de la barra y la salida con mortal",
    },
  },
  {
    id: "HP3", stage: 8, from: 12, page: 30, both: true,
    asks: {
      FX: "un elemento no acrobático, un acrobático adelante, otro atrás y la salida",
      PH: "una tijera o un paso de una pierna, un molino en cada parte del caballo, dos molinos en un arco y la salida",
      SR: "un balanceo por el pino, un mantenimiento de fuerza que no sea el ángulo, subir al pino 2 s y la salida",
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada, Tsukahara o Yurchenko",
      PB: "un elemento en el apoyo, uno en suspensión, uno por debajo de las bandas y la salida",
      HB: "balanceo largo, un circular cerca de la barra y la salida",
    },
  },
  {
    id: "HP4", stage: 9, from: 14, page: 31, both: true,
    asks: {
      FX: "un elemento no acrobático, un acrobático adelante, otro atrás y la salida",
      PH: "una tijera o un paso de una pierna, un desplazamiento de un tercio, dos molinos en un arco y la salida",
      SR: "un balanceo al pino 2 s, un mantenimiento de fuerza que no sea el ángulo, subir al pino 2 s y la salida",
      VT: "paloma, sola, con giros o con mortal adelante, medio giro en la entrada con giro en la salida, Tsukahara o Yurchenko",
      PB: "un elemento en el apoyo, uno en suspensión, uno por debajo de las bandas y la salida",
      HB: "balanceo largo, un circular cerca de la barra y la salida",
    },
  },
];
/** Page 20, and page 18: alone, only in high performance; P1 to P4, in a group. */
const TECHNIQUE = "un elemento de cada grupo técnico";
const ALONE: readonly FigClass[] = [
  {
    id: "HP2", stage: 2, from: 9, page: 20,
    asks: { DB: "tres dificultades corporales, una de cada grupo y una con la mano menos hábil, y una onda", AP: `un riesgo con una rotación y ${TECHNIQUE}`, EJ: "dos combinaciones de pasos de danza y tres acrobacias" },
  },
  {
    id: "HP3", stage: 4, from: 11, page: 20,
    asks: { DB: "cuatro dificultades corporales, mínimo una de cada grupo y dos con la mano menos hábil, y una onda", AP: `un riesgo, una dificultad de aparato y ${TECHNIQUE}`, EJ: "dos combinaciones de pasos de danza y dos acrobacias" },
  },
  {
    id: "HP4", stage: 6, from: 13, page: 20,
    asks: { DB: "cuatro dificultades corporales, mínimo una de cada grupo y dos con la mano menos hábil, y una onda", AP: `dos riesgos, dos dificultades de aparato y ${TECHNIQUE}`, EJ: "dos combinaciones de pasos de danza" },
  },
];
const TOGETHER: readonly FigClass[] = [
  { id: "P1", stage: 0, from: 7, page: 20, asks: { DB: "a manos libres, tres dificultades corporales, una de cada grupo, y una onda", CJ: "tres colaboraciones", EJ: "dos combinaciones de pasos de danza y dos acrobacias" } },
  {
    id: "P2", stage: 2, from: 9, page: 20,
    asks: { DB: "tres dificultades corporales, una de cada grupo, y una onda", AP: TECHNIQUE, CJ: "tres colaboraciones, otra con rotación y un intercambio", EJ: "una combinación de pasos de danza y tres acrobacias" },
  },
  {
    id: "HP3", stage: 4, from: 11, page: 20,
    asks: { DB: "tres dificultades corporales, una de cada grupo, y una onda", AP: `un riesgo y ${TECHNIQUE}`, CJ: "tres colaboraciones, otras tres con rotación y dos intercambios", EJ: "una combinación de pasos de danza" },
  },
  {
    id: "HP4", stage: 6, from: 13, page: 20,
    asks: { DB: "cuatro dificultades corporales, mínimo una de cada grupo", AP: `un riesgo y ${TECHNIQUE}`, CJ: "tres colaboraciones, otras cuatro con rotación y dos intercambios", EJ: "una combinación de pasos de danza" },
  },
];
export const figClasses = (sport: Sport, five = false): readonly FigClass[] => (sport === "gaf" ? WOMEN : sport === "gam" ? MEN : five ? TOGETHER : ALONE);
/** The class that goes with a point of the scale: the first one that is not below it, and from the last one on, the last one. */
export function figClassAt(sport: Sport, stage: number, five = false): FigClass {
  const all = figClasses(sport, five);
  return all.find((one) => one.stage >= stage) ?? all.at(-1)!;
}
