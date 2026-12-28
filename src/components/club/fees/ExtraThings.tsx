"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { ExtraThing } from "@/modules/extra-charges/application/extra-charges";
import { sameThing } from "@/modules/extra-charges/domain/extra-charge";
import type { ExtraFilter } from "@/modules/owner-directory/application/pending-fees";

import { ClubButton } from "../controls";
import { money } from "../gymnasts/facts";

/** Only the month, only one thing, or everything. */
export type ThingFilter = ExtraFilter | "month" | null;

const paidSoFar = ({ paidFamilies, families }: ExtraThing) =>
  `${paidFamilies === 1 ? "Ha" : "Han"} pagado ${paidFamilies} de ${families} ${families === 1 ? "familia" : "familias"}`;
export const isThing = (filter: ThingFilter, thing: ExtraThing) => filter !== null && filter !== "month" && filter.kind === thing.kind && sameThing(filter.name, thing.name);

const tile = "grid min-h-[84px] shrink-0 content-start gap-0.5 rounded-2xl bg-club-fill px-4 py-3 text-left hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg max-lg:w-[212px]";

/** What the club has charged, thing by thing: the month and the rest. Tapping one leaves only what is owed of it. */
export function ThingTiles({ things, month, filter, onFilter }: { things: ExtraThing[]; /** What is owed of the months; null when there has never been one. */ month: string | null; filter: ThingFilter; onFilter: (filter: ThingFilter) => void }) {
  const row = useRef<HTMLDivElement>(null);
  // On a phone the row is wider than the screen: a page opened with one of them chosen begins by showing it.
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row.current && chosen) row.current.scrollLeft = chosen.offsetLeft - row.current.offsetLeft - 16;
  }, []);
  return (
    <div ref={row} role="group" aria-label="Ver solo una cosa" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] lg:overflow-visible lg:px-0">
      {month === null && filter !== "month" ? null : (
        <button type="button" aria-pressed={filter === "month"} onClick={() => onFilter(filter === "month" ? null : "month")} className={tile}>
          <span className="font-semibold">Cuotas mensuales</span>
          <b className="font-club-display text-[23px] font-bold leading-tight">{month ?? "Ninguna"}</b>
        </button>
      )}
      {things.map((thing) => {
        const pressed = isThing(filter, thing);
        return (
          <button key={`${thing.kind}:${thing.name}:${thing.currency}`} type="button" aria-pressed={pressed} onClick={() => onFilter(pressed ? null : { kind: thing.kind, name: thing.name })} className={tile}>
            <span className="break-words font-semibold">{thing.name}</span>
            <b className="font-club-display text-[23px] font-bold leading-tight">{thing.outstandingCents > 0 ? money(thing.outstandingCents, thing.currency) : "Cobrado"}</b>
            <span className="text-[15px] leading-snug">
              {paidSoFar(thing)}
              {thing.federationCents ? `. A la federación, ${money(thing.federationCents, thing.currency)}` : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A price with a figure too many is seen by every family. What nobody has paid any of can be taken back. */
export function UndoThing({ organizationId, locationId, thing, onDone }: { organizationId: string; /** The site of the screen: nothing of another one is touched. */ locationId: string | null; thing: ExtraThing; onDone: (said: string) => void }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);

  async function undo() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const { undone, kept } = await clubRequest<{ undone: number; kept: number }>("/api/v1/owner/extra-charges", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, locationId, kind: thing.kind, name: thing.name }),
      });
      onDone(`${thing.name}: ${undone === 1 ? "quitado 1 cobro" : `quitados ${undone} cobros`}.${kept ? ` ${kept === 1 ? "Queda 1, que ya tiene" : `Quedan ${kept}, que ya tienen`} algo pagado.` : ""}`);
    } catch (cause) {
      setError(errorText(cause));
      router.refresh();
      // Only what failed can be sent again: what is done goes away with this.
      sending.current = false;
      setBusy(false);
    }
  }

  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className="-mt-2 mb-3 inline-flex min-h-11 items-center text-left font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline">
        Me he equivocado con {thing.name}
      </button>
    );
  return (
    <div className="mb-4 grid max-w-[560px] gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
      <p className="font-semibold">¿Quitar {thing.name}?</p>
      <p className="text-club-soft">
        {thing.families - thing.paidFamilies === 1 ? "Lo debe 1 familia" : `Lo deben ${thing.families - thing.paidFamilies} familias`}: {money(thing.outstandingCents, thing.currency)}. Dejan de deberlo
        las que no han pagado nada, y podrás prepararlo otra vez. Lo que tiene algo pagado se queda.
      </p>
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton tone="danger" aria-disabled={busy} onClick={() => void undo()}>
          {busy ? "Quitando…" : "Sí, quitarlo"}
        </ClubButton>
        <ClubButton tone="soft" disabled={busy} onClick={() => setAsking(false)}>
          No, dejarlo
        </ClubButton>
      </p>
    </div>
  );
}
