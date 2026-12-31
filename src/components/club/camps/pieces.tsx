import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import type { PublicCamp } from "@/modules/camps/domain/camp";
import type { ClubSport } from "@/modules/club-rules/domain/rules";

import { Cloth, groupVars, Leotard } from "../Leotard";

const look = (color: string, cut: string, shape: LeotardLook["shape"]): LeotardLook => ({ color: LEOTARD_COLORS.find(({ id }) => id === color)!, cut: LEOTARD_CUTS.find(({ id }) => id === cut)!, shape });
/** A camp is of no group: each sport has its own cloth. */
export const SPORT_LOOKS: Readonly<Record<ClubSport, LeotardLook>> = { gaf: look("frambuesa", "v", "leotard"), gam: look("cielo", "side", "singlet"), gr: look("violeta", "wave", "leotard") };

/** The poster, under the name of the camp and of its club: what it is, when and how much. */
export function Poster({ camp: { sport, sportName, when, hours, price, place } }: { camp: Pick<PublicCamp, "sport" | "sportName" | "when" | "hours" | "price" | "place"> }) {
  return (
    <div style={groupVars(SPORT_LOOKS[sport])} className="relative isolate grid justify-items-center gap-1.5 overflow-hidden rounded-[22px] bg-group px-5 py-7 text-center text-club-paper">
      <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-clip"><Cloth look={SPORT_LOOKS[sport]} /></span>
      <p className="text-xl font-semibold first-letter:uppercase">{sportName}</p>
      <span className="my-2.5 rounded-[26px] bg-club-paper p-3"><Leotard look={SPORT_LOOKS[sport]} className="w-24" /></span>
      <h2 className="text-[28px] font-bold leading-tight [text-wrap:balance]">{when}</h2>
      <p className="first-letter:uppercase">{hours}. {price ?? "Gratis"}{place ? `. ${place}` : ""}</p>
    </div>
  );
}

/** «9:00 Ballet», «lunes 22 Pelota». */
export function PlanLines({ lines, className }: { lines: ReadonlyArray<{ when: string; what: string }>; className?: string }) {
  return (
    <ul className={cn("grid gap-2.5", className)}>
      {lines.map(({ when, what }, index) => (
        <li key={index} className="grid grid-cols-[104px_minmax(0,1fr)] gap-2.5">
          <b className="font-semibold first-letter:uppercase">{when}</b>
          <span>{what}</span>
        </li>
      ))}
    </ul>
  );
}
export const shortHour = (time: string) => time.replace(/^0/, "");
