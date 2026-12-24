"use client";

import { useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { NO_GYMNAST_NAMES } from "@/modules/coach-account/domain/coach-account";
import { ENTRY_TEXT_MAX, type CoachEntry, type EntryKind } from "@/modules/coach-account/domain/coach-profile";

import { ClubButton } from "../controls";
import { ENTRY_WORDS } from "./words";

const field = "min-h-[54px] w-full min-w-0 rounded-[14px] bg-club-fill px-3.5 text-lg font-medium";
const MONTHS = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("es-ES", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, index, 1)))
);
const OLDEST = 1960;

/** Two lists instead of a calendar: she remembers the year, sometimes the month and never the day. */
function When({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [year = "", month = ""] = value.split("-");
  const now = new Date().getFullYear();
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
        <select
          aria-label={`${label}, mes`}
          value={month}
          disabled={!year}
          onChange={(event) => onChange(event.target.value ? `${year}-${event.target.value}` : year)}
          className={`${field} order-2 disabled:opacity-55`}
        >
          <option value="">Mes</option>
          {MONTHS.map((name, index) => (
            <option key={name} value={String(index + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label}, año`}
          value={year}
          onChange={(event) => onChange(event.target.value ? [event.target.value, month].filter(Boolean).join("-") : "")}
          className={`${field} order-1`}
        >
          <option value="">Año</option>
          {Array.from({ length: now - OLDEST + 1 }, (_, index) => String(now - index)).map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

interface EntryFormProps {
  kind: EntryKind;
  /** Null to write a new one. */
  entry: CoachEntry | null;
  onClose: () => void;
  onSaved: (text: string) => void;
}

/** One thing she has done, with the words of what it is. */
export function EntryForm({ kind, entry, onClose, onSaved }: EntryFormProps) {
  const words = ENTRY_WORDS[kind];
  const [title, setTitle] = useState(entry?.title ?? "");
  const [place, setPlace] = useState(entry?.place ?? "");
  const [startedOn, setStarted] = useState(entry?.startedOn ?? "");
  const [endedOn, setEnded] = useState(entry?.endedOn ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  // The same one if the answer is lost: a second tap does not write it twice.
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const alert = useRef<HTMLParagraphElement>(null);

  const run = async (work: () => Promise<unknown>, said: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      onSaved(said);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
      requestAnimationFrame(() => alert.current?.focus());
    }
  };
  const url = `/api/v1/coach/profile${entry ? `/${entry.id}` : ""}`;
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(
      () =>
        clubRequest(url, {
          method: entry ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            clientRequestId,
            expectedRevision: entry?.revision ?? null,
            kind,
            title,
            place,
            startedOn: startedOn || null,
            endedOn: kind === "job" ? endedOn || null : null,
          }),
        }),
      entry ? "Guardado." : "Ya está en tu perfil."
    );
  };

  return (
    <form onSubmit={save} className="grid gap-5 p-5 sm:p-6">
      <h2 className="text-[28px] font-bold">{entry ? words.change : words.add}</h2>
      <label className="grid gap-1.5 font-semibold">
        {words.what}
        <input
          required
          maxLength={ENTRY_TEXT_MAX}
          value={title}
          placeholder={words.whatExample}
          onChange={(event) => setTitle(event.target.value)}
          className={field}
        />
      </label>
      <label className="grid gap-1.5 font-semibold">
        {words.where}
        <input
          maxLength={ENTRY_TEXT_MAX}
          value={place}
          placeholder={words.whereExample}
          onChange={(event) => setPlace(event.target.value)}
          className={field}
        />
      </label>
      {kind === "job" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <When label="Desde" value={startedOn} onChange={setStarted} />
          <When label="Hasta (si ya no estás)" value={endedOn} onChange={setEnded} />
        </div>
      ) : (
        <When label="Cuándo" value={startedOn} onChange={setStarted} />
      )}
      <p className="text-[15px] text-club-soft">{NO_GYMNAST_NAMES}</p>
      <p ref={alert} tabIndex={-1} role="alert" className="font-semibold text-club-due outline-none empty:hidden">
        {error}
      </p>
      {asking ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full font-semibold">¿Lo borramos? No se puede recuperar.</p>
          <ClubButton
            tone="danger"
            disabled={busy}
            onClick={() => void run(() => clubRequest(url, { method: "DELETE" }), "Borrado.")}
          >
            Sí, borrarlo
          </ClubButton>
          <ClubButton tone="ghost" disabled={busy} onClick={() => setAsking(false)}>
            Dejarlo
          </ClubButton>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <ClubButton type="submit" disabled={busy}>
            {busy ? "Guardando…" : "Guardar"}
          </ClubButton>
          <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </ClubButton>
          {entry ? (
            <ClubButton tone="ghost" disabled={busy} className="ml-auto text-club-due" onClick={() => setAsking(true)}>
              Borrar
            </ClubButton>
          ) : null}
        </div>
      )}
    </form>
  );
}
