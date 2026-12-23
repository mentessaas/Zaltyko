import localFont from "next/font/local";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import "./club.css";

// Gabarito (titles) and Figtree (text), both OFL, served from our own domain.
// Not preloaded while the switch is off: Next would add both to every /owner
// page, also when nothing here is painted. Turn it on when the switch stays on.
const display = localFont({
  src: "../../../node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2",
  weight: "400 900",
  display: "swap",
  preload: false,
  variable: "--font-club-display",
});

const body = localFont({
  src: "../../../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  display: "swap",
  preload: false,
  variable: "--font-club-body",
});

/**
 * Turns on the redesigned look for everything inside. Anything rendered in a
 * portal (dialogs, menus) leaves this element and needs `clubScope` of its own.
 */
export const clubScope = cn("club", display.variable, body.variable);

export function ClubRoot({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(clubScope, "min-h-dvh text-base", className)}>{children}</div>;
}
