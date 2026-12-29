"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { useSend } from "../use-send";
import { ageOf } from "./facts";

const birthday = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });

/** Her name and her birthday, put right where they are read. */
export function EditGymnast({
  organizationId,
  locationId,
  athlete,
  onSaved,
}: {
  organizationId: string;
  locationId: string;
  athlete: AthleteRecord["athlete"];
  onSaved: () => void;
}) {
  const { givenName, familyName, dateOfBirth = null } = athlete;
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState("");
  /** What she saw when she opened it: the record may be read again meanwhile. */
  const [seen, setSeen] = useState({ givenName, familyName, dateOfBirth });
  const [now, setNow] = useState({ givenName, familyName, birth: dateOfBirth ?? "" });
  const { busy, again, held, error, setError, send } = useSend();
  const first = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  const next = { givenName: now.givenName.trim(), familyName: now.familyName.trim(), birth: now.birth || null };
  const changed = next.givenName !== seen.givenName || next.familyName !== seen.familyName || next.birth !== seen.dateOfBirth;
  const leave = () => {
    setOpen(false);
    setError("");
    requestAnimationFrame(() => opener.current?.focus());
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!again && !changed) return leave();
    void send(
      {
        url: `/api/v1/owner/athletes/${encodeURIComponent(athlete.athleteId)}`,
        method: "PATCH",
        body: {
          organizationId,
          locationId,
          expectedGivenName: seen.givenName,
          expectedFamilyName: seen.familyName,
          givenName: next.givenName,
          familyName: next.familyName,
          ...(next.birth === seen.dateOfBirth ? {} : { birth: { expected: seen.dateOfBirth, next: next.birth } }),
        },
        name: "club-gymnast-edit",
      },
      () => {
        setSaid("Guardado.");
        leave();
        onSaved();
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      },
      // Somebody may have changed it: the next time it opens it is with what there is.
      onSaved
    );
  };
  const field = (id: keyof typeof now, label: string, extra: object) => (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <input {...extra} value={now[id]} disabled={held} autoComplete="off" onChange={({ target }) => setNow((all) => ({ ...all, [id]: target.value }))} className={fieldClass} />
    </label>
  );

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <p className="min-w-[150px] flex-1">
          <b className="block break-words font-semibold">
            {givenName} {familyName}
          </b>
          <span className="text-club-soft">{dateOfBirth ? `Nació el ${birthday.format(new Date(`${dateOfBirth}T00:00:00Z`))}${ageOf(dateOfBirth) ? `, ${ageOf(dateOfBirth)}` : ""}` : "Sin fecha de nacimiento"}</span>
          <span role="status" className="block text-club-soft empty:hidden">
            {said}
          </span>
        </p>
        <ClubButton
          ref={opener}
          tone="soft"
          onClick={() => {
            setSeen({ givenName, familyName, dateOfBirth });
            setNow({ givenName, familyName, birth: dateOfBirth ?? "" });
            setSaid("");
            setOpen(true);
          }}
        >
          Cambiar sus datos
        </ClubButton>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="grid gap-3">
      {field("givenName", "Nombre", { ref: first, required: true, maxLength: 100 })}
      {field("familyName", "Apellidos", { required: true, maxLength: 100 })}
      {field("birth", "Fecha de nacimiento", { type: "date", min: "1900-01-01", max: new Date().toISOString().slice(0, 10) })}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" aria-disabled={busy}>
          {busy ? "Guardando…" : again ? "Volver a intentarlo" : "Guardar"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={held} onClick={leave}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}
