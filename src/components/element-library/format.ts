/**
 * Formato de los datos de la biblioteca para la academia. Sin dependencias de
 * servidor: lo usan la pantalla de la biblioteca y el selector de elementos.
 */

/** Letra «D» tal cual; puntos (salto y rítmica) con coma decimal: 4.2 → «4,20 p.». */
export function formatCatalogValue(element: { valueLetter: string | null; valuePoints: number | null }): string {
  if (element.valueLetter) return element.valueLetter;
  if (element.valuePoints !== null && Number.isFinite(element.valuePoints)) {
    return `${element.valuePoints.toFixed(2).replace(".", ",")} p.`;
  }
  return "Sin valor";
}

/** Referencia del Código, solo como referencia: «3.12» → «Nº 3.12». */
export function formatFigReference(reference: string): string {
  return `Nº ${reference}`;
}

/** Los grupos de las dificultades corporales de rítmica (los de `editions.json`): su nombre dice más que su número. */
export const BODY_GROUPS: Readonly<Record<string, string>> = { "1": "Saltos", "2": "Equilibrios", "3": "Rotaciones" };

/** Dónde está en la biblioteca: «Grupo 4» en artística, «Saltos» en rítmica. */
export function elementGroupName(element: { apparatus: string; group: string }): string {
  return (element.apparatus === "body" && BODY_GROUPS[element.group]) || formatCatalogGroup(element.group);
}

/** «Grupo 4» o, si la edición le da nombre, «Grupo 4 · Yurchenko: rondada y mortal atrás». */
export function formatCatalogGroup(group: string, label?: string | null): string {
  return label ? `Grupo ${group} · ${label}` : `Grupo ${group}`;
}

/** Con media vuelta ya están enteras (12.1.2 del Código); las demás, con una vuelta. */
const HALF_TURN = new Set(["3.505", "3.804", "3.805", "3.1405", "3.2003"]);
/** Cada rotación más suma 0,20, menos en estas (12.2.5 a 12.2.8 del Código). */
const TENTH = new Set(["3.101", "3.301", "3.1105", "3.1501", "3.1801", "3.1902", "3.2003"]);
/** Suma aunque el talón esté en el suelo o no haya talón que bajar (12.2.3, 12.10 y filas 18 a 20 de su tabla). */
const ANY_HEEL = new Set(["3.1105", "3.1801", "3.1902", "3.2003"]);
/** Las filas 16, 17, 21 y 22 van aparte. */
const ON_THEIR_OWN: Readonly<Record<string, string>> = {
  "3.1601": "Cada vuelta más suma 0,10, hasta diez repeticiones.",
  "3.1602": "Cada vuelta más suma 0,10, hasta diez repeticiones.",
  "3.1704": "En serie, cada vuelta es otra dificultad.",
  "3.2101": "Dar más vueltas no suma.",
  "3.2202": "Dar más vueltas no suma.",
};

/** Lo que el valor no dice solo, en los equilibrios sobre el pie (filas 1 a 14 de su tabla) y en las rotaciones. Se dice una vez aquí, no en cada ficha. */
export function valueNote({ apparatus, figReference }: { apparatus: string; figReference: string | null }): string | null {
  if (apparatus !== "body" || !figReference) return null;
  if (/^2\.([1-9]|1[0-4])0\d$/.test(figReference)) return "Es su valor en relevé. En pie plano, 0,10 menos.";
  if (!figReference.startsWith("3.")) return null;
  // De las de media vuelta, el Código no dice cuántos grados tiene la rotación que suma: se usa su palabra.
  const half = HALF_TURN.has(figReference);
  const more =
    ON_THEIR_OWN[figReference] ??
    `Cada ${half ? "rotación" : "vuelta"} más${ANY_HEEL.has(figReference) ? "" : ", sin bajar el talón,"} suma ${TENTH.has(figReference) ? "0,10" : "0,20"}.`;
  return `Es su valor con ${half ? "media vuelta" : "una vuelta entera"}. ${more}`;
}
