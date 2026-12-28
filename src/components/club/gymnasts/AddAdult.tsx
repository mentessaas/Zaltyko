"use client";

import { useEffect, useRef, useState } from "react";

import { ClubRequestError, clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { FamilyMatch } from "@/modules/families/application/family-adults";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { familyAnswers, familyMatch, familyMeans, familyQuestion } from "./same-family";

/** Her mother, her father or whoever answers for her: a name and how to reach that person. The first one is who pays. */
export function AddAdult({ organizationId, athleteId, girl, first, onAdded }: { organizationId: string; athleteId: string; girl: string; first: boolean; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const [adult, setAdult] = useState({ name: "", phone: "", email: "" });
  /** Somebody with that name is already in the club: it is asked before the two families become one. */
  const [match, setMatch] = useState<FamilyMatch | null>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const key = useRef<{ body: string; value: string } | null>(null);
  const name = useRef<HTMLInputElement>(null);
  const asking = useRef(false);
  useEffect(() => {
    if (open) name.current?.focus();
  }, [open]);
  useEffect(() => {
    if (match) question.current?.focus();
  }, [match]);

  async function save(sameFamily?: string | null) {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    setError("");
    try {
      const body = JSON.stringify({ organizationId, name: adult.name.trim(), phone: adult.phone.trim() || null, email: adult.email.trim() || null, sameFamily });
      if (key.current?.body !== body) key.current = { body, value: commandKey("club-adult") };
      const { joined } = await clubRequest<{ joined: boolean }>(`/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/adults`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body,
      });
      setSaid(joined ? `${adult.name.trim()} ya estaba en el club: ahora son la misma familia.` : `${adult.name.trim()} ya está en su ficha.`);
      setAdult({ name: "", phone: "", email: "" });
      setMatch(null);
      setOpen(false);
      onAdded();
    } catch (cause) {
      const found = cause instanceof ClubRequestError ? familyMatch(cause.problem) : null;
      setMatch(found);
      if (!found) setError(errorText(cause));
    }
    asking.current = false;
    setBusy(false);
  }

  const field = (id: keyof typeof adult, label: string, extra: object) => (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <input {...extra} value={adult[id]} disabled={busy} autoComplete="off" onChange={(event) => setAdult((now) => ({ ...now, [id]: event.target.value }))} className={fieldClass} />
    </label>
  );
  return (
    <div className="mt-2.5 grid gap-2.5">
      <p role="status" className="rounded-2xl bg-club-fill px-4 py-3 empty:hidden">
        {said}
      </p>
      {open && match ? (
        <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
          <p ref={question} tabIndex={-1} className="font-semibold outline-none">
            {familyQuestion(match)}
          </p>
          <p className="text-club-soft">{familyMeans(match, girl)}</p>
          <p className="flex flex-wrap gap-2">
            {familyAnswers(match).map(({ label, sameFamily }, at, all) => (
              <ClubButton key={label} tone={all.length === 2 && !at ? "go" : "soft"} aria-disabled={busy} onClick={() => void save(sameFamily)}>
                {label}
              </ClubButton>
            ))}
            <ClubButton tone="ghost" aria-disabled={busy} onClick={() => setMatch(null)}>
              Volver
            </ClubButton>
          </p>
        </div>
      ) : open ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="grid gap-3"
        >
          {field("name", "Nombre y apellidos", { ref: name, required: true, maxLength: 200 })}
          {field("phone", "Teléfono (opcional)", { type: "tel", inputMode: "tel", maxLength: 60 })}
          {field("email", "Correo (opcional)", { type: "email", maxLength: 254 })}
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
            </p>
          ) : null}
          <p className="flex flex-wrap gap-2">
            <ClubButton type="submit" aria-disabled={busy}>
              {busy ? "Guardando…" : "Guardar"}
            </ClubButton>
            <ClubButton
              tone="ghost"
              onClick={() => {
                setOpen(false);
                setError("");
              }}
            >
              Cancelar
            </ClubButton>
          </p>
        </form>
      ) : (
        <p>
          <ClubButton
            tone="soft"
            onClick={() => {
              setOpen(true);
              setSaid("");
            }}
          >
            {first ? "Añadir a su madre o su padre" : "Añadir a otra persona"}
          </ClubButton>
        </p>
      )}
    </div>
  );
}
