import Link from "next/link";
import type { ReactNode } from "react";

import { ClubButton } from "./controls";
import { EmptyStage } from "./EmptyStage";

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
    <div className="mx-auto max-w-[1100px] px-4 py-4 lg:py-10">
      <EmptyStage
        of="perdida"
        as="h1"
        title={title}
        actions={
          <>
            {onRetry ? <ClubButton onClick={onRetry}>Probar otra vez</ClubButton> : null}
            <ClubButton asChild tone={onRetry ? "soft" : "go"}>
              <Link href={home.href}>{home.label}</Link>
            </ClubButton>
          </>
        }
      >
        <p>{children}</p>
      </EmptyStage>
    </div>
  );
}
