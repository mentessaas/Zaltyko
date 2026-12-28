"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const button = "min-h-11 rounded-lg border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white disabled:opacity-50";

interface ClubCheckProps {
  organizationId: string;
  name: string;
  /** The name it had when Zaltyko looked at it. Null if nobody has. */
  checkedName: string | null;
}

/** Zaltyko has looked at who runs this club: from then on it may confirm the jobs of its coaches (ADR-0036) and open events with other clubs (ADR-0038). */
export function ClubCheck({ organizationId, name, checkedName }: ClubCheckProps) {
  const router = useRouter();
  /** What is being asked about: to mark it, or to take the mark away. */
  const [asking, setAsking] = useState<"mark" | "withdraw" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const renamed = checkedName !== null && checkedName !== name;

  async function change() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/super-admin/organizations/${organizationId}/check`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checked: asking === "mark", name }),
      });
      if (!response.ok) {
        const reason = ((await response.json().catch(() => null)) as { message?: unknown } | null)?.message;
        setError(response.status < 500 && typeof reason === "string" ? reason : "No se ha podido guardar. Vuelve a intentarlo.");
        return;
      }
      setAsking(null);
      router.refresh();
    } catch {
      setError("No se ha podido guardar. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-white/10 pt-4 text-sm">
      <p className="text-white/70">
        {checkedName === null
          ? "Sin comprobar: todavía no puede confirmar trabajos de entrenadoras ni abrir eventos con otros clubes."
          : renamed
            ? `Ha cambiado de nombre: lo comprobaste como «${checkedName}». Hasta que lo vuelvas a mirar no puede confirmar trabajos ni recibir gimnastas en un evento.`
            : "Club comprobado: puede confirmar los trabajos de sus entrenadoras y abrir eventos con otros clubes."}
      </p>
      {asking ? (
        <p className="mt-2 text-white">
          {asking === "withdraw"
            ? "¿Quitar la comprobación? Los trabajos que este club confirmó dejan de salir como confirmados, y volver a comprobarlo no los devuelve. En sus eventos deja de ver los nombres y el enlace deja de funcionar."
            : `¿Has comprobado que «${name}» existe y que quien lo dirige es quien dice ser?`}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {asking ? (
          <>
            <button type="button" disabled={busy} className={button} onClick={() => void change()}>
              {busy ? "Guardando…" : asking === "withdraw" ? "Sí, quitarla" : "Sí, comprobado"}
            </button>
            <button type="button" disabled={busy} className={button} onClick={() => setAsking(null)}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            {checkedName === null || renamed ? (
              <button type="button" className={button} onClick={() => setAsking("mark")}>
                {renamed ? "Comprobar otra vez" : "Marcar como comprobado"}
              </button>
            ) : null}
            {checkedName !== null ? (
              <button type="button" className={button} onClick={() => setAsking("withdraw")}>
                Quitar la comprobación
              </button>
            ) : null}
          </>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
