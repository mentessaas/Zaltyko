import { cn } from "@/lib/utils";

import { Cloth, groupVars, Leotard } from "../Leotard";
import { webLook } from "./looks";

/* Pieces of the app as they are inside, with an invented club. */

export const BASE1 = webLook("frambuesa", "v");
export const BASE3 = webLook("esmeralda", "diag");
export const MINI = webLook("violeta", "wave");
const AFTERNOON = [
  { at: "16:15", name: "Base 1", where: "Tapiz grande, con Marta", look: BASE1 },
  { at: "16:30", name: "Masculina base", where: "Zona de aparatos, con Iván", look: webLook("cielo", "band") },
  { at: "17:30", name: "Base 3", where: "Tapiz grande, con Marta", look: BASE3 },
  { at: "17:45", name: "Rítmica mini", where: "Sala de rítmica, con Nerea", look: MINI },
  { at: "19:00", name: "Rítmica conjunto", where: "Sala de rítmica, con Nerea", look: webLook("mandarina", "sun") },
  { at: "19:15", name: "Nivel 5", where: "Tapiz grande, con Iván", look: webLook("granate", "gems") },
];
const OWED = [
  { who: "Pilar Vidal", girls: "Alma y Noa", owes: "90 €", since: "Desde el 5 de diciembre", look: BASE3 },
  { who: "Marcos Rey", girls: "Aitana", owes: "38 €", since: "Desde el 5 de diciembre", look: BASE1 },
  { who: "Nuria Sanz", girls: "Claudia", owes: null, since: "Pagada", look: MINI },
];
const LEVEL = [
  ["Rueda lateral", true],
  ["Vertical contra la pared", true],
  ["Puente desde el suelo", true],
  ["Rondada", false],
] as const;

const Check = () => (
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

export function AfternoonPiece() {
  return (
    <ol className="grid gap-2">
      {AFTERNOON.map(({ at, name, where, look }) => (
        <li
          key={name}
          style={groupVars(look)}
          className="club-edge relative isolate grid min-h-[68px] grid-cols-[62px_minmax(0,1fr)] items-center gap-x-3 overflow-clip rounded-[20px] bg-group px-5 py-2.5 text-club-paper sm:grid-cols-[62px_minmax(0,1fr)_auto]"
        >
          <Cloth look={look} />
          <time className="relative font-semibold">{at}</time>
          <b className="relative font-club-display text-xl font-bold leading-tight">{name}</b>
          <span className="relative text-[15px] max-sm:col-start-2">{where}</span>
        </li>
      ))}
    </ol>
  );
}

export function OwedPiece() {
  return (
    <ul className="w-full">
      {OWED.map(({ who, girls, owes, since, look }) => (
        <li key={who} className="flex min-h-[66px] items-center gap-3 border-t border-club-line first:border-0">
          <Leotard look={look} className="w-9" />
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block font-semibold">{who}</b>
            <span className="text-[15px] text-club-soft">{girls}</span>
          </span>
          <span className="text-right leading-tight">
            {owes ? <b className="block font-club-display text-lg font-bold text-club-due">{owes}</b> : null}
            <span className="text-[15px] text-club-soft">{since}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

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

export function FamilyPiece() {
  return (
    <div style={groupVars(MINI)} className="relative isolate overflow-clip rounded-[24px] bg-group p-5 text-club-paper">
      <Cloth look={MINI} />
      <div className="relative flex items-center gap-4">
        <span className="rounded-[18px] bg-club-paper p-2.5">
          <Leotard look={MINI} name="Lucía Vega" className="w-14" />
        </span>
        <p className="font-club-display text-2xl font-bold leading-tight">Lucía entrena hoy a las 17:45</p>
      </div>
      <p className="relative mt-3">Rítmica mini con Nerea, hasta las 18:45.</p>
    </div>
  );
}
