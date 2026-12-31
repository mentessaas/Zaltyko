"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClubButton } from "@/components/club/controls";

type Action = "hide" | "show" | "fine";
const LABEL: Record<Action, string> = { hide: "Retirar", show: "Volver a enseñar", fine: "Está bien" };

/** The buttons of one event or one page. Taking away asks first: others stop seeing it at once. */
export function Review({ what, id, name, hidden, pending }: { what: "event" | "club"; id: string; name: string; hidden: boolean; pending: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(action: Action) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/super-admin/public-pages", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ what, id, action }) });
      if (!response.ok) throw new Error();
      setAsking(false);
      router.refresh();
    } catch {
      setError("No se ha podido guardar. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2">
      {asking ? <p className="mb-2 font-semibold">¿Retirar «{name}»? Deja de verse para todos menos para quien lo lleva.</p> : null}
      <div className="flex flex-wrap gap-2">
        {asking ? (
          <>
            <ClubButton tone="danger" disabled={busy} onClick={() => void send("hide")}>
              {busy ? "Guardando…" : "Sí, retirar"}
            </ClubButton>
            <ClubButton tone="ghost" disabled={busy} onClick={() => setAsking(false)}>
              Cancelar
            </ClubButton>
          </>
        ) : (
          (hidden ? (["show"] as const) : pending ? (["fine", "hide"] as const) : (["hide"] as const)).map((action) => (
            <ClubButton key={action} tone="soft" disabled={busy} onClick={() => (action === "hide" ? setAsking(true) : void send(action))}>
              {LABEL[action]}
            </ClubButton>
          ))
        )}
      </div>
      <p role="alert" className="mt-2 font-semibold text-club-due empty:hidden">
        {error}
      </p>
    </div>
  );
}
