import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { isClubEventsFlagOn } from "@/modules/club-events/domain/club-event";
import { isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME, COACH_PROFILE } from "@/modules/coach-account/domain/coach-account";
import { isStaffAvatarAvailable } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import { STAFF_AVATAR_PAGE } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { AccountMenu } from "../AccountMenu";
import { ClubRoot } from "../ClubRoot";
import { ClubTabs } from "../ClubTabs";

interface CoachShellProps {
  active: "plans" | "library" | "account" | null;
  email?: string | null;
  /** Where she goes back to, if she is also in a club or in a family. */
  club?: string | null;
  /** Before her account is open there is nowhere to go. */
  tabs?: boolean;
  children: ReactNode;
}

/** The frame of a coach's own space (ADR-0036). There is no club in it. */
export async function CoachShell({ active, email, club, tabs = true, children }: CoachShellProps) {
  // Her card is part of her profile where there is one.
  const mine = tabs && (await isCoachProfileAvailable())
    ? { href: COACH_PROFILE, label: "Tu perfil" }
    : { href: `${COACH_HOME}/cuenta`, label: "Tu ficha" };
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      <header className="club-top flex items-center gap-4 px-4 py-2.5 print:hidden lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-7 lg:py-3">
        <a
          href="#coach-content"
          className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <p className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold">
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          Zaltyko
        </p>
        {tabs ? (
          <ClubTabs
            label="Tu espacio"
            items={[
              { href: COACH_HOME, label: "Planes", icon: "horario", active: active === "plans" },
              { href: `${COACH_HOME}/biblioteca`, label: "Biblioteca", icon: "gimnastas", active: active === "library" },
              { ...mine, icon: "cuenta", active: active === "account" },
            ]}
          />
        ) : null}
        <div className="flex shrink-0 lg:col-start-3 lg:justify-self-end">
          <AccountMenu
            email={email}
            events={isClubEventsFlagOn()}
            avatar={tabs && (await isStaffAvatarAvailable()) ? `${STAFF_AVATAR_PAGE}?desde=perfil` : undefined}
            elsewhere={club ? { href: club, label: club.startsWith("/familia") ? "Ir a mi familia" : "Ir a mi club" } : undefined}
          />
        </div>
      </header>
      <main
        id="coach-content"
        tabIndex={-1}
        className="mx-auto max-w-[1080px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 outline-none lg:px-7 lg:pb-16 lg:pt-5 print:p-0"
      >
        {children}
      </main>
    </ClubRoot>
  );
}
