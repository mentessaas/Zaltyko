"use client";

import { useId, useState } from "react";

import { ClubButton } from "@/components/club/controls";
import { fieldClass } from "@/components/club/schedule/fields";
import { mentionsHealth } from "@/modules/assistant/domain/minimise";
import { BRIEF_MAX, newNumbers, type NoticeDraft } from "@/modules/assistant/domain/writing";

import { CopyAndGo } from "./CopyAndGo";
import type { Place } from "./request";
import { useProposal } from "./useProposal";

export function WriteNotice({ place, sendFrom }: { place: Place; /** The screen that sends notices in this club. */ sendFrom: string }) {
  const id = useId();
  const [brief, setBrief] = useState("");
  /** What the draft on the screen was written from. */
  const [from, setFrom] = useState("");
  const { proposal: draft, setProposal, busy, error, ask } = useProposal<NoticeDraft>("notice", place);
  const health = mentionsHealth(brief);
  const doubtful = draft ? newNumbers(`${draft.title}\n${draft.body}`, from) : [];
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setFrom(brief);
          void ask({ brief }, "No me ha salido bien. Cuéntamelo de otra manera.");
        }}
      >
        <label className="grid gap-1.5 font-semibold">
          Cuéntamelo como te salga
          <textarea
            rows={4}
            maxLength={BRIEF_MAX}
            value={brief}
            placeholder="el lunes 12 no hay clase, es fiesta. el miércoles sí"
            onChange={(event) => setBrief(event.target.value)}
            className={`${fieldClass} resize-y py-3 leading-relaxed`}
          />
        </label>
        <p className="mt-2 text-club-soft">Es para todas las familias: no pongas el nombre de ninguna gimnasta.</p>
        <p role="status" className="mt-2 font-semibold empty:hidden">
          {health ? "Quita lo que habla de salud. Si es para todas las familias, añádelo tú al final." : ""}
        </p>
        <ClubButton type="submit" tone={draft ? "soft" : "go"} className="mt-4" disabled={busy || brief.trim().length < 3 || health}>
          {busy ? "Escribiendo…" : draft ? "Escribirlo otra vez" : "Escribir el aviso"}
        </ClubButton>
      </form>
      <p role="alert" className="mt-3 font-semibold empty:hidden">
        {error}
      </p>
      {draft && !busy ? (
        <section aria-labelledby={`${id}-draft`} className="mt-9 grid gap-4">
          <h2 id={`${id}-draft`} className="text-2xl font-bold">
            Así quedaría
          </h2>
          <label className="grid gap-1.5 font-semibold">
            Título
            <input
              value={draft.title}
              maxLength={140}
              onChange={(event) => setProposal({ ...draft, title: event.target.value })}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1.5 font-semibold">
            Texto
            <textarea
              rows={8}
              value={draft.body}
              maxLength={2000}
              onChange={(event) => setProposal({ ...draft, body: event.target.value })}
              className={`${fieldClass} resize-y py-3 leading-relaxed`}
            />
          </label>
          {doubtful.length ? (
            <p role="status" className="rounded-2xl bg-club-fill px-4 py-3">
              Mira esto, que no me lo habías dicho: <b>{doubtful.join(", ")}</b>
            </p>
          ) : null}
          {draft.check?.length ? (
            <p role="status" className="rounded-2xl bg-club-fill px-4 py-3">
              Comprueba que esto está, y en su sitio: <b>{draft.check.join(" · ")}</b>
            </p>
          ) : null}
          <CopyAndGo
            text={`${draft.title}\n\n${draft.body}`}
            href={`${sendFrom}?${new URLSearchParams({ organizationId: place.organizationId })}`}
            go="Ir a Avisos para enviarlo"
          />
        </section>
      ) : null}
    </>
  );
}
