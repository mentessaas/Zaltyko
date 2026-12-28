import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { isClubEventsFlagOn } from "@/modules/club-events/domain/club-event";
import { isFamilyAccessFlagOn } from "@/modules/family-access/domain/family-access-contract";

import { AccountMenu } from "../AccountMenu";
import { ClubRoot } from "../ClubRoot";
import { ClubTabs } from "../ClubTabs";

interface FamilyShellProps {
  active: "home" | "fees" | "notices" | null;
  /** Whose club it is. With several, or none, the brand. */
  title?: string | null;
  /** Whose session it is: a family often has more than one address. */
  email?: string | null;
  /** The public demo: nobody is signed in. */
  demo?: boolean;
  children: ReactNode;
}

/** The frame of the family's screens. Server-only: the switch for the notices is read here. */
export function FamilyShell({ active, title, email, demo = false, children }: FamilyShellProps) {
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      <header className="club-top flex items-center gap-4 px-4 py-2.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-7 lg:py-3">
        <a
          href="#family-portal-content"
          className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <p className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold">
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          <span className="truncate">{title?.trim() || "Zaltyko"}</span>
        </p>
        <ClubTabs
          label="Tu familia"
          items={[
            { href: "/familia", label: "Hoy", icon: "hoy", active: active === "home" },
            { href: "/familia/cuotas", label: "Cuotas", icon: "cobros", active: active === "fees" },
            ...(isFamilyAccessFlagOn() && !demo
              ? [{ href: "/familia/avisos", label: "Avisos", icon: "avisos" as const, active: active === "notices" }]
              : []),
          ]}
        />
        <div className="flex shrink-0 lg:justify-self-end">
          {demo ? null : <AccountMenu email={email} help="familia" events={isClubEventsFlagOn()} />}
        </div>
      </header>
      <main
        id="family-portal-content"
        tabIndex={-1}
        className="mx-auto max-w-[1080px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 outline-none lg:px-7 lg:pb-16 lg:pt-5"
      >
        {children}
      </main>
    </ClubRoot>
  );
}
