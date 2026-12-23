"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";

interface NewGroupProps {
  organizationId: string;
  programs: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; name: string }>;
  onClose: () => void;
  onCreated: (text: string, groupId: string) => void;
}

const chip =
  "min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";

/** A name, and only what cannot be guessed. */
export function NewGroup({ organizationId, programs, sites, onClose, onCreated }: NewGroupProps) {
  const id = useId();
  const [name, setName] = useState("");
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [locationId, setLocationId] = useState(sites.length === 1 ? sites[0]!.id : "");
  const [places, setPlaces] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<{ body: string; value: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const called = name.trim().replace(/\s+/g, " ");
    if (called.length < 2) return setError("Escribe el nombre del grupo.");
    if (!locationId) return setError("Elige la sede.");
    const body = JSON.stringify({
      organizationId,
      locationId,
      programId,
      name: called,
      capacity: places ? Number(places) : null,
    });
    if (key.current?.body !== body) key.current = { body, value: commandKey("club-group") };
    setBusy(true);
    setError("");
    try {
      const { id } = await clubRequest<{ id: string }>("/api/v1/owner/groups", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body,
      });
      onCreated(`${called} ya está creado.`, id);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  const choice = (
    label: string,
    options: Array<{ id: string; name: string }>,
    value: string,
    set: (id: string) => void
  ) =>
    options.length > 1 ? (
      <div className="grid gap-1.5">
        <span id={`${id}-${label}`} className="font-semibold">
          {label}
        </span>
        <div role="group" aria-labelledby={`${id}-${label}`} className="flex flex-wrap gap-1.5">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={option.id === value}
              onClick={() => set(option.id)}
              className={chip}
            >
              {option.name}
            </button>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="text-[28px] font-bold">Crear un grupo</h2>
      <label className="grid gap-1.5 font-semibold">
        Nombre
        <input
          autoFocus
          required
          maxLength={120}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
        />
      </label>
      {choice("Actividad", programs, programId, setProgramId)}
      {choice("Sede", sites, locationId, setLocationId)}
      <label className="grid gap-1.5 font-semibold">
        Plazas, si tiene tope
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={5000}
          value={places}
          onChange={(event) => setPlaces(event.target.value)}
          className={`${fieldClass} max-w-[120px]`}
        />
      </label>
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy ? "Creando…" : "Crear el grupo"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}
