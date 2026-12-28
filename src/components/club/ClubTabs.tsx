import Link from "next/link";

import { ClubIcon, type IconName } from "./ClubIcon";
import { Waiting } from "./Waiting";

interface ClubTabsProps {
  label: string;
  items: ReadonlyArray<{ href: string; label: string; icon: IconName; active: boolean }>;
}

/** The main menu: under the thumb on a phone, at the top on a desktop. Each one is as wide as its word asks: «Gimnastas» fits in its cloth. */
export function ClubTabs({ label, items }: ClubTabsProps) {
  return (
    <nav
      aria-label={label}
      className="fixed inset-x-2.5 bottom-[max(10px,env(safe-area-inset-bottom))] z-30 flex rounded-3xl bg-club-bg p-1.5 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030] lg:static lg:gap-1 lg:p-0 lg:shadow-none"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className="grid min-h-[54px] min-w-[54px] flex-auto content-center justify-items-center rounded-[18px] px-1 text-sm font-semibold text-club-soft hover:text-club-ink aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg lg:min-h-[46px] lg:whitespace-nowrap lg:rounded-[14px] lg:px-[18px] lg:text-base"
        >
          <Waiting>
            <ClubIcon name={item.icon} className="lg:hidden" />
            {item.label}
          </Waiting>
        </Link>
      ))}
    </nav>
  );
}
