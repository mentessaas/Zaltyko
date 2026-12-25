import type { ReactNode } from "react";

import type { CoachAccount } from "@/modules/coach-account/domain/coach-account";

import { joinNames } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { disciplineLook, disciplineWords } from "./words";

/** "Entrena rítmica, en Marbella". */
export const whatSheCoaches = ({ disciplines, zone }: CoachAccount): string =>
  `Entrena ${joinNames(disciplines.map((one) => disciplineWords[one].toLowerCase()))}${zone ? `, en ${zone}` : ""}`;

/** Who she is, on the cloth of what she coaches. */
export function CoachCard({ account, children }: { account: CoachAccount; children?: ReactNode }) {
  const look = disciplineLook[account.disciplines[0]!];
  return (
    <header
      style={groupVars(look)}
      className="club-edge relative isolate mb-7 overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-10"
    >
      <Cloth look={look} />
      <h1 className="relative break-words text-[clamp(34px,5vw,60px)] font-bold leading-none">{account.displayName}</h1>
      <p className="relative mt-3 text-xl leading-snug">
        {whatSheCoaches(account)}
      </p>
      <div aria-hidden="true" className="relative mt-5 flex gap-2">
        {account.disciplines.map((one) => (
          <span key={one} className="rounded-[18px] bg-club-paper p-2.5">
            <Leotard look={disciplineLook[one]} className="w-11" />
          </span>
        ))}
      </div>
      {children ? <div className="relative mt-6 flex flex-wrap items-center gap-x-5 gap-y-1">{children}</div> : null}
    </header>
  );
}
