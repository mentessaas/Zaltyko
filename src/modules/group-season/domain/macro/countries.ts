import type { Sport } from "./programme";

/**
 * Whose programme the clubs of each country compete with, in women's artistic (docs/documentacion/Zaltyko/paises, checked on
 * 19 November 2026). Only the RFEG is in Zaltyko. What is of USA Gymnastics cannot be copied nor summarised without its
 * written permission (ADR-0029).
 */
const PROGRAMMES: Readonly<Record<string, "ready" | "usag" | "own">> = {
  ES: "ready",
  MX: "usag",
  US: "usag",
  CO: "usag",
  CA: "usag",
  PE: "usag",
  VE: "usag",
  CL: "usag",
  CR: "usag",
  AR: "own",
  BR: "own",
  UY: "own",
};

/** Null when its levels can be chosen: also in a club that has not said where it is, with the name of the federation in sight. */
export function whyNoProgramme(country: string | null, sports: readonly Sport[] = ["gaf"]): string | null {
  const code = country?.toUpperCase() ?? "ES";
  const kind = Object.hasOwn(PROGRAMMES, code) ? PROGRAMMES[code] : undefined;
  if (kind === "ready") return null;
  const name = nameOf(code);
  // What is written here of each country is of women's artistic.
  if (!sports.includes("gaf")) return `Todavía no tenemos el programa de ${name} para esta modalidad. Por ahora solo está el de España.`;
  if (kind === "usag") {
    return `Los niveles de ${name} son de USA Gymnastics, que no deja copiarlos ni resumirlos sin permiso escrito. Por eso todavía no podemos hacer aquí el macrociclo de un grupo que compite.`;
  }
  if (kind === "own") return `La federación de ${name} publica su propio programa, y todavía no está en Zaltyko. Por ahora solo está el de España.`;
  return `Todavía no tenemos el programa de niveles de ${name}. Por ahora solo está el de España.`;
}
function nameOf(code: string): string {
  try {
    return new Intl.DisplayNames("es", { type: "region" }).of(code) ?? "tu país";
  } catch {
    return "tu país";
  }
}
