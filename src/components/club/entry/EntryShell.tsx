import Link from "next/link";
import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { clubScope } from "../ClubRoot";
import { Cloth, groupVars, Leotard } from "../Leotard";

interface EntryShellProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  backHref: string;
  backLabel: string;
  /** The leotard of the cloth. The green one of the brand by default. */
  look?: LeotardLook;
  /** What hangs on the cloth instead of the rack. */
  show?: ReactNode;
}

const GREEN: LeotardLook = { color: LEOTARD_COLORS[1], cut: LEOTARD_CUTS[1], shape: "leotard" };
/** Eight leotards, all different: the rack of a club on the first day. */
const RACK: LeotardLook[] = LEOTARD_COLORS.map((color, index) => ({
  color,
  cut: LEOTARD_CUTS[(index * 3) % LEOTARD_CUTS.length]!,
  shape: "leotard",
}));

/**
 * The door: signing in, a new account, an invitation and setting up a club.
 * The forms keep their own fields and `club-old` dresses them (club.css), so
 * nothing of how they work changes.
 */
export function EntryShell({
  title,
  description,
  children,
  footer,
  backHref,
  backLabel,
  look = GREEN,
  show,
}: EntryShellProps) {
  return (
    <div
      className={cn(
        clubScope,
        "min-h-dvh text-base [overflow-wrap:anywhere] lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]"
      )}
    >
      <main
        style={groupVars(look)}
        className="club-door-cloth relative isolate flex min-h-dvh flex-col px-4 pb-8 pt-3 sm:px-10 lg:px-16 lg:py-8"
      >
        <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-clip lg:hidden">
          <Cloth look={look} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="Zaltyko, inicio"
            className="flex min-h-12 items-center gap-2.5 font-club-display text-[19px] font-bold"
          >
            <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 lg:text-club-go" />
            Zaltyko
          </Link>
          <Link
            href={backHref}
            className="inline-flex min-h-12 items-center font-semibold underline-offset-4 hover:underline"
          >
            {backLabel}
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col py-8 lg:justify-center">
          <h1 className="break-words text-[31px] font-bold lg:text-[40px]">{title}</h1>
          {description ? <div className="mt-3 text-lg leading-snug text-club-soft">{description}</div> : null}
          <div className="club-old club-door mt-7 max-lg:rounded-[26px] max-lg:bg-club-bg max-lg:p-5 max-lg:text-club-ink">
            {children}
          </div>
          {footer ? <div className="club-old club-door mt-7">{footer}</div> : null}
        </div>
      </main>
      <aside
        style={groupVars(look)}
        className="club-edge sticky top-0 isolate hidden h-dvh place-items-center overflow-clip bg-group lg:grid"
      >
        <Cloth look={look} />
        {show ?? (
          <div aria-hidden="true" className="relative grid grid-cols-4 gap-3 xl:gap-4">
            {RACK.map((item) => (
              <span key={item.color.id} className="rounded-[20px] bg-club-paper p-3.5 xl:p-5">
                <Leotard look={item} className="w-14 xl:w-[72px]" />
              </span>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
