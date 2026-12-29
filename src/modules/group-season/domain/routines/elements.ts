/**
 * The elements that a routine of a Base level can have, with what a D judge looks at. Number and value: FIG Code of Points, women's
 * artistic 2025–2028 (cover of 14 October 2026), or the RFEG programme when there is no number. Names in our words (ADR-0029).
 * tests/group-season-routines.test.ts compares them with the library.
 */
import type { WomensApp } from "../macro/programme";

export type Kind = "acro" | "danza" | "otro";
export type Value = "A" | "B" | "C" | "D";
/** The place an element can take: one is only changed for another of its class. */
export type Cls =
  | "entrada"
  | "salto"
  | "giro"
  | "acro"
  | "salida"
  | "barra"
  | "cambio"
  | "impulso"
  | "enlace atrás"
  | "enlace adelante"
  | "mortal atrás"
  | "mortal adelante"
  | "rueda";
/** The apparatus with a routine: a vault is only one element. */
export type Free = Exclude<WomensApp, "VT">;
export const FREE_APPS = ["UB", "BB", "FX"] as const satisfies readonly Free[];
export interface El {
  id: string;
  fig?: string;
  value?: Value;
  name: string;
  kind: Kind;
  cls: Cls;
  tags: ReadonlySet<string>;
  app: Free;
  /** Only in these levels: the programme gives it a value that the Code does not. */
  only?: readonly string[];
}
type Row = [id: string, value: Value | "", name: string, cls: Cls, tags?: string, only?: string];
/**
 * What each tag says. split: 180°, cross or side, or straddle. leap: it travels and takes off from one foot. ad, lat, at: forwards,
 * sideways, backwards. vuelo: flight. mortal: salto. circ: circle at 45° at least; circv: to handstand. sube, baja: change of bar.
 * r-…: same root (COP 11.2). An id with `x-` has no value, one with `p-` has the one that the programme gives it.
 */
const ROWS: Record<Free, Row[]> = {
  BB: [
    ["x-entrada", "", "Apoyo facial y pierna a horcajadas", "entrada", "otro"],
    ["1.101", "A", "Zancada a arabesca", "entrada", "danza"],
    ["1.108", "A", "Rueda a apoyo de pecho", "entrada", "acro"],
    ["1.201", "B", "Salto split de entrada", "entrada", "danza"],
    ["1.207", "B", "Salto a rol adelante", "entrada", "acro rol"],
    ["1.210", "B", "Vertical mantenida 2 s, de entrada", "entrada", "acro"],
    ["1.214", "B", "Rueda de entrada", "entrada", "acro"],
    ["1.401", "D", "Zancada con cambio, de entrada", "entrada", "danza"],
    ["x-ext", "", "Salto en extensión", "salto"],
    ["x-agr", "", "Salto agrupado", "salto"],
    ["2.101", "A", "Zancada", "salto", "split leap"],
    ["2.108", "A", "Sissone", "salto", "split"],
    ["2.110", "A", "Salto gato", "salto", "leap"],
    ["2.105", "A", "Zancada con cambio a lobo", "salto", "leap"],
    ["2.107", "A", "Salto carpado", "salto"],
    ["2.112", "A", "Salto lobo", "salto"],
    ["2.202", "B", "Salto split a dos pies", "salto", "split"],
    ["2.203", "B", "Salto en carpa abierta", "salto", "split"],
    ["2.207", "B", "Salto carpado con medio giro", "salto"],
    ["2.210", "B", "Salto gato con medio giro", "salto", "leap"],
    ["2.211", "B", "Salto agrupado con medio giro", "salto"],
    ["2.212", "B", "Salto lobo con medio giro", "salto"],
    ["2.305", "C", "Zancada con cambio", "salto", "split leap"],
    ["2.302", "C", "Salto split con medio giro", "salto", "split"],
    ["2.311", "C", "Salto agrupado con giro completo", "salto"],
    ["2.402", "D", "Salto split con giro completo", "salto", "split"],
    ["2.405", "D", "Zancada con cambio y medio giro", "salto", "split leap"],
    ["3.101", "A", "Giro completo", "giro"],
    ["3.201", "B", "Giro y medio", "giro"],
    ["3.207", "B", "Giro lobo", "giro"],
    ["3.302", "C", "Giro completo en attitude", "giro"],
    ["3.304", "C", "Giro completo con la pierna al frente", "giro"],
    ["3.401", "D", "Doble giro", "giro"],
    ["4.103", "A", "Vertical mantenida 2 s", "acro", "pino"],
    ["4.105", "A", "Rol atrás", "acro", "rol"],
    ["4.107", "A", "Rueda", "acro", "lat"],
    ["4.108", "A", "Arco adelante", "acro", "ad"],
    ["4.109", "A", "Arco atrás", "acro", "at"],
    ["4.203", "B", "Vertical y rol adelante", "acro", "rol"],
    ["4.204", "B", "Rol adelante sin manos", "acro", "rol"],
    ["4.208", "B", "Arco adelante a una mano", "acro", "ad"],
    ["4.209", "B", "Arco atrás a una mano", "acro", "at"],
    ["4.210", "B", "Valdez", "acro", "at"],
    ["5.204", "B", "Flic-flac a una pierna", "acro", "at vuelo"],
    ["5.202", "B", "Flic-flac a dos pies", "acro", "at vuelo"],
    ["5.201", "B", "Paloma", "acro", "ad vuelo"],
    ["5.206", "B", "Flic-flac gainer", "acro", "at vuelo"],
    ["5.208", "B", "Rondada", "acro", "lat vuelo"],
    ["5.312", "C", "Mortal atrás a una pierna", "acro", "at vuelo mortal"],
    ["5.313", "C", "Mortal gainer a una pierna", "acro", "at vuelo mortal"],
    ["5.408", "D", "Rueda sin manos", "acro", "lat vuelo mortal"],
    ["5.409", "D", "Paloma sin manos", "acro", "ad vuelo mortal"],
    ["5.410", "D", "Mortal adelante agrupado", "acro", "ad vuelo mortal"],
    ["6.101", "A", "Salida: paloma sin manos con medio giro", "salida", "ad"],
    ["6.102", "A", "Salida: mortal adelante", "salida", "ad"],
    ["6.104", "A", "Salida: mortal atrás", "salida", "at"],
    ["6.106", "A", "Salida: gainer al lado de la barra", "salida", "at"],
    ["6.202", "B", "Salida: mortal adelante en plancha", "salida", "ad"],
    ["6.204", "B", "Salida: mortal atrás con pirueta", "salida", "at"],
    ["6.302", "C", "Salida: mortal adelante con pirueta", "salida", "ad"],
    ["6.304", "C", "Salida: mortal atrás con pirueta y media", "salida", "at"],
  ],
  UB: [
    ["x-subir", "", "Vuelta atrás a subir al apoyo", "barra", "subir"],
    ["1.101", "A", "Kippe en banda inferior", "barra", "kippe-bi"],
    ["1.104", "A", "Kippe en banda superior", "barra", "kippe-bs"],
    ["x-hor", "", "Impulso atrás a la horizontal", "impulso", "hor"],
    ["p-45", "A", "Impulso atrás a 45°", "impulso", "imp45", "B6"],
    ["2.101", "A", "Olímpico a la vertical", "impulso", "imp45 vert"],
    ["2.201", "B", "Impulso a la vertical, piernas juntas", "impulso", "imp45 vert"],
    ["2.301", "C", "Impulso a la vertical con giro completo", "impulso", "imp45 vert g360"],
    ["2.104", "A", "Vuelta adelante al apoyo", "barra", "ad"],
    ["2.105", "A", "Vuelta atrás al apoyo", "barra", "vuelta-at"],
    ["p-quinta", "B", "Quinta a 45°", "barra", "circ45 circ", "B7 B8"],
    ["p-stalder", "B", "Stalder a 45°", "barra", "circ45 circ", "B7 B8"],
    ["p-pisada", "B", "Pisada a 45°", "barra", "circ45 circ", "B7 B8"],
    ["2.305", "C", "Quinta a la vertical", "barra", "circ45 circ circv r-quinta"],
    ["4.304", "C", "Stalder a la vertical", "barra", "circ45 circ circv r-stalder"],
    ["5.308", "C", "Pisada a la vertical", "barra", "circ45 circ circv r-pisada"],
    ["5.105", "A", "Vuelta de plantas adelante", "barra", ""],
    ["5.108", "A", "Vuelta de plantas atrás", "barra", "r-pisada"],
    ["p-molino", "A", "Vuelta de molino", "barra", "vuelta-molino", "B7"],
    ["3.201", "B", "Molino atrás", "barra", "gig-at"],
    ["3.201t", "B", "Molino atrás con medio giro", "barra", "gig-at g180"],
    ["3.206", "B", "Molino adelante, presa palmar", "barra", "palmar"],
    ["3.206t", "B", "Molino adelante con medio giro, presa palmar", "barra", "palmar g180"],
    ["3.301", "C", "Molino atrás con giro completo", "barra", "gig-at g360"],
    ["3.306", "C", "Molino adelante con giro completo", "barra", "palmar g360"],
    ["p-pisar", "A", "Pisar la inferior y saltar a la superior", "cambio", "sube", "B6"],
    ["x-pisar", "", "Pisar la inferior y saltar a la superior", "cambio", "sube", "B7"],
    ["c-5.108", "A", "Vuelta de plantas atrás y salto a la superior", "cambio", "sube plantas"],
    ["c-5.105", "A", "Vuelta de plantas adelante y salto a la superior", "cambio", "sube plantas"],
    ["2.206", "B", "Poltrón libre con vuelo a la superior", "cambio", "sube cop"],
    ["5.207", "B", "Pisada con vuelo a la superior", "cambio", "sube cop r-pisada"],
    ["4.205", "B", "Stalder con vuelo a la superior", "cambio", "sube cop r-stalder"],
    ["5.202", "B", "Vuelta sentada con vuelo a la inferior", "cambio", "baja cop"],
    ["3.304", "C", "Voltereta atrás a la inferior", "cambio", "baja cop"],
    ["3.307", "C", "Vuelo atrás a la vertical en la inferior", "cambio", "baja cop"],
    ["3.404", "D", "Pak", "cambio", "baja cop"],
    ["6.101", "A", "Salida: poltrón con apoyo de pies y medio giro", "salida"],
    ["6.102", "A", "Salida: poltrón con medio giro", "salida"],
    ["6.104", "A", "Salida: mortal atrás", "salida"],
    ["6.108", "A", "Salida: mortal adelante", "salida"],
    ["6.204", "B", "Salida: mortal atrás con pirueta", "salida"],
    ["6.205", "B", "Salida: doble mortal agrupado", "salida"],
    ["6.208", "B", "Salida: mortal adelante con medio giro", "salida"],
    ["6.304", "C", "Salida: mortal atrás con pirueta y media", "salida"],
    ["6.305", "C", "Salida: doble mortal carpado", "salida"],
  ],
  FX: [
    ["x-ext", "", "Salto en extensión", "salto", "puente"],
    ["1.101", "A", "Zancada", "salto", "split leap"],
    ["1.104", "A", "Zancada con cuarto de giro, abierta", "salto", "split leap"],
    ["1.105", "A", "Zancada con cambio a lobo", "salto", "leap"],
    ["1.111", "A", "Salto gato", "salto", "leap"],
    ["1.112", "A", "Fouetté saltado", "salto", "leap"],
    ["1.106", "A", "Salto carpado", "salto"],
    ["1.107", "A", "Salto en carpa abierta", "salto", "split"],
    ["1.114", "A", "Salto lobo", "salto"],
    ["1.110", "A", "Salto en extensión con giro completo", "salto"],
    ["1.201", "B", "Zancada con medio giro", "salto", "split leap"],
    ["1.202", "B", "Tour jeté", "salto", "split leap"],
    ["1.205", "B", "Zancada con cambio", "salto", "split leap"],
    ["1.204", "B", "Johnson", "salto", "split leap"],
    ["1.211", "B", "Salto gato con giro completo", "salto", "leap"],
    ["1.207", "B", "Salto en carpa abierta con medio giro", "salto", "split"],
    ["1.213", "B", "Salto agrupado con giro completo", "salto"],
    ["1.214", "B", "Salto lobo con giro completo", "salto"],
    ["1.301", "C", "Zancada con giro completo", "salto", "split leap"],
    ["1.304", "C", "Zancada con cambio y medio giro", "salto", "split leap"],
    ["1.305", "C", "Zancada con cambio a anillo", "salto", "split leap"],
    ["1.306", "C", "Salto carpado con giro completo", "salto"],
    ["1.307", "C", "Popa", "salto", "split"],
    ["1.404", "D", "Zancada con cambio y giro completo", "salto", "split leap"],
    ["1.407", "D", "Salto en carpa abierta con giro y medio", "salto", "split"],
    ["2.101", "A", "Giro completo en passé", "giro"],
    ["p-540", "B", "Giro y medio en passé", "giro", "g540", "B6"],
    ["2.201", "B", "Doble giro en passé", "giro"],
    ["2.202", "B", "Giro con el talón al frente", "giro"],
    ["2.204", "B", "Giro en attitude", "giro"],
    ["2.207", "B", "Giro lobo", "giro"],
    ["2.301", "C", "Triple giro", "giro"],
    ["2.402", "D", "Doble giro con el talón al frente", "giro"],
    ["2.407", "D", "Doble giro lobo", "giro"],
    ["x-rueda", "", "Rueda lateral", "rueda", "lat rueda"],
    ["3.106", "A", "Rondada", "enlace atrás", "vuelo rondada"],
    ["3.107", "A", "Flic-flac", "enlace atrás", "vuelo flic"],
    ["3.105", "A", "Paloma a dos piernas", "enlace adelante", "vuelo paloma"],
    ["3.105b", "A", "Flic-flac adelante", "enlace adelante", "vuelo flic-ad"],
    ["5.101", "A", "Mortal atrás agrupado", "mortal atrás", "vuelo mortal at m-at"],
    ["5.101b", "A", "Mortal atrás carpado", "mortal atrás", "vuelo mortal at m-at"],
    ["5.101c", "A", "Mortal atrás en plancha", "mortal atrás", "vuelo mortal at m-at"],
    ["5.104", "A", "Tempo", "mortal atrás", "vuelo mortal at"],
    ["5.201", "B", "Mortal atrás con medio giro", "mortal atrás", "vuelo mortal at"],
    ["5.201b", "B", "Mortal atrás con pirueta", "mortal atrás", "vuelo mortal at la360"],
    ["5.301", "C", "Mortal atrás con pirueta y media", "mortal atrás", "vuelo mortal at la360"],
    ["5.301b", "C", "Mortal atrás con doble pirueta", "mortal atrás", "vuelo mortal at la360"],
    ["4.101", "A", "Mortal adelante agrupado", "mortal adelante", "vuelo mortal ad"],
    ["4.101b", "A", "Mortal adelante carpado", "mortal adelante", "vuelo mortal ad"],
    ["4.201", "B", "Mortal adelante con medio giro", "mortal adelante", "vuelo mortal ad"],
    ["4.201b", "B", "Mortal adelante agrupado con pirueta", "mortal adelante", "vuelo mortal ad la360"],
    ["4.202", "B", "Mortal adelante en plancha", "mortal adelante", "vuelo mortal ad"],
    ["4.302", "C", "Mortal adelante con pirueta en plancha", "mortal adelante", "vuelo mortal ad la360"],
  ],
};
const KIND: Partial<Record<Cls, Kind>> = {
  salto: "danza",
  giro: "danza",
  acro: "acro",
  salida: "acro",
  "enlace atrás": "acro",
  "enlace adelante": "acro",
  "mortal atrás": "acro",
  "mortal adelante": "acro",
  rueda: "acro",
};
function element(app: Free, [id, value, name, cls, words = "", only]: Row): El {
  const tags = new Set(words.split(" ").filter(Boolean));
  // A mount is of dance or of acrobatics by what it is; on bars nothing is.
  const mount = tags.has("acro") ? "acro" : tags.has("danza") ? "danza" : "otro";
  const kind: Kind = app === "UB" ? "otro" : cls === "entrada" ? mount : KIND[cls]!;
  const fig = /^(?:c-)?(\d\.\d{3})/.exec(id)?.[1];
  return { id, name, kind, cls, tags, app, ...(fig ? { fig } : {}), ...(value ? { value } : {}), ...(only ? { only: only.split(" ") } : {}) };
}
const of = (app: Free) => Object.fromEntries(ROWS[app].map((row) => [row[0], element(app, row)]));
export const EL: Record<Free, Readonly<Record<string, El>>> = { UB: of("UB"), BB: of("BB"), FX: of("FX") };

/** OURS: a circle that does not reach handstand is not another one than the circle that does (COP 7.2.2 c). */
const TWIN: Record<string, string> = { "p-molino": "3.201", "p-quinta": "2.305", "p-stalder": "4.304", "p-pisada": "5.308" };
/** `c-`: a change of bar on the soles is the same circle. `t`: a giant with half a turn is in the box of the giant. */
const key = ({ id }: El) => TWIN[id] ?? id.replace(/^c-|t$/g, "");
/** What makes two elements the same one, and worth only once: the number, and in saltos the position too. */
export const same = (one: El, other: El) => key(one) === key(other);
export const POINTS: Record<Value, number> = { A: 0.1, B: 0.2, C: 0.3, D: 0.4 };

/**
 * OURS, for a coach to correct: what she already had before each element. The first one is the step just before it, and none is
 * as hard as the element itself.
 */
export const EASIER: Record<Free, Readonly<Record<string, string>>> = {
  BB: {
    "1.201": "1.101", "1.207": "1.101", "1.214": "1.108", "1.401": "1.201 1.101", "2.101": "2.110", "2.108": "2.112 2.110",
    "2.107": "2.112", "2.105": "2.110", "2.112": "2.110", "2.202": "2.108 2.112", "2.203": "2.107 2.112",
    "2.207": "2.107 2.112", "2.210": "2.110", "2.211": "2.112", "2.212": "2.112", "2.305": "2.101 2.110",
    "2.302": "2.202 2.108", "2.311": "2.211 2.112", "2.402": "2.302 2.202", "2.405": "2.305 2.101", "3.201": "3.101",
    "3.207": "3.101", "3.302": "3.101", "3.304": "3.101", "3.401": "3.201 3.101", "4.108": "4.107", "4.109": "4.107",
    "4.208": "4.108 4.107", "4.209": "4.109", "4.210": "4.109", "5.204": "4.109 4.209", "5.202": "4.109 4.209",
    "5.206": "5.204 4.109", "5.201": "4.108 4.208", "5.208": "4.107", "5.312": "5.204 4.109", "5.313": "5.206 4.109",
    "5.408": "5.208 4.107", "5.409": "5.201 4.108", "5.410": "5.201 4.108", "6.202": "6.102", "6.204": "6.104",
    "6.302": "6.202 6.102", "6.304": "6.204 6.104",
  },
  UB: {
    "1.101": "x-subir", "1.104": "x-subir", "3.201": "p-molino", "3.206": "3.201", "3.404": "3.301", "p-45": "x-hor",
    "2.101": "p-45 x-hor", "2.201": "2.101 p-45", "2.301": "2.201 2.101", "2.305": "p-quinta", "4.304": "p-stalder p-quinta",
    "5.308": "p-pisada p-quinta", "c-5.108": "p-pisar x-pisar", "c-5.105": "p-pisar x-pisar", "5.207": "c-5.108",
    "4.205": "5.207 c-5.108", "2.206": "5.207 c-5.108", "3.301": "3.201", "3.306": "3.206", "6.104": "6.102", "6.108": "6.102",
    "6.204": "6.104 6.102", "6.205": "6.104", "6.208": "6.108 6.102", "6.304": "6.204 6.104", "6.305": "6.205 6.104",
  },
  FX: {
    "1.101": "1.111", "1.104": "1.111", "1.105": "1.111", "1.112": "1.111", "1.106": "1.114", "1.107": "1.114",
    "1.201": "1.101 1.104 1.111", "1.202": "1.112 1.111", "1.205": "1.101 1.104 1.105 1.111", "1.204": "1.205 1.104 1.111",
    "1.211": "1.111", "1.207": "1.107 1.114", "1.213": "1.110", "1.214": "1.114 1.110", "1.301": "1.201 1.104",
    "1.304": "1.205 1.104", "1.305": "1.304 1.205 1.104", "1.306": "1.213 1.106", "1.307": "1.207 1.107",
    "1.404": "1.304 1.205", "1.407": "1.307 1.207", "2.201": "2.101", "2.202": "2.101", "2.204": "2.101", "2.207": "2.101",
    "p-540": "2.101", "2.301": "2.201 2.101", "2.402": "2.202 2.101", "2.407": "2.207 2.101", "5.101b": "5.101",
    "5.101c": "5.101", "5.201": "5.101c 5.101", "5.201b": "5.101c 5.101", "5.301": "5.201b 5.101", "5.301b": "5.201b 5.101",
    "4.101b": "4.101", "4.201": "4.101", "4.201b": "4.101", "4.202": "4.101", "4.302": "4.202 4.101",
  },
};
export const easierThan = (app: Free, id: string): readonly string[] => EASIER[app][id]?.split(" ") ?? [];

/** Another way of meeting the requirement of the turn on beam, from Base 7: a roll of the list of COP 12.3. It is not an easier one. */
export const INSTEAD_OF_TURN: readonly string[] = ["4.203", "4.105"];

const RISK = ["vuelo", "mortal", "gig-at", "palmar", "vuelta-molino"];
/** OURS: flight, saltos, giants. Nobody is told to try one in a competition if she does not do it alone. */
export const risky = ({ id, cls, tags }: El) =>
  RISK.some((tag) => tags.has(tag)) || (cls === "salida" && !/^6\.10[12]$/.test(id)) || (cls === "cambio" && tags.has("cop"));

export interface Vault {
  fig: string;
  group: number;
  points: number;
  name: string;
}
/** The vaults of the Code that a Base level can think of, by their points. */
export const VAULTS: readonly Vault[] = (
  [
    ["1.00", 1, 1.6, "Paloma"],
    ["1.20", 1, 1.6, "Medio"],
    ["1.01", 1, 2, "Paloma con medio giro"],
    ["1.10", 1, 2, "Yamashita"],
    ["1.40", 1, 2, "Rondada y flic-flac"],
    ["1.50", 1, 2.2, "Rondada y medio giro a la mesa"],
    ["1.21", 1, 2.4, "Medio con medio giro"],
    ["1.11", 1, 2.4, "Yamashita con medio giro"],
    ["1.02", 1, 2.6, "Paloma con giro completo"],
    ["1.22", 1, 2.6, "Medio con giro completo"],
    ["1.51", 1, 2.6, "Rondada, medio giro y medio giro"],
    ["4.10", 4, 3, "Yurchenko agrupado"],
    ["3.10", 3, 3.2, "Tsukahara agrupado"],
    ["4.20", 4, 3.2, "Yurchenko carpado"],
    ["3.20", 3, 3.4, "Tsukahara carpado"],
    ["2.10", 2, 3.6, "Paloma y mortal agrupado"],
    ["4.30", 4, 3.6, "Yurchenko en plancha"],
    ["2.20", 2, 3.8, "Paloma y mortal carpado"],
    ["3.30", 3, 3.8, "Tsukahara en plancha"],
  ] as const
).map(([fig, group, points, name]) => ({ fig, group, points, name }));
