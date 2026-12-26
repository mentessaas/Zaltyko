"use client";

import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { useReportedError } from "@/lib/use-reported-error";

/** Nothing is shown in place of what failed: neither zeros nor an empty list. */
export default function OwnerError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportedError(error);
  return (
    <ClubRoot>
      <ClubTrouble page title="No hemos podido abrirla" home={{ href: "/owner", label: "Ir a Hoy" }} onRetry={reset}>
        Ha fallado algo por nuestra parte. Lo que tenías guardado sigue ahí.
      </ClubTrouble>
    </ClubRoot>
  );
}
