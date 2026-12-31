"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";

import { LIBRARY_UNAVAILABLE_MESSAGE, putElementNote, type LibraryScope } from "@/components/element-library/element-library-client";
import { ELEMENT_NOTE_MAX } from "@/modules/element-library/domain/element-library";
import type { CatalogElementCard, ElementNoteView } from "@/modules/element-library/domain/library-requests";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";

/** A group that prepares a competition, and the address of its season. */
export interface ElementSeason {
  name: string;
  href: string;
}

/** What the club says of an element: its own note, and the season of a group to take it to. */
export function ElementNote({
  scope,
  card,
  seasons,
  onSaved,
  onReload,
}: {
  scope: LibraryScope;
  card: Pick<CatalogElementCard, "id" | "apparatus" | "figReference" | "note" | "readOnly">;
  seasons: readonly ElementSeason[];
  onSaved: (note: ElementNoteView | null) => void;
  onReload: () => void;
}) {
  const id = useId();
  const [note, setNote] = useState(card.note);
  const [text, setText] = useState(card.note?.text ?? "");
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<{ text: string; conflict: boolean } | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (text === (note?.text ?? "")) return setWriting(false);
    setSaving(true);
    setError(null);
    const result = await putElementNote(scope, card.id, { expectedRevision: note?.revision ?? null, note: text.trim() ? text : null });
    setSaving(false);
    if (result.status === "ok") {
      setNote(result.data.note);
      setText(result.data.note?.text ?? "");
      setWriting(false);
      setSaid(result.data.note ? "Nota guardada." : "Nota borrada.");
      return onSaved(result.data.note);
    }
    setError(result.status === "unavailable" ? { text: LIBRARY_UNAVAILABLE_MESSAGE, conflict: false } : { text: result.message, conflict: result.code === 409 });
  }

  return (
    <>
      <section aria-labelledby={`${id}-title`} className="grid justify-items-start gap-2 rounded-2xl bg-club-fill p-4">
        <h3 id={`${id}-title`} className="text-xl font-bold">
          La nota del club
        </h3>
        {writing ? (
          <form onSubmit={save} className="grid w-full gap-3">
            <label className="grid gap-1.5">
              <span className="text-club-soft">La ve todo tu equipo.</span>
              <textarea
                autoFocus
                aria-label="Escribe la nota"
                value={text}
                maxLength={ELEMENT_NOTE_MAX}
                disabled={saving}
                onChange={(event) => setText(event.target.value)}
                placeholder="Correcciones, ayudas o pasos previos"
                className={`${fieldClass} min-h-28 bg-club-bg py-3`}
              />
            </label>
            {error ? (
              <div role="alert" className="grid justify-items-start gap-2 font-semibold text-club-due">
                <p>{error.text}</p>
                {error.conflict ? (
                  <ClubButton tone="soft" className="bg-club-bg text-club-ink" onClick={onReload}>
                    Ver la última
                  </ClubButton>
                ) : null}
              </div>
            ) : null}
            <p className="flex flex-wrap gap-2">
              <ClubButton type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </ClubButton>
              <ClubButton
                tone="ghost"
                disabled={saving}
                onClick={() => {
                  setText(note?.text ?? "");
                  setError(null);
                  setWriting(false);
                }}
              >
                Cancelar
              </ClubButton>
            </p>
          </form>
        ) : (
          <>
            {note ? <p className="whitespace-pre-line break-words">{note.text}</p> : <p className="text-club-soft">{card.readOnly ? "Sin nota." : "Apunta cómo se enseña en tu club. La ve todo tu equipo."}</p>}
            {card.readOnly ? null : (
              <ClubButton
                tone="soft"
                className="bg-club-bg"
                onClick={() => {
                  setSaid("");
                  setWriting(true);
                }}
              >
                {note ? "Cambiar la nota" : "Escribir una nota"}
              </ClubButton>
            )}
          </>
        )}
        <p role="status" className="text-club-soft empty:hidden">
          {said}
        </p>
      </section>
      {seasons.length && card.figReference ? (
        <section aria-labelledby={`${id}-seasons`} className="grid gap-2">
          <h3 id={`${id}-seasons`} className="font-semibold">
            Llevarlo a la temporada de un grupo
          </h3>
          <p className="flex flex-wrap gap-2">
            {seasons.map(({ href, name }) => (
              <ClubButton key={href} asChild tone="soft">
                <Link href={`${href}&${new URLSearchParams({ elemento: `${card.apparatus}:${card.figReference}` })}`}>{name}</Link>
              </ClubButton>
            ))}
          </p>
        </section>
      ) : null}
    </>
  );
}
