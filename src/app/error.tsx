"use client";

import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { useNewUi } from "@/lib/club-ui/new-ui";
import { useReportedError } from "@/lib/use-reported-error";
import { SystemStatusPage, systemPageUi } from "@/components/system/SystemStatusPage";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportedError(error);
  if (useNewUi()) {
    return (
      <ClubRoot>
        <ClubTrouble page title="No hemos podido abrirla" home={{ href: "/", label: "Ir al inicio" }} onRetry={reset}>
          Ha fallado algo por nuestra parte. Suele arreglarse al probar otra vez.
        </ClubTrouble>
      </ClubRoot>
    );
  }

  return (
    <SystemStatusPage
      title="Algo salió mal"
      description={<p>Ha ocurrido un error inesperado. Por favor, intenta recargar la página.</p>}
      actions={
        <>
          <button type="button" onClick={reset} className={systemPageUi.primary}>
            Intentar de nuevo
          </button>
          <button
            type="button"
            onClick={() => (window.location.href = "/")}
            className={systemPageUi.outline}
          >
            Ir al inicio
          </button>
        </>
      }
    >
      {process.env.NODE_ENV === "development" && error.message && (
        <div className="mt-6 rounded-[10px] border border-signal/30 bg-signal-wash p-4 text-left">
          <p className="text-sm font-semibold text-signal-ink">Error:</p>
          <p className="mt-1 text-xs text-signal-ink">{error.message}</p>
        </div>
      )}
    </SystemStatusPage>
  );
}
