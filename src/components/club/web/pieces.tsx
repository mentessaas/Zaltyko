import { cn } from "@/lib/utils";

import { webLook } from "./looks";

/* Pieces of the app as they are inside, with an invented club. */

export const BASE1 = webLook("frambuesa", "v");
export const BASE3 = webLook("esmeralda", "diag");
export const MINI = webLook("violeta", "wave");
const LEVEL = [
  ["Rueda lateral", true],
  ["Vertical contra la pared", true],
  ["Puente desde el suelo", true],
  ["Rondada", false],
] as const;

export const Check = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-4 w-4 fill-none stroke-current"
    strokeWidth={3}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export function LevelPiece() {
  return (
    <ul className="w-full">
      {LEVEL.map(([element, done]) => (
        <li key={element} className="flex min-h-[50px] items-center gap-3 border-t border-club-line first:border-0">
          <span
            aria-hidden="true"
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full",
              done ? "bg-[#08754a] text-white" : "bg-club-fill-2"
            )}
          >
            {done ? <Check /> : null}
          </span>
          <span className={done ? "font-semibold" : "text-club-soft"}>{element}</span>
          <span className="sr-only">{done ? "conseguido" : "en ello"}</span>
        </li>
      ))}
    </ul>
  );
}
