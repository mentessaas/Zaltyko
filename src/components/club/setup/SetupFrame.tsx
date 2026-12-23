"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { AccountMenu } from "../AccountMenu";
import { ClubRoot } from "../ClubRoot";
import { Cloth, groupVars, Leotard } from "../Leotard";

const STEPS = ["Tu club", "Tus gimnastas", "El horario"];
const GREEN: LeotardLook = { color: LEOTARD_COLORS[1], cut: LEOTARD_CUTS[1], shape: "leotard" };

interface SetupFrameProps {
  /** 0 to 2; 3 when everything is done. */
  step: 0 | 1 | 2 | 3;
  title: string;
  children: ReactNode;
  /** What is being worked on needs the whole width: the leotard steps aside. */
  wide?: boolean;
  /** Whose leotard hangs on the cloth: the one of the first class, when there is one. */
  look?: LeotardLook;
  /** The step before, when it can be opened again. */
  back?: string;
}

/** The three steps from an account to the first list. */
export function SetupFrame({ step, title, children, wide = false, look = GREEN, back }: SetupFrameProps) {
  return (
    <ClubRoot className={cn("lg:grid", !wide && "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]")}>
      <div className="flex min-h-dvh flex-col px-5 pb-12 pt-3 sm:px-10 lg:px-16 lg:py-8">
        <header className="flex items-center justify-between gap-4">
          <p className="flex min-h-12 items-center gap-2.5 font-club-display text-[19px] font-bold">
            <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
            Zaltyko
          </p>
          <AccountMenu help="direccion" />
        </header>
        {wide ? null : (
          <div
            aria-hidden="true"
            style={groupVars(look)}
            className="club-edge relative isolate mt-2 grid h-[132px] shrink-0 place-items-center overflow-clip rounded-[26px] bg-group lg:hidden"
          >
            <Cloth look={look} />
            <span className="relative rounded-[18px] bg-club-paper px-4 py-2.5">
              <Leotard look={look} className="w-[72px]" />
            </span>
          </div>
        )}
        <main
          tabIndex={-1}
          className={cn("mx-auto w-full flex-1 py-6 outline-none lg:py-10", wide ? "max-w-[880px]" : "max-w-[560px]")}
        >
          <ol aria-label="Pasos" className="mb-5 flex gap-1.5">
            {STEPS.map((name, index) => (
              <li key={name} aria-current={index === step ? "step" : undefined} className="min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className={cn("mb-1.5 block h-1.5 rounded-full", index <= step ? "bg-club-ink" : "bg-club-fill-2")}
                />
                <span className={cn("text-sm sm:text-[15px]", index === step ? "font-semibold" : "text-club-soft")}>
                  {name}
                  {index < step ? <span className="sr-only">, hecho</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {back ? (
            <p className="-mt-2 mb-1">
              <Link
                href={back}
                className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Atrás
              </Link>
            </p>
          ) : null}
          <h1 className="mb-3 break-words text-[31px] font-bold lg:text-[40px]">{title}</h1>
          {children}
        </main>
      </div>
      {wide ? null : (
        <aside
          aria-hidden="true"
          style={groupVars(look)}
          className="club-edge sticky top-0 isolate hidden h-dvh place-items-center overflow-clip bg-group lg:grid"
        >
          <Cloth look={look} />
          <span className="relative rounded-[34px] bg-club-paper px-10 py-9">
            <Leotard look={look} className="w-44 xl:w-56" />
          </span>
        </aside>
      )}
    </ClubRoot>
  );
}

/** The button to go on, always under the thumb: on a phone a list of gymnasts would push it out of sight. */
export function SetupActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:-mx-5 max-lg:border-t max-lg:border-club-line max-lg:bg-club-bg max-lg:px-5 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:sm:-mx-10 max-lg:sm:px-10">
      {children}
    </div>
  );
}
