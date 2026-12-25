import type { ClubSectionId } from "@/lib/club-ui/sections";
import { cn } from "@/lib/utils";

/** One hand, one stroke: the icons of the approved prototype. */
export type IconName =
  ClubSectionId | "avisos" | "cuenta" | "buscar" | "mas" | "cerrar" | "anterior" | "siguiente" | "movil" | "hecho";

const ICONS: Record<IconName, string> = {
  hoy: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0ZM12 7.5V12l3 2",
  gimnastas:
    "M9 4c.6 2.4 5.4 2.4 6 0l3 1.4 3 6-3 1.4-1.6-2.4c-.4 3-.2 4.6.2 6-1.6.6-3 1.8-3.4 3.6h-2.4c-.4-1.8-1.8-3-3.4-3.6.4-1.4.6-3 .2-6L6 12.8 3 11.4l3-6L9 4Z",
  horario: "M4 6h16v14H4zM4 10.5h16M9 3.5V7M15 3.5V7",
  cobros: "M4 7h16v11H4zM4 11h16M8 15h3",
  club: "M4 20V9l8-5 8 5v11M9.5 20v-6h5v6",
  avisos: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 21h4",
  buscar: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20",
  mas: "M12 5v14M5 12h14",
  cerrar: "M6 6l12 12M18 6 6 18",
  anterior: "M6 14.5l6-6 6 6",
  siguiente: "M6 9.5l6 6 6-6",
  hecho: "M5 12.5l4.5 4.5L19 7.5",
  movil:
    "M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5ZM11 17.5h2",
  cuenta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5",
};

/** Decorative: there is always a word next to it. */
export function ClubIcon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("h-[22px] w-[22px] shrink-0", className)}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
