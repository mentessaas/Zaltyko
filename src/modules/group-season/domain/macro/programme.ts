/**
 * What a federation asks for in each level, as facts and in our words (ADR-0029): code of the requirement, elements, number and value
 * in the FIG Code of Points, equipment, limits and what is lost. Never a sentence of the document. Each level says its page.
 * RFEG, women's artistic technical programme 2027 (14 October 2026), pages 3 to 14.
 */
import { LIBRARY_SKILL } from "./library";
import { MEN_SKILL } from "./programme-men";
import { RHYTHMIC_SKILL } from "./programme-rhythmic";

/** Women's and men's: the vault and the floor are of both. Rhythmic goes by what is worked: body, apparatus, the five together and the routine. */
export type WomensApp = "VT" | "UB" | "BB" | "FX";
export type App = WomensApp | "PH" | "SR" | "PB" | "HB" | "DB" | "AP" | "CJ" | "EJ";
export type Sport = "gaf" | "gam" | "gr";
/** The four of women's artistic. */
export const APPS: readonly WomensApp[] = ["VT", "UB", "BB", "FX"];
const APPS_OF: Record<Sport, readonly App[]> = { gaf: APPS, gam: ["FX", "PH", "SR", "VT", "PB", "HB"], gr: ["DB", "AP", "EJ"] };
/** acro: it turns over; danza: jumps, leaps and turns; base: swings, supports, holds and runs. */
export type Family = "acro" | "danza" | "base";
/** `g`: OURS, how long it takes from zero, 1 (short) to 4 (very long). `impact`: it lands from the air. `after`: what has to come out first. */
export interface Skill {
  name: string;
  fig?: string;
  value?: string;
  family: Family;
  g: 1 | 2 | 3 | 4;
  impact?: boolean;
  /** A dismount: until it is there they compete with the one before. */
  out?: boolean;
  /** Landings of one repetition, when they are not one. */ land?: number;
  after?: readonly string[];
  /** The programme leaves the element to the coach: she picks it from the Code, and `fig` is only what we propose. */
  pick?: { from: "vault" | "uneven_bars" | "beam" | "floor" | "vault_men" | "pommel_horse" | "rhythmic"; groups: readonly number[]; values: readonly string[] };
  /** They already do it if they do one of these. */
  by?: readonly string[];
  /** Of an element of the library: the skill that asks the body for the same. */
  like?: string;
  /** Requirements of composition: they are met with the whole routine, so nothing is dosed until she composes it. */
  open?: boolean;
}
const beam = (groups: number[], values: string[]) => ({ from: "beam" as const, groups, values });

export const SKILL: Record<string, Skill> = {
  // Fundamentals: not a requirement of any level, and what the first ones stand on.
  "f-vad": { name: "Voltereta adelante", family: "acro", g: 1 },
  "f-pino": { name: "Pino", family: "acro", g: 2 },
  "f-puente": { name: "Puente", family: "base", g: 2 },
  // Salto
  carrera: { name: "Carrera con aceleración y antesalto", family: "base", g: 1 },
  batida: { name: "Batida a dos pies y salto en extensión", family: "base", g: 2 },
  "vt-pino": { name: "Paso al frente y pino en bloqueo", family: "acro", g: 1, after: ["f-pino"] },
  "vt-caer": { name: "Caída boca arriba en bloqueo", family: "acro", g: 1, after: ["vt-pino"] },
  "paloma-esp": { name: "Paloma a caer de espaldas", family: "acro", g: 3, impact: true, after: ["batida", "vt-caer"] },
  "medio-rod": { name: "Medio con repulsión a caer de rodillas", family: "acro", g: 2, impact: true, after: ["paloma-esp"] },
  "medio-pie": { name: "Medio con repulsión a caer de pie", family: "acro", g: 2, impact: true, after: ["medio-rod"] },
  "vt-paloma": { name: "Paloma", fig: "1.00", family: "acro", g: 3, impact: true, after: ["paloma-esp"] },
  "vt-medio": { name: "Medio giro en la entrada (medio)", fig: "1.20", family: "acro", g: 2, impact: true, after: ["medio-pie", "vt-paloma"] },
  // Of no programme here: steps that the lists of the levels without one need.
  "vt-lateral": { name: "Entrada con cuarto de giro, a caer de espaldas en colchonetas a la altura de la mesa", family: "acro", g: 1, impact: true, after: ["vt-paloma"] },
  "vt-g1": {
    name: "Salto del grupo 1",
    fig: "1.01",
    family: "acro",
    g: 3,
    impact: true,
    after: ["vt-paloma"],
    pick: { from: "vault", groups: [1], values: [] },
  },
  "vt-fig": {
    name: "Salto del Código",
    fig: "1.01",
    family: "acro",
    g: 4,
    impact: true,
    after: ["vt-paloma"],
    pick: { from: "vault", groups: [1, 2, 3, 4, 5], values: [] },
  },
  // Paralelas
  banda: { name: "Pies a la banda, 3 s", family: "base", g: 1 },
  escuadra: { name: "Escuadra, 3 s", family: "base", g: 2 },
  vuelo1: { name: "Un vuelo adelante y atrás", family: "base", g: 1 },
  vuelo2: { name: "Dos vuelos adelante y atrás", family: "base", g: 1, after: ["vuelo1"] },
  vuelo3: { name: "Tres vuelos adelante y atrás", family: "base", g: 1, after: ["vuelo2"] },
  subir: { name: "Vuelta atrás a subir al apoyo", family: "acro", g: 3, after: ["banda"] },
  "imp-salida": { name: "Impulso atrás, piernas juntas, a caer de pie", family: "base", g: 2, impact: true },
  "imp-hor": { name: "Impulso atrás a la horizontal, piernas juntas", family: "base", g: 2, after: ["imp-salida"] },
  "vuelta-apoyo": { name: "Vuelta atrás al apoyo", fig: "2.105", value: "A", family: "acro", g: 2, after: ["subir"] },
  poltron: { name: "Poltrón", family: "acro", g: 2, impact: true, after: ["imp-hor"] },
  "poltron-180": { name: "Poltrón con 180°", fig: "6.102", value: "A", family: "acro", g: 2, impact: true, after: ["poltron"] },
  kippe: { name: "Kippe", fig: "1.101", value: "A", family: "acro", g: 4, after: ["vuelo3", "escuadra"] },
  "ub-vuelo-bs": { name: "Vuelos amplios en banda superior", family: "base", g: 2, after: ["vuelo3"] },
  "kippe-bs": { name: "Kippe en banda superior", fig: "1.104", value: "A", family: "acro", g: 2, after: ["kippe", "ub-vuelo-bs"] },
  "imp-45": { name: "Impulso atrás a 45°", value: "A", family: "base", g: 3, after: ["imp-hor"] },
  "cambio-bi": { name: "Cambio de banda", value: "A", family: "base", g: 2, after: ["imp-hor"] },
  "imp-vert": { name: "Impulso atrás a la vertical", fig: "2.101 / 2.201", value: "A / B", family: "acro", g: 4, after: ["imp-45"] },
  quinta: { name: "Quinta, Stalder o pisada a 45°", value: "B", family: "acro", g: 3, after: ["vuelta-apoyo", "imp-45"] },
  /** RFEG 8, 11 and 19: the giant that does not reach handstand, on the upper bar. Not a circle of the leg. */
  "molino-pierna": { name: "Vuelta de molino", value: "A", family: "acro", g: 3, after: ["ub-vuelo-bs", "imp-45"] },
  molino: { name: "Molino atrás", fig: "3.201", value: "B", family: "acro", g: 4, after: ["imp-vert", "kippe-bs", "ub-vuelo-bs"] },
  "ub-medio": { name: "Vuelo adelante con medio giro, a la altura de la banda", value: "A", family: "acro", g: 2, after: ["ub-vuelo-bs"] },
  "ub-molino-medio": { name: "Molino atrás con medio giro en la vertical", fig: "3.201", value: "B", family: "acro", g: 2, after: ["molino", "ub-medio"] },
  "cambio-cop": {
    name: "Cambio de banda del Código",
    family: "acro",
    g: 3,
    after: ["cambio-bi", "quinta"],
    pick: { from: "uneven_bars", groups: [1, 2, 3, 4, 5], values: ["B", "C", "D"] },
    fig: "2.206",
  },
  "ub-salida": {
    name: "Salida",
    fig: "6.104",
    family: "acro",
    g: 3,
    impact: true,
    after: ["ub-vuelo-bs", "fx-mortal"],
    pick: { from: "uneven_bars", groups: [6], values: ["A", "B"] },
  },
  "ub-seguido3": { name: "Vuelos y vuelta al apoyo, sin parar", family: "acro", g: 1, after: ["vuelo3", "subir"] },
  "ub-seguido4": { name: "Vuelos y subida, sin parar", family: "acro", g: 1, after: ["vuelo3", "subir"] },
  "ub-seguido5": { name: "Kippe e impulso, sin pausa", family: "acro", g: 1, after: ["kippe", "imp-hor"] },
  "ub-plantas": {
    name: "Vuelta de plantas para cambiar de banda",
    fig: "5.105 / 5.108",
    value: "A",
    family: "acro",
    g: 3,
    after: ["cambio-bi", "vuelta-apoyo"],
  },
  "ub-dos": { name: "Dos circulares seguidos a 45°", family: "acro", g: 3, after: ["quinta"] },
  "ub-rc": { name: "Requisitos de composición del Código", family: "acro", g: 3, open: true },
  // Barra
  "bb-entrar": { name: "Apoyo facial y paso de pierna a horcajadas", family: "base", g: 1 },
  "bb-relev": { name: "Demi-plié, relevé y salto en extensión", family: "danza", g: 1 },
  "bb-ext": { name: "Salto en extensión", family: "danza", g: 1, after: ["bb-relev"] },
  "bb-galope": { name: "Galope", family: "danza", g: 1 },
  "bb-passe": { name: "Equilibrio en passé, pie plano, 2 s con cada pierna", family: "danza", g: 1 },
  "bb-passe-1": { name: "Equilibrio en passé, pie plano, 2 s", family: "danza", g: 1, by: ["bb-passe"] },
  "bb-lanz": { name: "Lanzamientos de pierna, mínimo 90°", family: "danza", g: 2 },
  "bb-lanz-v": { name: "Lanzamientos de pierna hacia la vertical", family: "danza", g: 2, after: ["bb-lanz"] },
  "bb-lat": { name: "Desplazamiento lateral coreográfico", family: "danza", g: 1 },
  "bb-salto-fin": { name: "Salto arriba en el extremo", family: "base", g: 1, impact: true },
  "bb-giro2": { name: "Medio giro sobre dos pies en relevé", family: "danza", g: 1, after: ["bb-passe"] },
  "bb-mant": { name: "Mantenimiento a la horizontal, 2 s con cada pierna", family: "danza", g: 2, after: ["bb-lanz"] },
  "bb-serie-a": { name: "Serie de danza, dos elementos A", value: "A", family: "danza", g: 2, after: ["bb-ext", "bb-galope"] },
  "bb-rol": { name: "Rol adelante con agarre de manos, a posición de espaldas", family: "acro", g: 2, after: ["f-vad"] },
  "bb-vert30": { name: "Vertical, mínimo a 30°", family: "acro", g: 2, after: ["f-pino"] },
  "bb-vert10": { name: "Vertical, mínimo a 10°", family: "acro", g: 2, after: ["bb-vert30"] },
  "bb-vert2s": { name: "Vertical mantenida 2 s", family: "acro", g: 3, after: ["bb-vert10"] },
  "bb-giro180": { name: "Medio giro en passé", family: "danza", g: 2, after: ["bb-giro2"] },
  "bb-rondada": { name: "Rondada con manos en el extremo", family: "acro", g: 2, impact: true, after: ["fx-rondada", "bb-vert30"] },
  "bb-serie3": { name: "Serie de danza FIG y salto libre, tres diferentes", family: "danza", g: 2, after: ["bb-serie-a"] },
  "bb-acro": { name: "Elemento acrobático", fig: "4.107", family: "acro", g: 3, after: ["bb-vert10", "fx-rueda"], pick: beam([4, 5], ["A", "B"]) },
  "bb-rol-libre": { name: "Rol adelante con manos, sin pausa, a posición libre", family: "acro", g: 2, after: ["bb-rol"] },
  "bb-giro-g3": { name: "Giro del grupo 3", fig: "3.101", family: "danza", g: 3, after: ["bb-giro180"], pick: beam([3], ["A", "B"]) },
  "bb-entrada-b": { name: "Entrada de valor B", fig: "1.201", family: "base", g: 3, after: ["bb-serie3"], pick: beam([1], ["B"]) },
  "bb-serie-b": { name: "Serie de danza FIG y salto libre, uno de valor B", value: "B", family: "danza", g: 3, after: ["bb-serie3"] },
  "bb-serie-libre": { name: "Serie de danza FIG y salto libre", family: "danza", g: 2, after: ["bb-serie3"], by: ["bb-serie-b"] },
  "bb-acro-2": {
    name: "Segundo elemento acrobático, diferente",
    fig: "4.109",
    family: "acro",
    g: 3,
    after: ["bb-acro", "fx-arco"],
    pick: beam([4, 5], ["A", "B"]),
  },
  "bb-acro-b": {
    name: "Elemento acrobático de valor B, diferente al R2",
    fig: "5.202",
    family: "acro",
    g: 4,
    impact: true,
    after: ["bb-acro-2", "fx-flic"],
    pick: beam([4, 5], ["B", "C"]),
  },
  "bb-acro-3": {
    name: "Elemento acrobático, diferente al R2",
    fig: "4.107",
    family: "acro",
    g: 3,
    after: ["bb-acro-2"],
    by: ["bb-acro-2"],
    pick: beam([4, 5], ["A", "B", "C"]),
  },
  "bb-serie-acro": { name: "Serie de dos elementos acrobáticos", fig: "4.107 + 4.109", family: "acro", g: 3, after: ["bb-acro", "bb-acro-2"] },
  "bb-serie-vuelo": {
    name: "Serie de dos elementos acrobáticos, uno con vuelo",
    fig: "4.109 + 5.202",
    family: "acro",
    g: 4,
    impact: true,
    after: ["bb-serie-acro", "bb-vuelo"],
  },
  "bb-entrada": { name: "Entrada", fig: "1.201", family: "base", g: 2, after: ["bb-serie3"], pick: beam([1], ["A", "B", "C", "D"]) },
  "bb-vuelo": {
    name: "Elemento acrobático con vuelo",
    fig: "5.202",
    family: "acro",
    g: 4,
    impact: true,
    after: ["bb-acro-2", "fx-flic"],
    pick: beam([5], ["B", "C", "D"]),
  },
  "bb-salida": { name: "Salida", fig: "6.104", family: "acro", g: 3, impact: true, after: ["fx-mortal"], pick: beam([6], ["A", "B"]) },
  "bb-rc": { name: "Requisitos de composición del Código", family: "acro", g: 3, open: true },
  // Suelo
  "fx-galope": { name: "Doble paso de galope y de tijera", family: "danza", g: 1 },
  "fx-rueda-pj": { name: "Antesalto y rueda lateral a pies juntos", family: "acro", g: 2, after: ["f-pino"] },
  "fx-vatras": { name: "Voltereta atrás", family: "acro", g: 2, after: ["f-vad"] },
  "fx-pino-volt": { name: "Pino voltereta a salto en extensión", family: "acro", g: 2, after: ["f-pino", "f-vad"] },
  "fx-giro180": { name: "Medio giro en passé", family: "danza", g: 1 },
  "fx-zancada": { name: "Doble paso de zancada y de galope", family: "danza", g: 1, after: ["fx-galope"] },
  "fx-2ruedas": { name: "Antesalto y dos ruedas laterales seguidas", family: "acro", g: 1, after: ["fx-rueda-pj"] },
  "fx-rueda": { name: "Rueda lateral", family: "acro", g: 1, by: ["fx-rueda-pj", "fx-2ruedas"] },
  "fx-pasaje-a": { name: "Pasaje de danza FIG, valor A", value: "A", family: "danza", g: 2, after: ["fx-zancada"] },
  "fx-pasaje-ab": { name: "Pasaje de danza FIG, valor A o B", value: "A / B", family: "danza", g: 1, after: ["fx-pasaje-a"] },
  "fx-giro360": { name: "Giro de 360° en passé", fig: "2.101", value: "A", family: "danza", g: 2, after: ["fx-giro180"] },
  "fx-rondada": { name: "Rondada y salto", fig: "3.106", value: "A", family: "acro", g: 2, impact: true, after: ["fx-rueda-pj"] },
  "fx-pino-180": { name: "Pino voltereta a salto con ½ giro", family: "acro", g: 1, after: ["fx-pino-volt"] },
  "fx-arco": { name: "Arco adelante o atrás de una pierna", family: "acro", g: 3, after: ["f-puente", "f-pino"] },
  "fx-quinta": { name: "Quinta a la vertical", family: "acro", g: 3, after: ["fx-vatras", "f-pino"] },
  "fx-paloma1": { name: "Paloma de una pierna", fig: "3.105", value: "A", family: "acro", g: 3, impact: true, after: ["fx-arco", "fx-pino-180"] },
  "fx-flic2p": { name: "Flic-flac de dos pies, desde parada", family: "acro", g: 3, impact: true, after: ["fx-arco"] },
  "fx-flic1": { name: "Flic-flac atrás desde una pierna", fig: "3.107", value: "A", family: "acro", g: 2, impact: true, after: ["fx-flic2p"] },
  "fx-flic": { name: "Rondada y flic-flac", fig: "3.106 + 3.107", value: "A", family: "acro", g: 3, impact: true, after: ["fx-rondada", "fx-flic1"] },
  "fx-paloma2": { name: "Paloma de dos piernas", fig: "3.105", value: "A", family: "acro", g: 2, impact: true, after: ["fx-paloma1"] },
  "fx-arco-flic": { name: "Arco atrás y flic-flac de una pierna, seguidos", value: "A", family: "acro", g: 2, impact: true, after: ["fx-flic1"] },
  "fx-pasaje-b": { name: "Pasaje de danza FIG, uno de valor B", value: "B", family: "danza", g: 3, after: ["fx-pasaje-ab"] },
  "fx-pasaje-sb": { name: "Pasaje de danza FIG y salto libre, uno de valor B", value: "B", family: "danza", g: 2, after: ["fx-pasaje-b"] },
  "fx-mortal": { name: "Rondada, flic-flac y mortal atrás", fig: "5.101", value: "A", family: "acro", g: 4, impact: true, after: ["fx-flic"] },
  "fx-plancha": { name: "Rondada, flic-flac y mortal atrás en plancha", fig: "5.101", value: "A", family: "acro", g: 2, impact: true, after: ["fx-mortal"] },
  "fx-flic-ad": { name: "Paloma de dos piernas y flic-flac adelante", value: "A", family: "acro", g: 3, impact: true, after: ["fx-paloma2"] },
  "fx-giro540": { name: "Giro y medio en passé", value: "B", family: "danza", g: 3, after: ["fx-giro360"] },
  "fx-giro-b": {
    name: "Giro del grupo 2, mínimo B",
    family: "danza",
    g: 3,
    after: ["fx-giro540"],
    pick: { from: "floor", groups: [2], values: ["B", "C"] },
    fig: "2.202",
  },
  "fx-giro-libre": {
    name: "Giro del grupo 2",
    family: "danza",
    g: 2,
    after: ["fx-giro360"],
    pick: { from: "floor", groups: [2], values: ["A", "B", "C", "D"] },
    fig: "2.101",
  },
  "fx-2lineas": { name: "Dos líneas acrobáticas, mínimo una atrás", family: "acro", g: 3, impact: true, land: 2, after: ["fx-mortal", "fx-flic-ad"] },
  "fx-2lineas-dif": { name: "Dos líneas acrobáticas diferentes", family: "acro", g: 3, impact: true, land: 2, after: ["fx-2lineas"] },
  "fx-mortal-ad": {
    name: "Mortal adelante",
    fig: "4.101",
    family: "acro",
    g: 4,
    impact: true,
    after: ["fx-flic-ad"],
    pick: { from: "floor", groups: [4], values: ["A", "B"] },
  },
  "fx-pasaje-c": { name: "Pasaje de danza FIG y salto libre, uno de valor C", value: "C", family: "danza", g: 3, after: ["fx-pasaje-sb"] },
  "fx-linea-at": { name: "Línea acrobática atrás", family: "acro", g: 3, impact: true, after: ["fx-mortal"], by: ["fx-2lineas"] },
  "fx-linea-ad": { name: "Línea acrobática adelante", family: "acro", g: 3, impact: true, after: ["fx-mortal-ad"] },
  "fx-rc": { name: "Requisitos de composición del Código", family: "acro", g: 3, open: true },
  ...MEN_SKILL,
  ...RHYTHMIC_SKILL,
  ...LIBRARY_SKILL,
};

export interface Req {
  code: string;
  skills: readonly string[];
  /** Said when it is one of two. */ choice?: string;
  /** How the attempt that does not count is marked. */ limit?: string;
}
/** `propose`: the element of the Code that we put where the level leaves it open. `bonus`: the words, and the skill that earns it when it is one. `notes`: what else the page of the level says. `comp`: not asked for, and the value of the routine needs it. */
export interface Spec {
  gear: readonly string[];
  vd?: string;
  d: string;
  /** What each requirement is worth, when it is not the 0.50 of women's. */
  each?: number;
  /** Of two vaults to choose from, what each one is worth. */
  worth?: readonly [number, number];
  bonus: ReadonlyArray<{ text: string; id?: string; plus?: number }>;
  order?: boolean;
  notes?: readonly string[];
  /** Of a level written by the club: what the International Federation asks for in the class that is nearest. */
  guide?: string;
  reqs: readonly Req[];
  comp?: readonly string[];
}
export interface Level {
  propose?: Readonly<Record<string, string>>;
  id: string;
  name: string;
  page: number;
  time?: string;
  kind: "obligatorio" | "libre";
  /** Women's when it is not said. */
  sport?: "gam" | "gr";
  /** OURS. How far on they are, on the scale of the ten levels of women's: from it come the hours, the volume and the doses. */
  stage?: number;
  /** The oldest they can be, by the year they were born. */
  most?: number;
  /** Of rhythmic: its parts, the exercises of the group, how long the longest one lasts and whether they compete five at once. */
  apps?: readonly App[];
  exercises?: readonly string[];
  /** Of rhythmic: the apparatus that is handled every day, also when they compete with free hands. */
  handles?: readonly string[];
  seconds?: number;
  group?: boolean;
  /** Written by the club, and by no federation. */
  own?: boolean;
  /** Of the Mexican federation; of the Spanish one when it is not said. */
  by?: "fmg";
  spec: Readonly<Partial<Record<App, Spec>>>;
}
export const sportOf = ({ sport }: Pick<Level, "sport">): Sport => sport ?? "gaf";
export const appsOf = (level: Pick<Level, "sport" | "apps">) => level.apps ?? APPS_OF[sportOf(level)];
/** Everything that has to come out before, themselves included. */
export function closureOf(ids: Iterable<string>): Set<string> {
  const all = new Set<string>();
  const put = (id: string) => {
    if (all.has(id)) return;
    all.add(id);
    SKILL[id]!.after?.forEach(put);
  };
  for (const id of ids) put(id);
  return all;
}
/** Of an apparatus of its own sport: it is always there. */
export const specOf = (level: Level, app: App): Spec => level.spec[app]!;

const FREE: Req = { code: "Entrada", skills: ["bb-entrar"], choice: "libre, según el Código" };
const FREE_B: Req = { code: "Entrada", skills: ["bb-entrada"], choice: "libre, según el Código" };
/** Page 4, for the ten levels. */
export const FOR_ALL = [
  "Omitir un elemento, o quedarse sin llegar ni al intento: −1,00 de la nota final",
  "Pausa dentro de una serie, en barra o suelo: se pierde el requisito y 1,00 de la nota final",
  "Pausa dentro de un requisito, en paralelas: −0,50 y sin requisito; entre requisitos, −0,50",
];
const RC = "RC 4 × 0,50 = 2,00";
const VD = `${RC}, más VD, VE y bonificaciones`;
const LIBRE = ["Valor de 3 acrobáticos, 3 de danza y 2 opcionales", "Ejercicio corto del Código júnior"];
const SHORT = "Lo que pase de 1:10 no cuenta";
const LONG = "Lo que pase de 1:25 no cuenta";
export const RFEG_BASE: readonly Level[] = [
  {
    id: "B1",
    name: "Base 1",
    page: 5,
    time: "1 min",
    kind: "obligatorio",
    spec: {
      VT: {
        gear: ["1 trampolín", "Colchonetas a 60 cm"],
        d: RC,
        bonus: [],
        notes: ["Ejecución: solo se juzgan R2, R3 y R4"],
        reqs: [
          { code: "R1", skills: ["carrera"] },
          { code: "R2", skills: ["batida"] },
          { code: "R3", skills: ["vt-pino"] },
          { code: "R4", skills: ["vt-caer"] },
        ],
      },
      UB: {
        gear: ["Banda inferior"],
        d: RC,
        bonus: [],
        order: true,
        notes: ["Se puede parar entre R3 y R4"],
        reqs: [
          { code: "R1", skills: ["banda"], limit: "Menos de 3 s: intento sin RC" },
          { code: "R2", skills: ["vuelo1"], choice: "con recepción en colchoneta" },
          { code: "R3", skills: ["subir"] },
          { code: "R4", skills: ["imp-salida"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,00 m"],
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "Entrada", skills: ["bb-entrar"] },
          { code: "R1", skills: ["bb-relev", "bb-galope"] },
          { code: "R2", skills: ["bb-passe"], limit: "Menos de 2 s con cada pierna: intento sin RC" },
          { code: "R3", skills: ["bb-lanz"], choice: "dos seguidos, uno con cada pierna", limit: "Por debajo de 90°: intento sin RC" },
          { code: "R4", skills: ["bb-lat"] },
          { code: "Salida", skills: ["bb-salto-fin"] },
        ],
      },
      FX: {
        gear: [],
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "R1", skills: ["fx-galope"] },
          { code: "R2", skills: ["fx-rueda-pj", "fx-vatras"], choice: "la voltereta, agrupada" },
          { code: "R3", skills: ["fx-pino-volt"] },
          { code: "R4", skills: ["fx-giro180"] },
        ],
      },
    },
  },
  {
    id: "B2",
    name: "Base 2",
    page: 6,
    time: "1 min",
    kind: "obligatorio",
    spec: {
      VT: { gear: ["1 trampolín", "Colchonetas a 60 cm"], d: "Nota D 2,00", bonus: [], reqs: [{ code: "Salto", skills: ["paloma-esp"] }] },
      UB: {
        gear: ["Banda inferior"],
        d: RC,
        bonus: [],
        order: true,
        notes: ["Se puede parar entre R3 y R4"],
        reqs: [
          { code: "R1", skills: ["escuadra", "banda"], choice: "en el orden que se quiera", limit: "Menos de 3 s: intento sin RC" },
          { code: "R2", skills: ["vuelo2"], choice: "con recepción en colchoneta" },
          { code: "R3", skills: ["subir"] },
          { code: "R4", skills: ["imp-hor", "imp-salida"], limit: "Primer impulso bajo la horizontal: intento sin RC" },
        ],
      },
      BB: {
        gear: ["Barra a 1,00 m"],
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          FREE,
          { code: "R1", skills: ["bb-galope", "bb-ext"] },
          { code: "R2", skills: ["bb-passe-1", "bb-giro2"] },
          { code: "R3", skills: ["bb-lanz-v"], choice: "dos seguidos, uno con cada pierna", limit: "De 11 a 45° de la vertical, −0,10; de 46 a 90°, −0,30; bajo 90°, ni RC ni intento" },
          { code: "R4", skills: ["bb-mant"] },
          { code: "Salida", skills: ["bb-salto-fin"] },
        ],
      },
      FX: {
        gear: [],
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "R1", skills: ["fx-zancada"] },
          { code: "R2", skills: ["fx-2ruedas"] },
          { code: "R3", skills: ["fx-pino-volt", "fx-vatras"], choice: "la voltereta atrás, agrupada" },
          { code: "R4", skills: ["fx-giro180"], choice: "o giro de 360°" },
        ],
      },
    },
  },
  {
    id: "B3",
    name: "Base 3",
    page: 7,
    time: "1 min",
    kind: "obligatorio",
    spec: {
      VT: {
        gear: ["1 trampolín", "Colchonetas a 80 cm y otra más blanda encima"],
        d: "Nota D 2,00 con el salto a, y 2,50 con el b",
        bonus: [],
        reqs: [
          { code: "a", skills: ["paloma-esp"], choice: "a elegir" },
          { code: "b", skills: ["medio-rod"], choice: "a elegir" },
        ],
      },
      UB: {
        gear: ["Banda inferior"],
        d: RC,
        bonus: [{ text: "Vuelos seguidos de vuelta al apoyo: +0,30", id: "ub-seguido3" }],
        order: true,
        notes: [
          "Se puede apoyar en el suelo entre los vuelos y la vuelta, sin penalización",
          "Se puede parar entre R2 y R3",
          "R3 enlaza con la salida",
        ],
        reqs: [
          { code: "R1", skills: ["escuadra", "banda"], choice: "en el orden que se quiera" },
          { code: "R2", skills: ["vuelo3", "subir"] },
          { code: "R3", skills: ["imp-hor", "vuelta-apoyo"], limit: "Bajo la horizontal: intento sin RC" },
          { code: "R4", skills: ["poltron"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,00 m"],
        vd: "A",
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          FREE,
          { code: "R1", skills: ["bb-serie-a"], choice: "valen el salto agrupado y el salto en extensión" },
          { code: "R2", skills: ["bb-rol"] },
          { code: "R3", skills: ["bb-vert30"], limit: "Sin llegar a 30°: intento sin RC" },
          { code: "R4", skills: ["bb-giro180"] },
          { code: "Salida", skills: ["bb-rondada"] },
        ],
      },
      FX: {
        gear: [],
        vd: "A",
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-a", "fx-giro360"] },
          { code: "R2", skills: ["fx-rondada", "fx-vatras"], choice: "el salto, en extensión" },
          { code: "R3", skills: ["fx-rueda", "fx-pino-180"], choice: "con antesalto" },
          { code: "R4", skills: ["fx-arco"] },
        ],
      },
    },
  },
  {
    id: "B4",
    name: "Base 4",
    page: 8,
    time: "1 min",
    kind: "obligatorio",
    spec: {
      VT: {
        gear: ["1 trampolín", "Colchonetas a 80 cm"],
        d: "Nota D 2,00 con el salto a, y 2,50 con el b",
        bonus: [],
        reqs: [
          { code: "a", skills: ["paloma-esp"], choice: "a elegir" },
          { code: "b", skills: ["medio-pie"], choice: "a elegir" },
        ],
      },
      UB: {
        gear: ["Banda inferior o superior"],
        d: RC,
        bonus: [{ text: "R1 y R2 sin parar: +0,30", id: "ub-seguido4" }],
        order: true,
        notes: [
          "R3 enlaza con la salida",
          "En banda superior cuenta desde el primer vuelo adelante, vale el impulso desde la inferior, y R1 y R2 van sin parar",
        ],
        reqs: [
          { code: "R1", skills: ["vuelo3"] },
          { code: "R2", skills: ["subir"], choice: "o subir con vuelta de molino" },
          { code: "R3", skills: ["imp-hor", "vuelta-apoyo"], limit: "Bajo la horizontal: intento sin RC" },
          { code: "R4", skills: ["poltron-180"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,25 m"],
        vd: "B",
        d: RC,
        bonus: [{ text: "Vertical mantenida 2 s: +0,30", id: "bb-vert2s" }],
        notes: [SHORT],
        reqs: [
          FREE,
          { code: "R1", skills: ["bb-serie3"], choice: "de valor A; valen el salto agrupado y el salto en extensión" },
          { code: "R2", skills: ["bb-vert10"], limit: "Sin llegar a 10°: intento sin RC" },
          { code: "R3", skills: ["bb-rol"] },
          { code: "R4", skills: ["bb-giro180", "bb-giro2"] },
          { code: "Salida", skills: ["bb-rondada"], choice: "u otra del Código" },
        ],
      },
      FX: {
        gear: [],
        vd: "B",
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-ab", "fx-giro360"] },
          { code: "R2", skills: ["fx-rondada", "fx-quinta"] },
          { code: "R3", skills: ["fx-paloma1", "fx-rueda"] },
          { code: "R4", skills: ["fx-flic1"] },
        ],
      },
    },
  },
  {
    id: "B5",
    name: "Base 5",
    page: 9,
    time: "1 min",
    kind: "obligatorio",
    spec: {
      VT: {
        gear: ["Trampolín simple o doble", "Plataforma a 1,00 m"],
        d: "Nota D 2,00 con el salto a, y 2,50 con el b",
        bonus: [],
        reqs: [
          { code: "a", skills: ["vt-paloma"], choice: "a elegir" },
          { code: "b", skills: ["vt-medio"], choice: "a elegir" },
        ],
      },
      UB: {
        gear: ["Banda inferior o superior"],
        d: RC,
        bonus: [{ text: "Kippe seguido de impulso: +0,30", id: "ub-seguido5" }],
        order: true,
        notes: ["Se puede parar después del kippe", "En banda superior cuenta desde el primer vuelo adelante, y vale el impulso desde la inferior"],
        reqs: [
          { code: "R1", skills: ["vuelo2"] },
          { code: "R2", skills: ["kippe"], choice: "al iniciar el tercer vuelo" },
          { code: "R3", skills: ["imp-hor", "vuelta-apoyo"], limit: "Bajo la horizontal: intento sin RC" },
          { code: "R4", skills: ["poltron-180"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,25 m"],
        vd: "B",
        d: RC,
        bonus: [],
        notes: [SHORT, "El giro de R4, diferente al de R1"],
        reqs: [
          FREE,
          { code: "R1", skills: ["bb-serie3"] },
          { code: "R2", skills: ["bb-acro"], choice: "adelante, lateral o atrás" },
          { code: "R3", skills: ["bb-rol-libre"] },
          { code: "R4", skills: ["bb-giro-g3"] },
          { code: "Salida", skills: ["bb-rondada"], choice: "con o sin manos, u otra del Código" },
        ],
      },
      FX: {
        gear: [],
        vd: "B",
        d: RC,
        bonus: [],
        notes: [SHORT],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-b", "fx-giro360"], choice: "vale cualquier giro de 360° del grupo 2" },
          { code: "R2", skills: ["fx-flic"], choice: "y salto" },
          { code: "R3", skills: ["fx-paloma2", "fx-rueda"], choice: "con un salto en medio" },
          { code: "R4", skills: ["fx-arco-flic"] },
        ],
      },
    },
  },
  {
    propose: { "vt-g1": "1.01" },
    id: "B6",
    name: "Base 6",
    page: 10,
    time: "1 min 15 s",
    kind: "libre",
    spec: {
      VT: {
        gear: ["Trampolín simple o doble", "Plataforma a 1,15 m"],
        d: "El valor del salto en el Código",
        bonus: [],
        reqs: [{ code: "Salto", skills: ["vt-g1"] }],
      },
      UB: {
        gear: ["8 elementos como máximo", "Sin vuelo en la misma banda"],
        vd: "B",
        d: VD,
        bonus: [
          { text: "Impulso a la vertical: +0,30", id: "imp-vert" },
          { text: "Cambio de banda con vuelta de plantas: +0,30", id: "ub-plantas" },
        ],
        notes: LIBRE.slice(1),
        comp: ["ub-salida"],
        reqs: [
          { code: "R1", skills: ["kippe", "kippe-bs"], choice: "en las dos bandas" },
          { code: "R2", skills: ["imp-45"], limit: "Bajo 45°: intento sin RC. Bajo la horizontal: ni RC ni intento" },
          { code: "R3", skills: ["cambio-bi"], choice: "se puede saltar de la inferior a la superior" },
          { code: "R4", skills: ["vuelta-apoyo"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,25 m", "8 elementos como máximo"],
        vd: "C",
        d: VD,
        bonus: [{ text: "Elemento acrobático con vuelo: +0,30", id: "bb-vuelo" }],
        notes: [...LIBRE, LONG],
        comp: ["bb-salida"],
        reqs: [
          { code: "R1", skills: ["bb-entrada-b"] },
          { code: "R2", skills: ["bb-serie-b"] },
          { code: "R3", skills: ["bb-acro", "bb-acro-2"], choice: "dos como mínimo" },
          { code: "R4", skills: ["bb-giro-g3"] },
        ],
      },
      FX: {
        gear: ["8 elementos como máximo", "Sin dobles mortales"],
        vd: "B",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-sb"] },
          { code: "R2", skills: ["fx-mortal"], choice: "agrupado, carpado o en plancha" },
          { code: "R3", skills: ["fx-flic-ad", "fx-rueda"], choice: "con un salto en medio" },
          { code: "R4", skills: ["fx-giro540"] },
        ],
      },
    },
  },
  {
    propose: { "vt-fig": "1.21" },
    id: "B7",
    name: "Base 7",
    page: 11,
    time: "1 min 15 s",
    kind: "libre",
    spec: {
      VT: {
        gear: ["Trampolín simple o doble", "Plataforma a 1,25 m"],
        d: "El valor del salto en el Código",
        bonus: [],
        reqs: [{ code: "Salto", skills: ["vt-fig"] }],
      },
      UB: {
        gear: ["8 elementos como máximo", "Sin vuelo en la misma banda"],
        vd: "C",
        d: VD,
        bonus: [{ text: "Cambio de banda del Código: +0,30" }, { text: "R3 de valor C: +0,30" }, { text: "Molino atrás: +0,30", id: "molino" }],
        notes: LIBRE.slice(1),
        comp: ["ub-salida"],
        reqs: [
          { code: "R1", skills: ["imp-vert"] },
          { code: "R2", skills: ["cambio-bi"], choice: "se admite con vuelta de plantas" },
          { code: "R3", skills: ["quinta"] },
          { code: "R4", skills: ["molino-pierna"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,25 m", "8 elementos como máximo"],
        vd: "C",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        comp: ["bb-salida"],
        reqs: [
          FREE_B,
          { code: "R1", skills: ["bb-serie-b"] },
          { code: "R2", skills: ["bb-acro", "bb-acro-2"], choice: "uno adelante o lateral, y otro atrás" },
          { code: "R3", skills: ["bb-acro-b"] },
          { code: "R4", skills: ["bb-giro-g3"], choice: "o rol o tijera del Código" },
        ],
      },
      FX: {
        gear: ["8 elementos como máximo", "Sin dobles mortales"],
        vd: "B en acrobacia y C en danza",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-sb"] },
          { code: "R2", skills: ["fx-2lineas"] },
          { code: "R3", skills: ["fx-mortal-ad"], choice: "puede ser la salida" },
          { code: "R4", skills: ["fx-giro-b"] },
        ],
      },
    },
  },
  {
    propose: { "vt-fig": "1.02" },
    id: "B8",
    name: "Base 8",
    page: 12,
    time: "1 min 15 s",
    kind: "libre",
    spec: {
      VT: {
        gear: ["Trampolín simple o doble", "Plataforma a 1,25 m"],
        d: "El valor del salto en el Código",
        bonus: [],
        reqs: [{ code: "Salto", skills: ["vt-fig"] }],
      },
      UB: {
        gear: ["8 elementos como máximo", "Sin vuelo en la misma banda"],
        vd: "D",
        d: VD,
        bonus: [
          { text: "R2 de valor C: +0,30" },
          { text: "Dos circulares seguidos a 45°, iguales o no: +0,30", id: "ub-dos" },
          { text: "Cambio de la superior a la inferior: +0,30" },
        ],
        notes: LIBRE.slice(1),
        comp: ["ub-salida"],
        reqs: [
          { code: "R1", skills: ["molino"] },
          { code: "R2", skills: ["quinta"] },
          { code: "R3", skills: ["cambio-cop"] },
          { code: "R4", skills: ["imp-vert"] },
        ],
      },
      BB: {
        gear: ["Barra a 1,25 m", "8 elementos como máximo"],
        vd: "D",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        comp: ["bb-salida"],
        reqs: [
          FREE_B,
          { code: "R1", skills: ["bb-serie-libre"] },
          { code: "R2", skills: ["bb-serie-acro"], choice: "proponemos rueda y arco atrás" },
          { code: "R3", skills: ["bb-vuelo"], choice: "diferente al R2" },
          { code: "R4", skills: ["bb-giro-g3"], choice: "o rol o tijera del Código" },
        ],
      },
      FX: {
        gear: ["8 elementos como máximo", "Sin dobles mortales"],
        vd: "C en acrobacia y D en danza",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-c"] },
          { code: "R2", skills: ["fx-2lineas-dif"] },
          { code: "R3", skills: ["fx-mortal-ad"], choice: "puede ser la salida" },
          { code: "R4", skills: ["fx-giro-libre"] },
        ],
      },
    },
  },
  {
    propose: { "vt-fig": "1.02" },
    id: "B9",
    name: "Base 9",
    page: 13,
    time: "1 min 15 s",
    kind: "libre",
    spec: {
      VT: {
        gear: ["Trampolín simple o doble", "Plataforma a 1,25 m"],
        d: "El valor del salto en el Código",
        bonus: [],
        reqs: [{ code: "Salto", skills: ["vt-fig"] }],
      },
      UB: {
        gear: ["8 elementos como máximo", "Sin vuelo en la misma banda"],
        vd: "D",
        d: "RC, uno o dos de 0,50, más VD, VE y bonificaciones",
        bonus: [{ text: "Elemento con 180° o más por la vertical: +0,30" }, { text: "Cambio de la superior a la inferior: +0,30" }],
        notes: LIBRE.slice(1),
        comp: ["ub-salida"],
        reqs: [{ code: "RC", skills: ["ub-rc"], choice: "de uno a dos" }],
      },
      BB: {
        gear: ["Barra a 1,25 m", "8 elementos como máximo"],
        vd: "D",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        comp: ["bb-salida"],
        reqs: [
          FREE_B,
          { code: "R1", skills: ["bb-serie-libre"] },
          { code: "R2", skills: ["bb-serie-vuelo"], choice: "proponemos arco atrás y flic-flac" },
          { code: "R3", skills: ["bb-acro-3"] },
          { code: "R4", skills: ["bb-giro-g3"], choice: "o rol o tijera del Código" },
        ],
      },
      FX: {
        gear: ["8 elementos como máximo", "Sin dobles mortales"],
        vd: "D",
        d: VD,
        bonus: [],
        notes: [...LIBRE, LONG],
        reqs: [
          { code: "R1", skills: ["fx-pasaje-c"] },
          { code: "R2", skills: ["fx-linea-at"] },
          { code: "R3", skills: ["fx-linea-ad"] },
          { code: "R4", skills: ["fx-giro-b"] },
        ],
      },
    },
  },
  {
    propose: { "vt-fig": "1.02" },
    id: "B10",
    name: "Base 10",
    page: 14,
    time: "1 min 15 s",
    kind: "libre",
    spec: {
      VT: {
        gear: ["1 trampolín", "Plataforma a 1,25 m"],
        d: "El valor del salto en el Código",
        bonus: [],
        reqs: [{ code: "Salto", skills: ["vt-fig"] }],
      },
      UB: {
        gear: ["8 elementos como máximo", "Sin vuelo en la misma banda"],
        vd: "D",
        d: "RC, dos o tres de 0,50, más VD, VE y bonificaciones",
        bonus: [{ text: "Dos circulares a la vertical de los grupos 2, 4 o 5: +0,30" }],
        notes: LIBRE.slice(1),
        comp: ["ub-salida"],
        reqs: [{ code: "RC", skills: ["ub-rc"], choice: "de dos a tres" }],
      },
      BB: {
        gear: ["Barra a 1,25 m", "8 elementos como máximo"],
        vd: "D",
        d: "RC, tres o cuatro de 0,50, más VD, VE y bonificaciones",
        bonus: [],
        notes: [...LIBRE, LONG],
        comp: ["bb-salida"],
        reqs: [FREE_B, { code: "RC", skills: ["bb-rc"], choice: "tres como mínimo" }],
      },
      FX: {
        gear: ["8 elementos como máximo", "Sin dobles mortales"],
        vd: "D",
        d: "RC, de uno a tres de 0,50, más VD, VE y bonificaciones",
        bonus: [],
        notes: [...LIBRE, LONG],
        reqs: [{ code: "RC", skills: ["fx-rc"], choice: "de uno a tres" }],
      },
    },
  },
];
export const skillsOf = (level: Level) =>
  appsOf(level).flatMap((app) => specOf(level, app).reqs.flatMap(({ code, skills }) => skills.map((id) => ({ app, code, id }))));
