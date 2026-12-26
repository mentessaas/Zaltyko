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

/** Los equilibrios sobre el pie (filas 1 a 14 de su tabla) valen 0,10 menos en pie plano: se dice una vez, no en cada ficha. */
export const isBalanceOnTheFoot = ({ apparatus, figReference }: { apparatus: string; figReference: string | null }): boolean =>
  apparatus === "body" && /^2\.([1-9]|1[0-4])0\d$/.test(figReference ?? "");
