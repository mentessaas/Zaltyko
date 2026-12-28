import type { ReactNode } from "react";

import { ClubRoot } from "./ClubRoot";

/**
 * The menu and what goes under it, for the club and for its demo.
 * `--club-tabs-height` is what the menu covers at the bottom of a phone.
 */
export function ClubFrame({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      {/* On paper, only the page. */}
      <div className="contents print:hidden">{nav}</div>
      <main
        id="owner-workspace-content"
        tabIndex={-1}
        className="mx-auto max-w-[1336px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 outline-none lg:px-7 lg:pb-16 lg:pt-5"
      >
        {children}
      </main>
    </ClubRoot>
  );
}
