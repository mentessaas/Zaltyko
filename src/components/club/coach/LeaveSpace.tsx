"use client";

import { useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";

/** Everything here is hers, so she can take it away without asking anybody. */
export function LeaveSpace({ profile = false }: { profile?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const leave = async () => {
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/v1/coach/account", { method: "DELETE" });
      // A full load: where she goes now depends on what else she has.
      window.location.assign("/auth/redirect");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };
  return (
    <section className="mt-12 border-t border-club-line pt-6">
      <h2 className="text-xl font-bold">Borrar tu espacio</h2>
      <p className="mt-1.5 text-club-soft">{profile ? "Se borran tu ficha, tu perfil y todos tus planes." : "Se borran tu ficha y todos tus planes."} Si estás en un club, allí no cambia nada.</p>
      <ClubButton tone="soft" className="mt-3" onClick={() => setAsking(true)}>
        Borrar mi espacio
      </ClubButton>
      <ClubDialog open={asking} label="Borrar tu espacio" onClose={() => (busy ? undefined : setAsking(false))}>
        <div className="grid gap-4 p-5 sm:p-6">
          <h2 className="text-2xl font-bold">{profile ? "¿Borrar tu perfil y tus planes?" : "¿Borrar tu ficha y tus planes?"}</h2>
          <p>No se pueden recuperar. Si quieres guardar alguno, ábrelo antes y dale a «Imprimir».</p>
          <p role="alert" className="font-semibold text-club-due empty:hidden">
            {error}
          </p>
          <div className="flex flex-wrap gap-2">
            <ClubButton onClick={leave} disabled={busy}>
              {busy ? "Borrando…" : "Sí, borrarlo todo"}
            </ClubButton>
            <ClubButton tone="soft" onClick={() => setAsking(false)} disabled={busy}>
              Dejarlo como está
            </ClubButton>
          </div>
        </div>
      </ClubDialog>
    </section>
  );
}
