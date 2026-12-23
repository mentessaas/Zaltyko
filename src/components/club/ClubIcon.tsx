import type { ClubSectionId } from "@/lib/club-ui/sections";
import { cn } from "@/lib/utils";

/** One hand, one stroke: the icons of the approved prototype. */
const ICONS: Record<ClubSectionId | "cuenta", string> = {
  hoy: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0ZM12 7.5V12l3 2",
  gimnastas:
    "M9 4c.6 2.4 5.4 2.4 6 0l3 1.4 3 6-3 1.4-1.6-2.4c-.4 3-.2 4.6.2 6-1.6.6-3 1.8-3.4 3.6h-2.4c-.4-1.8-1.8-3-3.4-3.6.4-1.4.6-3 .2-6L6 12.8 3 11.4l3-6L9 4Z",
  horario: "M4 6h16v14H4zM4 10.5h16M9 3.5V7M15 3.5V7",
  cobros: "M4 7h16v11H4zM4 11h16M8 15h3",
  club: "M4 20V9l8-5 8 5v11M9.5 20v-6h5v6",
  cuenta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5",
};

/** Decorative: there is always a word next to it. */
export function ClubIcon({ name, className }: { name: keyof typeof ICONS; className?: string }) {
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
