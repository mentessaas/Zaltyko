"use client";

import RootError from "@/app/error";
import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { useNewUi } from "@/lib/club-ui/new-ui";
import { useReportedError } from "@/lib/use-reported-error";

type ErrorProps = { error: Error & { digest?: string }; reset: () => void };

export default function FamilyError(props: ErrorProps) {
  return useNewUi() ? <Trouble {...props} /> : <RootError {...props} />;
}

function Trouble({ error, reset }: ErrorProps) {
  useReportedError(error);
  return (
    <ClubRoot>
      <ClubTrouble title="No hemos podido abrirla" home={{ href: "/familia", label: "Volver a Hoy" }} onRetry={reset}>
        Ha fallado algo por nuestra parte. Suele arreglarse al probar otra vez.
      </ClubTrouble>
    </ClubRoot>
  );
}
