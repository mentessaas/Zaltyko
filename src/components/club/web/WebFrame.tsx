import type { ReactNode } from "react";

import { SkipLink } from "@/components/ui/skip-link";

import type { Leotard } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { ClubRoot } from "../ClubRoot";
import { Cloth, groupVars } from "../Leotard";
import { WebFooter } from "./WebFooter";
import { WebHeader } from "./WebHeader";

import "./web.css";

/**
 * Every page somebody can reach without signing in. With a `look` the page wears
 * that leotard from top to bottom: the cloth stays behind while the page goes by,
 * and what is read or touched lies on it, on white pieces.
 */
export function WebFrame({
  children,
  structuredData,
  look,
}: {
  children: ReactNode;
  structuredData?: ReactNode;
  look?: Leotard;
}) {
  return (
    <ClubRoot className="club-web relative">
      <SkipLink href="#main-content">Saltar al contenido principal</SkipLink>
      <WebHeader />
      <main id="main-content" className={cn("overflow-x-clip", look && "club-dressed")} style={look && groupVars(look)}>
        {look ? (
          <div aria-hidden="true" className="club-dressed-cloth">
            <div>
              <Cloth look={look} />
            </div>
          </div>
        ) : null}
        {children}
      </main>
      <WebFooter />
      {structuredData}
    </ClubRoot>
  );
}

/** A white piece on the cloth. It is `.club` again, so that everything in it has its usual colours. */
export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("club club-sheet min-w-0 rounded-[26px] lg:rounded-[30px]", className)}>{children}</div>;
}

export const webWidth = "mx-auto w-full max-w-[1240px] px-4 sm:px-7";
