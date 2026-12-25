import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";

import { Cloth, groupVars, Leotard } from "../Leotard";

/** The top of a dialog, in the leotard of what it is about. */
export function DressedTitle({ look, children }: { look: LeotardLook; children: ReactNode }) {
  return (
    <div
      style={groupVars(look)}
      className="relative isolate flex items-center gap-4 overflow-clip bg-group p-5 text-club-paper sm:p-6"
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10">
        <Cloth look={look} />
      </span>
      <span className="shrink-0 rounded-[16px] bg-club-paper p-2">
        <Leotard look={look} className="w-9" />
      </span>
      <h2 className="min-w-0 break-words text-[26px] font-bold sm:text-[28px]">{children}</h2>
    </div>
  );
}
