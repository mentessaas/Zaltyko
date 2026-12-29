import { cn } from "@/lib/utils";
import type { Place } from "@/modules/group-season/domain/season";

/** The apparatus of men's, and what is worked in rhythmic. */
export type SeasonPlace = Place | "arcos" | "anillas" | "paralelas-simetricas" | "barra-fija" | "cuerpo" | "aparato" | "conjunto" | "ejercicio";

/** Each apparatus from the side. Its name is always next to it, or in the name of what is done there. */
const DRAWN: Record<SeasonPlace, string> = {
  suelo: "M3 22H25M8 22L14 8L20 22",
  barra: "M3 10H25M7 10V22M21 10V22",
  paralelas: "M3 7H18M10 13H25M6 7V23M22 13V23",
  salto: "M12 11Q19 6 25 11V14H12ZM18 14V23M3 23L9 19",
  arcos: "M3 13H25V18H3ZM9 13V9H12V13M16 13V9H19V13M8 18V24M20 18V24",
  anillas: "M9 3V13M19 3V13M9 13A3.5 3.5 0 1 0 9 20A3.5 3.5 0 1 0 9 13M19 13A3.5 3.5 0 1 0 19 20A3.5 3.5 0 1 0 19 13",
  "paralelas-simetricas": "M3 8H21M7 12H25M7 8V23M21 12V23",
  "barra-fija": "M4 5H24M6 5V24M22 5V24",
  cuerpo: "M14 3.5A2 2 0 1 0 14 7.5A2 2 0 1 0 14 3.5M14 11V15M7 12L14 11L21 9M4 20L14 15L24 17",
  aparato: "M11 4A8 8 0 1 0 11 20A8 8 0 1 0 11 4M22 18A3 3 0 1 0 22 24A3 3 0 1 0 22 18",
  conjunto: "M14 4V8M6 12V16M22 12V16M9 20V24M19 20V24",
  ejercicio: "M4 24L11 15C13 7 17 7 17 12S21 16 24 7",
};

export function PlaceIcon({ place, className }: { place: SeasonPlace; className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={cn("h-[26px] w-[26px] shrink-0", className)}>
      <path d={DRAWN[place]} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
