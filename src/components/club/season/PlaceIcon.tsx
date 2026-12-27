import { cn } from "@/lib/utils";
import type { Place } from "@/modules/group-season/domain/season";

/** Each apparatus from the side. Its name is always next to it, or in the name of what is done there. */
const DRAWN: Record<Place, string> = {
  suelo: "M3 22H25M8 22L14 8L20 22",
  barra: "M3 10H25M7 10V22M21 10V22",
  paralelas: "M3 7H18M10 13H25M6 7V23M22 13V23",
  salto: "M12 11Q19 6 25 11V14H12ZM18 14V23M3 23L9 19",
};

export function PlaceIcon({ place, className }: { place: Place; className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={cn("h-[26px] w-[26px] shrink-0", className)}>
      <path d={DRAWN[place]} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
