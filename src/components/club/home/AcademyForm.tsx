"use client";

import { useRef, useState, type FormEvent } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { OwnerAcademyProfile } from "@/modules/organizations/application/owner-academy-settings";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";

interface AcademyFormProps {
  organizationId: string;
  academy: OwnerAcademyProfile;
  onClose: () => void;
  onSaved: (text: string) => void;
}

export function AcademyForm({ organizationId, academy, onClose, onSaved }: AcademyFormProps) {
  const [name, setName] = useState(academy.name);
  const [legalName, setLegalName] = useState(academy.legalName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<{ body: string; value: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body = JSON.stringify({
      organizationId,
      expectedUpdatedAt: academy.updatedAt,
      name: name.trim(),
      legalName: legalName.trim() || null,
    });
    if (key.current?.body !== body) key.current = { body, value: commandKey("club-academy") };
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/v1/owner/academy-settings", {
        method: "PATCH",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body,
      });
      onSaved("Datos del club guardados.");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="text-[28px] font-bold">Los datos del club</h2>
      <label className="grid gap-1.5 font-semibold">
        Nombre
        <input
          autoFocus
          required
          minLength={2}
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1.5 font-semibold">
        Nombre legal, si es otro
        <input
          minLength={2}
          maxLength={180}
          value={legalName}
          onChange={(event) => setLegalName(event.target.value)}
          className={fieldClass}
        />
      </label>
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}
