import type { ReactNode } from "react";

import { SkipLink } from "@/components/ui/skip-link";

import { ClubRoot } from "../ClubRoot";
import { WebFooter } from "./WebFooter";
import { WebHeader } from "./WebHeader";

import "./web.css";

/** Every page somebody can reach without signing in. */
export function WebFrame({ children, structuredData }: { children: ReactNode; structuredData?: ReactNode }) {
  return (
    <ClubRoot className="club-web relative">
      <SkipLink href="#main-content">Saltar al contenido principal</SkipLink>
      <WebHeader />
      <main id="main-content" className="overflow-x-clip">
        {children}
      </main>
      <WebFooter />
      {structuredData}
    </ClubRoot>
  );
}

export const webWidth = "mx-auto w-full max-w-[1240px] px-4 sm:px-7";
