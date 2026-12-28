"use client";

import { forwardRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { ClubIcon } from "./ClubIcon";

/**
 * What was just saved, above the menu and wherever she is on the page. It stays
 * until she closes it or saves something else: some of what it says is needed.
 */
export const ClubNotice = forwardRef<
  HTMLParagraphElement,
  { children: ReactNode; onClose: () => void; /** There is a bar to save where it would lie. */ above?: boolean }
>(
  function ClubNotice({ children, onClose, above = false }, ref) {
    return (
      <div className={cn("pointer-events-none fixed inset-x-3 bottom-[calc(var(--club-tabs-height,0px)+12px)] z-30 flex justify-center lg:bottom-6 print:hidden", above && "mb-[76px]")}>
        <div className="pointer-events-auto flex max-w-[560px] items-center gap-2 rounded-2xl bg-club-ink py-2 pl-5 pr-2 text-club-bg shadow-[0_10px_30px_#0b0d2050] [--club-focus:currentColor] [&:not(:has(p:not(:empty)))]:hidden">
          <p ref={ref} role="status" tabIndex={-1} className="font-semibold outline-none">
            {children}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar el aviso"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
          >
            <ClubIcon name="cerrar" />
          </button>
        </div>
      </div>
    );
  }
);
