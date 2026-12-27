import type { Place, Who } from "./season";
/**
 * What the RFEG asks for in 2027 (technical programme, pages 4 to 7), in our words and requirement by requirement: all
 * the series of a level together are its four routines, with nothing left out. `ids`: what of it has a card in the library.
 * `own`: what has none; the coach writes it, and it has its place in the year all the same.
 */
export interface Series { place: Place; text: string; ids: readonly string[]; own?: readonly string[] }
export interface Own { id: string; place: Place; text: string; note?: string; /** What has to come out before it is started. */ needs?: readonly string[]; /** It has a card, in the stretching part of the library. */ card?: string }

const LANZAR: Own = { id: "lanzar", place: "barra", text: "los dos lanzamientos de pierna" };
/** Asked for and without a card, in the order they are started. */
export const NO_CARD: Partial<Record<Who, readonly Own[]>> = {
  base1: [
    { id: "pies-juntos", place: "suelo", text: "la rueda a pies juntos", note: "antes de unirla a la voltereta atrás", needs: ["rue-lateral"] },
    LANZAR,
    { id: "passe-suelo", place: "suelo", text: "el medio giro en passé" },
    { id: "entrada", place: "barra", text: "la entrada a horcajadas" },
    { id: "galope", place: "suelo", text: "galope y tijera", note: "el galope también va en la barra" },
    { id: "lateral", place: "barra", text: "el desplazamiento lateral" },
  ],
  base2: [
    { id: "paloma", place: "salto", text: "la paloma, con carrera y trampolín", needs: ["pin-pared", "stl-batida"] },
    { id: "horizontal", place: "barra", text: "aguantar la pierna en horizontal" },
    { id: "passe-suelo", place: "suelo", text: "el giro en passé" },
    LANZAR,
    { id: "zancada", place: "suelo", text: "zancada y galope", note: "el galope también va en la barra" },
  ],
  base3: [
    { id: "paloma", place: "salto", text: "la paloma, con carrera y trampolín", needs: ["pin-pared", "stl-batida"] },
    { id: "puente", place: "suelo", text: "el puente", note: "es el paso de antes del arco", card: "cam-puente" },
    { id: "rol", place: "barra", text: "el rol adelante", note: "primero en una línea y en barra baja", needs: ["rod-adelante"] },
    { id: "arco", place: "suelo", text: "el arco de una pierna", note: "contigo, y solo si el puente sale" },
    { id: "passe-barra", place: "barra", text: "el medio giro en passé" },
    { id: "giro-360", place: "suelo", text: "el giro de 360° en passé" },
    { id: "danza-barra", place: "barra", text: "la serie de danza" },
    { id: "danza-suelo", place: "suelo", text: "el pasaje de danza" },
    { id: "medio-giro", place: "suelo", text: "el salto con medio giro", needs: ["pin-voltereta"] },
  ],
};
export const ROUTINE: Partial<Record<Who, readonly Series[]>> = {
  base1: [
    { place: "salto", text: "carrera, batida y salto extendido", ids: ["stl-carrera", "stl-batida"] },
    { place: "salto", text: "pino y caer tumbada, de una pieza", ids: ["stl-pino-caer"] },
    { place: "paralelas", text: "pies a la banda 3 segundos y un vuelo", ids: ["par-escuadra", "par-vuelos"] },
    { place: "paralelas", text: "vuelta atrás a subir al apoyo y salida con impulso atrás", ids: ["par-subida", "par-impulso"] },
    { place: "barra", text: "entrada a horcajadas, relevé, salto extendido y galope", ids: ["bar-salto"], own: ["entrada", "galope"] },
    { place: "barra", text: "passé con una pierna y con la otra, y los dos lanzamientos", ids: ["bar-passe"], own: ["lanzar"] },
    { place: "barra", text: "desplazamiento lateral y salida con salto", ids: ["bar-salto"], own: ["lateral"] },
    { place: "suelo", text: "antesalto, rueda a pies juntos y voltereta atrás", ids: ["rue-antesalto", "rue-lateral", "rod-atras"], own: ["pies-juntos"] },
    { place: "suelo", text: "pino y voltereta con salto extendido", ids: ["pin-voltereta"] },
    { place: "suelo", text: "galope y tijera, y medio giro en passé", ids: [], own: ["galope", "passe-suelo"] },
  ],
  base2: [
    { place: "salto", text: "carrera, batida y paloma a caer de espaldas", ids: ["stl-carrera", "stl-batida", "stl-pino-caer"], own: ["paloma"] },
    { place: "paralelas", text: "escuadra, pies a la banda y dos vuelos", ids: ["par-escuadra", "par-vuelos"] },
    { place: "paralelas", text: "subir al apoyo, impulso a la horizontal y salida", ids: ["par-subida", "par-impulso"] },
    { place: "barra", text: "galope y salto extendido, y salida con salto", ids: ["bar-salto"], own: ["zancada"] },
    { place: "barra", text: "passé y medio giro a dos pies", ids: ["bar-passe", "bar-medio-giro"] },
    { place: "barra", text: "los dos lanzamientos y la pierna en horizontal", ids: ["bar-paseos"], own: ["lanzar", "horizontal"] },
    { place: "suelo", text: "antesalto y dos ruedas seguidas", ids: ["rue-antesalto", "rue-lateral"] },
    { place: "suelo", text: "pino y voltereta, salto extendido y voltereta atrás", ids: ["pin-voltereta", "rod-atras"] },
    { place: "suelo", text: "zancada y galope, y el giro en passé", ids: [], own: ["zancada", "passe-suelo"] },
  ],
  base3: [
    { place: "salto", text: "carrera, batida y paloma a caer de espaldas", ids: ["stl-carrera", "stl-batida", "stl-pino-caer"], own: ["paloma"] },
    { place: "paralelas", text: "escuadra, pies a la banda, tres vuelos y subir al apoyo", ids: ["par-escuadra", "par-vuelos", "par-subida"] },
    { place: "paralelas", text: "impulso a la horizontal, vuelta atrás al apoyo y poltrón", ids: ["par-impulso", "par-vuelta-atras", "par-poltron"] },
    { place: "barra", text: "serie de danza y medio giro en passé", ids: ["bar-salto"], own: ["danza-barra", "passe-barra"] },
    { place: "barra", text: "rol adelante", ids: [], own: ["rol"] },
    { place: "barra", text: "vertical y salida en rondada", ids: ["bar-vertical", "bar-rondada"] },
    { place: "suelo", text: "rondada, salto extendido y voltereta atrás", ids: ["rue-rondada", "rod-atras"] },
    { place: "suelo", text: "antesalto, rueda y pino con voltereta a salto con medio giro", ids: ["rue-lateral", "pin-voltereta"], own: ["medio-giro"] },
    { place: "suelo", text: "pasaje de danza con giro de 360°", ids: [], own: ["danza-suelo", "giro-360"] },
    { place: "suelo", text: "arco de una pierna", ids: [], own: ["puente", "arco"] },
  ],
};
export const ASKED: Partial<Record<Who, readonly string[]>> = Object.fromEntries(
  Object.entries(ROUTINE).map(([who, series]) => [who, [...new Set(series.flatMap(({ ids }) => ids))]])
);
/** OURS. What a group usually brings to each level: where the year of the one before ends. She takes out what does not come out. */
export const USUAL_KNOWN: Record<Who, readonly string[]> = {
  peques: [],
  iniciacion: ["sal-saltos", "sal-cajon", "rod-balancin", "rod-cuna", "pin-conejo", "par-colgada", "bar-jirafa"],
  base1: ["sal-saltos", "sal-cajon", "sal-aro", "rod-adelante", "rod-atras-cuna", "pin-pared", "rue-lateral", "stl-carrera", "stl-batida", "par-monos", "par-apoyo", "par-impulso", "par-rampa", "bar-paseos", "bar-salto", "bar-passe"],
  base2: ["stl-pino-caer", "stl-batida", "stl-carrera", "par-vuelos", "par-subida", "par-impulso", "bar-salto", "bar-passe", "bar-paseos", "rue-antesalto", "rue-lateral", "rod-atras", "pin-voltereta"],
  base3: ["stl-pino-caer", "stl-batida", "stl-carrera", "par-vuelos", "par-subida", "par-impulso", "par-escuadra", "bar-salto", "bar-passe", "bar-paseos", "bar-medio-giro", "rue-antesalto", "rue-lateral", "rod-atras", "pin-voltereta"],
};
/** Height of the mats at the vault. The beam is at one metre in the three levels. */
export const MATS: Partial<Record<Who, number>> = { base1: 60, base2: 60, base3: 80 };
