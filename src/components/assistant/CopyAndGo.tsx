"use client";

import Link from "next/link";
import { useState } from "react";

import { ClubButton } from "@/components/club/controls";

/** What it proposes is confirmed where it always was: she takes it there. */
export function CopyAndGo({ text, href, go, disabled }: { text: string; href: string; go: string; disabled?: boolean }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  return (
    <>
      <p className="flex flex-wrap items-center gap-2">
        <ClubButton
          disabled={disabled}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied("yes"),
              () => setCopied("no")
            )
          }
        >
          Copiar
        </ClubButton>
        <ClubButton asChild tone="soft">
          <Link href={href}>{go}</Link>
        </ClubButton>
      </p>
      <p role="status" className="mt-2 min-h-6 text-club-soft">
        {copied === "yes" ? "Copiado. Ahora pégalo allí." : copied === "no" ? "No se ha podido copiar. Selecciónalo y cópialo tú." : null}
      </p>
    </>
  );
}
