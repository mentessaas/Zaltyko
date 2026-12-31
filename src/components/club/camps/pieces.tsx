import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import type { ClubSport } from "@/modules/club-rules/domain/rules";

import { Cloth, groupVars, Leotard } from "../Leotard";

const look = (color: string, cut: string, shape: LeotardLook["shape"]): LeotardLook => ({ color: LEOTARD_COLORS.find(({ id }) => id === color)!, cut: LEOTARD_CUTS.find(({ id }) => id === cut)!, shape });
/** A camp is of no group: each sport has its own cloth. */
export const SPORT_LOOKS: Readonly<Record<ClubSport, LeotardLook>> = { gaf: look("frambuesa", "v", "leotard"), gam: look("cielo", "side", "singlet"), gr: look("violeta", "wave", "leotard") };

/** The poster: what the family sees first, and what the club gives around. */
export function Poster({ club, sport, sportName, name, when, facts, heading: Heading = "h2" }: { club: string; sport: ClubSport; sportName: string; name: string; when: string; facts: string; heading?: "h2" | "p" }) {
  return (
    <div style={groupVars(SPORT_LOOKS[sport])} className="relative isolate grid justify-items-center gap-1.5 overflow-hidden rounded-[22px] bg-group px-5 py-7 text-center text-club-paper">
      <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-clip"><Cloth look={SPORT_LOOKS[sport]} /></span>
      <p className="font-semibold">{club}</p>
      <Heading className="text-[32px] font-bold leading-tight [text-wrap:balance]">{name}</Heading>
      <p className="text-xl font-bold first-letter:uppercase">{sportName}</p>
      <span className="my-2.5 rounded-[26px] bg-club-paper p-3"><Leotard look={SPORT_LOOKS[sport]} className="w-24" /></span>
      <p className="text-xl font-bold">{when}</p>
      <p className="first-letter:uppercase">{facts}</p>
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
