"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { ClubButton } from "@/components/club/controls";
import { cn } from "@/lib/utils";

function defaultUntil() {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() + 3);
  return date.toISOString().slice(0, 10);
}

function defaultReference(organizationId: string) {
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `fundador-${organizationId.slice(0, 8)}-${stamp}`;
}

export function FounderPlanForm({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string;
}) {
  const router = useRouter();
  const id = useId();
  const [effectiveUntil, setEffectiveUntil] = useState(defaultUntil);
  const [reference] = useState(() => defaultReference(organizationId));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/super-admin/organizations/${organizationId}/founder-plan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planCode: "starter", effectiveUntil, reference }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage({ tone: "error", text: payload?.message ?? "No se ha podido regalar el plan." });
        return;
      }
      setMessage({
        tone: "ok",
        text: payload?.data?.replayed
          ? "Ya lo tenía."
          : `${organizationName} tiene Club hasta el ${new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(effectiveUntil))}.`,
      });
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Sin respuesta del servidor. Vuelve a intentarlo: no se da dos veces." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 font-semibold" htmlFor={`${id}-until`}>
        Hasta
        <input
          id={`${id}-until`}
          type="date"
          required
          value={effectiveUntil}
          onChange={(event) => setEffectiveUntil(event.target.value)}
          className="min-h-12 rounded-[14px] bg-club-fill px-3.5 font-normal"
        />
      </label>
      <ClubButton type="submit" tone="soft" disabled={busy}>
        {busy ? "Un momento…" : "Regalar Club"}
      </ClubButton>
      {message ? (
        <p role={message.tone === "error" ? "alert" : "status"} className={cn("w-full font-semibold", message.tone === "error" && "text-club-due")}>
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
