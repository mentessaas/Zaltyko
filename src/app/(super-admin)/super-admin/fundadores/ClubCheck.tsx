"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const button = "min-h-11 rounded-lg border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white disabled:opacity-50";

/** Zaltyko has looked at who runs this club: from then on it may confirm the jobs of its coaches (ADR-0036). */
export function ClubCheck({ organizationId, checked }: { organizationId: string; checked: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/super-admin/organizations/${organizationId}/check`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checked: !checked }),
      });
      if (!response.ok) throw new Error("refused");
      setAsking(false);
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
        {checked
          ? "Club comprobado: su dirección puede confirmar los trabajos de sus entrenadoras."
          : "Sin comprobar: su dirección todavía no puede confirmar trabajos de entrenadoras."}
      </p>
      {asking ? (
        <p className="mt-2 text-white">
          {checked
            ? "¿Quitar la comprobación? Los trabajos que este club confirmó dejan de salir como confirmados, y volver a comprobarlo no los devuelve."
            : "¿Has comprobado que el club existe y que quien lo dirige es quien dice ser?"}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={button} onClick={() => (asking ? void change() : setAsking(true))}>
          {busy ? "Guardando…" : asking ? (checked ? "Sí, quitarla" : "Sí, comprobado") : checked ? "Quitar la comprobación" : "Marcar como comprobado"}
        </button>
        {asking ? (
          <button type="button" disabled={busy} className={button} onClick={() => setAsking(false)}>
            Cancelar
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
