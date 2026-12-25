import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { CoachAccount } from "@/modules/coach-account/domain/coach-account";
import type { StaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { HerGymnast } from "../gymnast/HerGymnast";
import { joinNames } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { disciplineLook, disciplineWords } from "./words";

/** "Entrena rítmica, en Marbella". */
export const whatSheCoaches = ({ disciplines, zone }: CoachAccount): string =>
  `Entrena ${joinNames(disciplines.map((one) => disciplineWords[one].toLowerCase()))}${zone ? `, en ${zone}` : ""}`;

/** Who she is, on the cloth of what she coaches. With her drawing, if she has made one. */
export function CoachCard({ account, avatar, children }: { account: CoachAccount; avatar?: StaffAvatar | null; children?: ReactNode }) {
  const look = disciplineLook[account.disciplines[0]!];
  return (
    <header
      style={groupVars(look)}
      className="club-edge relative isolate mb-7 overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-10"
    >
      <Cloth look={look} />
      <div className={cn("relative", avatar && "flex items-center gap-4 sm:gap-7")}>
        {avatar ? (
          <HerGymnast look={avatar.look} leotard={avatar.leotard} className="h-[212px] w-[118px] sm:w-[150px] lg:h-[260px] lg:w-[190px]">
            <Leotard look={avatar.leotard} className="w-[76px]" />
          </HerGymnast>
        ) : null}
        <div className="min-w-0">
          <h1 className={cn("break-words font-bold leading-none", avatar ? "text-[clamp(28px,5vw,60px)]" : "text-[clamp(34px,5vw,60px)]")}>
            {account.displayName}
          </h1>
          <p className={cn("mt-3 leading-snug", avatar ? "text-lg sm:text-xl" : "text-xl")}>{whatSheCoaches(account)}</p>
          <div aria-hidden="true" className="mt-5 flex flex-wrap gap-2">
            {account.disciplines.map((one) => (
              <span key={one} className="rounded-[18px] bg-club-paper p-2.5">
                <Leotard look={disciplineLook[one]} className={avatar ? "w-8 sm:w-11" : "w-11"} />
              </span>
            ))}
          </div>
        </div>
      </div>
      {children ? <div className="relative mt-6 flex flex-wrap items-center gap-x-5 gap-y-1">{children}</div> : null}
    </header>
  );
}
