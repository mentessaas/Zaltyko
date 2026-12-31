"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { PortalLook } from "@/components/ui/portal-look";
import { cn } from "@/lib/utils";

import { AccountMenu } from "../AccountMenu";
import { ClubRoot, clubScope } from "../ClubRoot";
import { ClubTabs } from "../ClubTabs";
import { ADMIN_TABS, currentTab, isRedrawn } from "./sections";

interface AdminShellProps {
  email?: string | null;
  children: ReactNode;
}

/**
 * The frame of whoever runs Zaltyko, with the same menu as a club. A screen that
 * is not redrawn yet goes in a sheet of its own, at night: it was written in
 * white on dark, and `club-old` dresses it.
 */
export function AdminShell({ email, children }: AdminShellProps) {
  const pathname = usePathname();
  const tab = currentTab(pathname);
  return (
    <ClubRoot className="[--club-tabs-height:calc(66px+max(10px,env(safe-area-inset-bottom)))] lg:[--club-tabs-height:0px]">
      <a
        href="#super-admin-content"
        className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
      >
        Saltar al contenido
      </a>
      <header className="mx-auto flex max-w-[1336px] items-center gap-3 px-4 py-2.5 lg:px-7 lg:py-3">
        <Link
          href="/super-admin/dashboard"
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold"
        >
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          Zaltyko por dentro
        </Link>
        <ClubTabs label="Zaltyko por dentro" items={ADMIN_TABS.map((item) => ({ ...item, active: item.href === tab }))} />
        <div className="flex flex-none justify-end lg:flex-1">
          <AccountMenu email={email} everywhere />
        </div>
      </header>
      <main
        id="super-admin-content"
        tabIndex={-1}
        className="mx-auto max-w-[1336px] px-4 pb-[calc(var(--club-tabs-height)+28px)] pt-1 outline-none lg:px-7 lg:pb-16 lg:pt-5"
      >
        {isRedrawn(pathname) ? children : <OldScreen back={tab === "/super-admin/mas"}>{children}</OldScreen>}
      </main>
    </ClubRoot>
  );
}

const OldScreen = ({ back, children }: { back: boolean; children: ReactNode }) => (
  <>
    {back ? (
      <Link href="/super-admin/mas" className="mb-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        Más
      </Link>
    ) : null}
    <div className="dark">
      <div className={cn(clubScope, "club-old min-w-0 rounded-[26px] p-4 text-club-ink lg:p-7")}>
        <PortalLook scope={clubScope} night>
          {children}
        </PortalLook>
      </div>
    </div>
  </>
);
