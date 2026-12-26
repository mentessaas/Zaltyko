"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { getSuperAdminNavigation } from "@/lib/navigation/registry";

import { AccountMenu } from "../AccountMenu";
import { ClubIcon } from "../ClubIcon";
import { PortalLook } from "@/components/ui/portal-look";

import { ClubRoot, clubScope } from "../ClubRoot";
import { adminGroups, currentItem } from "./sections";

interface AdminShellProps {
  email?: string | null;
  /** Entries whose screen is switched off: their page answers 404. */
  off?: readonly string[];
  children: ReactNode;
}

/**
 * The frame of the super admin, always at night: its screens were written in
 * white on dark. They keep working as they were and `club-old` dresses them.
 */
export function AdminShell({ email, off = [], children }: AdminShellProps) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const items = getSuperAdminNavigation().filter(({ key }) => !off.includes(key));
  const groups = adminGroups(items);
  const current = currentItem(items, pathname);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);

  const links = (
    <nav aria-label="Super admin" className="grid gap-5">
      {groups.map(({ title, items }) => (
        <div key={title || "inicio"}>
          {title ? <p className="mb-1 px-3.5 text-[15px] text-club-soft">{title}</p> : null}
          <ul>
            {items.map(({ key, label, href }) => (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={current?.key === key ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-xl px-3.5 font-semibold hover:bg-club-fill aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="dark">
      <ClubRoot>
        <a
          href="#super-admin-content"
          className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <header className="flex items-center gap-3 px-4 py-2.5 lg:px-7 lg:py-3">
          <Link
            href="/super-admin/dashboard"
            className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold"
          >
            <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
            Zaltyko por dentro
          </Link>
          <AccountMenu email={email} alwaysNight everywhere />
        </header>
        <details ref={menu} className="group mx-4 mb-4 rounded-[18px] bg-club-fill lg:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold [&::-webkit-details-marker]:hidden">
            <span>
              <span className="text-club-soft">Menú</span> {current?.label}
            </span>
            <ClubIcon name="siguiente" className="group-open:rotate-180" />
          </summary>
          <div className="px-1 pb-3 [&_a:hover]:bg-club-fill-2">{links}</div>
        </details>
        <div className="mx-auto max-w-[1440px] gap-8 px-4 pb-16 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:px-7">
          <aside className="hidden lg:block">
            <div className="sticky top-4 max-h-[calc(100dvh-32px)] overflow-y-auto">{links}</div>
          </aside>
          <main id="super-admin-content" tabIndex={-1} className="club-old min-w-0 text-club-ink outline-none">
            <PortalLook scope={clubScope} night>
              {children}
            </PortalLook>
          </main>
        </div>
      </ClubRoot>
    </div>
  );
}
