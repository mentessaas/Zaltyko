"use client";

import { useEffect, useRef, useState } from "react";

import { ClubButton, Segmented } from "@/components/club/controls";
import { fieldClass } from "@/components/club/schedule/fields";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { maskName, mentionsHealth } from "@/modules/assistant/domain/minimise";
import { BRIEF_MAX, newNumbers, type ProgressDraft } from "@/modules/assistant/domain/writing";
import { OBSERVATION_BODY_MAX, observationVisibilityLabels, type ObservationVisibility } from "@/modules/athlete-progress/domain/athlete-progress";

import type { Place } from "./request";
import { useProposal } from "./useProposal";

type Kid = { id: string; title: string; detail: string | null };

/** Two words from the hall become a note she corrects and saves herself, with the route that already saved them. */
export function ProgressNote({ place }: { place: Place }) {
  const [kid, setKid] = useState<Kid | null>(null);
  const [brief, setBrief] = useState("");
  const [from, setFrom] = useState("");
  /** As the note is always born: for the team. Showing it to the family is another decision. */
  const [visibility, setVisibility] = useState<ObservationVisibility>("team");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [failed, setFailed] = useState("");
  const key = useRef<string | null>(null);
  const { proposal: draft, setProposal, busy, error, ask } = useProposal<ProgressDraft>("progress_note", place);
  // As the server looks at it: a girl can be called Asma.
  const health = mentionsHealth(maskName(brief, kid?.title ?? "", "·"));

  if (!place.locationId) return <p>Elige arriba la sede donde entrena.</p>;
  if (!kid) {
    return (
      <>
        <p role="status" className="mb-4 font-semibold empty:hidden">
          {saved}
        </p>
        <FindKid place={place} onChoose={setKid} />
      </>
    );
  }

  async function save() {
    if (!draft || !kid || saving) return;
    setSaving(true);
    setFailed("");
    // The same note tried twice is one note.
    key.current ??= crypto.randomUUID();
    try {
      await clubRequest(`/api/v1/owner/athletes/${kid.id}/observations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...place, clientRequestId: key.current, body: draft.body, visibility }),
      });
      setSaved(`Guardada la nota de ${kid.title}.`);
      setKid(null);
      setBrief("");
      setProposal(null);
      setVisibility("team");
      key.current = null;
    } catch (cause) {
      setFailed(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  const doubtful = draft ? newNumbers(draft.body, from) : [];
  return (
    <>
      <p className="mb-4 flex flex-wrap items-center gap-x-3">
        <b className="text-2xl">{kid.title}</b>
        <ClubButton
          tone="ghost"
          className="underline"
          disabled={busy || saving}
          onClick={() => {
            // Nothing of one girl goes to the next: neither the words nor who may read them.
            setKid(null);
            setBrief("");
            setProposal(null);
            setVisibility("team");
            key.current = null;
          }}
        >
          Es otra
        </ClubButton>
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setFrom(brief);
          key.current = null;
          void ask({ athleteId: kid.id, brief }, "No me ha salido bien. Cuéntamelo de otra manera.");
        }}
      >
        <label className="grid gap-1.5 font-semibold">
          Qué has visto
          <textarea
            rows={4}
            maxLength={BRIEF_MAX}
            value={brief}
            placeholder="ya saca el flic en suelo. en barra la rueda se le va a la derecha"
            onChange={(event) => setBrief(event.target.value)}
            className={`${fieldClass} resize-y py-3 leading-relaxed`}
          />
        </label>
        <p role="status" className="mt-2 font-semibold empty:hidden">
          {health ? "Quita lo de salud, su peso o la lesión: eso no va en esta nota." : ""}
        </p>
        <ClubButton type="submit" tone={draft ? "soft" : "go"} className="mt-4" disabled={busy || health || brief.trim().length < 3}>
          {busy ? "Escribiendo…" : draft ? "Escribirla otra vez" : "Escribir la nota"}
        </ClubButton>
      </form>
      <p role="alert" className="mt-3 font-semibold empty:hidden">
        {error}
      </p>
      {draft && !busy ? (
        <section aria-label="La nota" className="mt-9 grid gap-4">
          <label className="grid gap-1.5 font-semibold">
            Así quedaría
            <textarea
              rows={6}
              maxLength={OBSERVATION_BODY_MAX}
              value={draft.body}
              onChange={(event) => {
                key.current = null;
                setProposal({ body: event.target.value });
              }}
              className={`${fieldClass} resize-y py-3 leading-relaxed`}
            />
          </label>
          {doubtful.length ? (
            <p role="status" className="rounded-2xl bg-club-fill px-4 py-3">
              Mira esto, que no me lo habías dicho: <b>{doubtful.join(", ")}</b>
            </p>
          ) : null}
          <Segmented
            label="Quién puede verla"
            options={(["team", "family"] as const).map((value) => ({ value, label: observationVisibilityLabels[value] }))}
            value={visibility}
            onChange={(value) => {
              key.current = null;
              setVisibility(value);
            }}
            className="justify-self-start"
          />
          <ClubButton className="justify-self-start" disabled={saving || !draft.body.trim()} onClick={() => void save()}>
            {saving ? "Guardando…" : "Guardar la nota"}
          </ClubButton>
          <p role="alert" className="font-semibold text-club-due empty:hidden">
            {failed}
          </p>
        </section>
      ) : null}
    </>
  );
}

function FindKid({ place, onChoose }: { place: Place; onChoose: (kid: Kid) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Kid[] | null>(null);
  const [error, setError] = useState("");
  const { organizationId, locationId } = place;
  const enough = text.trim().length >= 2;
  useEffect(() => {
    if (!enough) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      const query = new URLSearchParams({ organizationId, ...(locationId ? { locationId } : {}), q: text.trim() });
      clubRequest<{ items: Array<Kid & { type: string; archived?: boolean }> }>(`/api/v1/owner/search?${query}`, { signal: stop.signal }).then(
        ({ items }) => {
          setError("");
          setFound(items.filter(({ type, archived }) => type === "athlete" && !archived));
        },
        (cause) => {
          if (!stop.signal.aborted) setError(errorText(cause));
        }
      );
    }, 250);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [text, enough, organizationId, locationId]);
  return (
    <>
      <label className="grid gap-1.5 font-semibold">
        ¿De quién es la nota?
        <input type="search" value={text} autoComplete="off" onChange={(event) => setText(event.target.value)} className={fieldClass} />
      </label>
      <p role="alert" className="mt-2 font-semibold empty:hidden">
        {error}
      </p>
      <div aria-live="polite" className="mt-3">
        {enough && found?.length === 0 ? "Nadie se llama así en esta sede." : null}
        <ul className="grid gap-1.5">
          {(enough ? found : null)?.map((kid) => (
            <li key={kid.id}>
              <button
                type="button"
                onClick={() => onChoose(kid)}
                className="flex min-h-12 w-full flex-wrap items-center gap-x-3 rounded-[14px] bg-club-fill px-4 py-2 text-left hover:bg-club-fill-2"
              >
                <b className="font-semibold">{kid.title}</b>
                <span className="text-club-soft">{kid.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
