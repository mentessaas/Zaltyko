import Link from "next/link";
import type { ReactNode } from "react";

import { ClubButton } from "./controls";

interface ClubTroubleProps {
  title: string;
  children: ReactNode;
  home: { href: string; label: string };
  /** Something that may work the second time. */
  onRetry?: () => void;
}

/** A page that is not there or could not be opened: what happened and the way out. */
export function ClubTrouble({ title, children, home, onRetry }: ClubTroubleProps) {
  return (
    <section className="mx-auto grid max-w-[560px] justify-items-start gap-4 px-4 py-16">
      <h1 className="text-[31px] font-bold lg:text-[40px]">{title}</h1>
      <p className="text-lg text-club-soft">{children}</p>
      <p className="flex flex-wrap gap-2">
        {onRetry ? <ClubButton onClick={onRetry}>Probar otra vez</ClubButton> : null}
        <ClubButton asChild tone={onRetry ? "ghost" : "go"}>
          <Link href={home.href}>{home.label}</Link>
        </ClubButton>
      </p>
    </section>
  );
}
