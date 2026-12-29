import type { Sport } from "./programme";

/**
 * Whose programme the clubs of each country compete with, in women's artistic (docs/documentacion/Zaltyko/paises, checked on
 * 19 November 2026). In Zaltyko there are the one of the RFEG, for the three, and the one of rhythmic of the Mexican federation. What is of USA
 * Gymnastics cannot be copied nor summarised without its written permission (ADR-0029).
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

/**
 * Null when what each level asks for is in Zaltyko: also in a club that has not said where it is, with the name of the federation in sight.
 * Where it is not, the club writes it, and here is why.
 */
export function whyNoProgramme(country: string | null, sports: readonly Sport[] = ["gaf"]): string | null {
  const code = country?.toUpperCase() ?? "ES";
  const kind = Object.hasOwn(PROGRAMMES, code) ? PROGRAMMES[code] : undefined;
  // Of one that has several, it is enough that one of them can be chosen.
  if (kind === "ready" || (code === "MX" && sports.includes("gr"))) return null;
  const name = nameOf(code);
  if (code === "MX" && !sports.includes("gaf")) {
    return "La Federación Mexicana no tiene publicado su programa varonil 2025–2028, y parte de él es de USA Gymnastics, que no deja copiarlo. Por eso lo escribes tú, con tu documento delante.";
  }
  // What is written here of each country is of women's artistic; in the United States, of the three.
  if (kind === "usag" && (code === "US" || sports.includes("gaf"))) {
    return `En ${name} los niveles son de USA Gymnastics, que no deja copiar ni resumir lo que piden sin permiso escrito. Por eso lo escribes tú, con tu documento delante.`;
  }
  if (kind === "own" && sports.includes("gaf")) return `La federación de ${name} publica su propio programa, y todavía no está en Zaltyko. Mientras, lo escribes tú, con su documento delante.`;
  return `Todavía no tenemos el programa de ${name}. Mientras, lo escribes tú, con el documento de tu federación delante.`;
}
function nameOf(code: string): string {
  try {
    return new Intl.DisplayNames("es", { type: "region" }).of(code) ?? "tu país";
  } catch {
    return "tu país";
  }
}
