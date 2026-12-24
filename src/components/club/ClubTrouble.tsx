import Link from "next/link";
import type { ReactNode } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { cn } from "@/lib/utils";

import { ClubButton } from "./controls";
import { EmptyStage } from "./EmptyStage";

interface ClubTroubleProps {
  title: string;
  children: ReactNode;
  home: { href: string; label: string };
  /** Another way out, for who was going somewhere else. */
  also?: { href: string; label: string };
  /** Something that may work the second time. */
  onRetry?: () => void;
  /** With nothing around it, it is the whole page. */
  page?: boolean;
}

/** A page that is not there or could not be opened: what happened and the way out. */
export function ClubTrouble({ title, children, home, also, onRetry, page = false }: ClubTroubleProps) {
  // Alone it is the main content; inside a frame, that one already is.
  const Box = page ? "main" : "div";
  return (
    <Box className={cn("relative", !page && "mx-auto max-w-[1100px] px-4 py-4 lg:py-10")}>
      <EmptyStage
        of="perdida"
        as="h1"
        title={title}
        className={cn(page && "grid min-h-dvh content-center rounded-none lg:rounded-none")}
        actions={
          <>
            {onRetry ? <ClubButton onClick={onRetry}>Probar otra vez</ClubButton> : null}
            <ClubButton asChild tone={onRetry ? "soft" : "go"}>
              <Link href={home.href}>{home.label}</Link>
            </ClubButton>
            {also ? (
              <ClubButton asChild tone="soft">
                <Link href={also.href}>{also.label}</Link>
              </ClubButton>
            ) : null}
          </>
        }
      >
        <p>{children}</p>
      </EmptyStage>
      {page ? (
        <Link
          href="/"
          aria-label="Zaltyko, inicio"
          className="absolute left-5 top-3 flex min-h-12 items-center gap-2.5 font-club-display text-[19px] font-bold text-club-paper-ink lg:left-12 lg:top-6"
        >
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0" />
          Zaltyko
        </Link>
      ) : null}
    </Box>
  );
}
