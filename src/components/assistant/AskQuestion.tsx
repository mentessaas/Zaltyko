"use client";

import Link from "next/link";
import { useState } from "react";

import { ClubButton } from "@/components/club/controls";
import { fieldClass } from "@/components/club/schedule/fields";
import type { Answer, QuestionId } from "@/modules/assistant/domain/questions";

import type { Place } from "./request";
import { useProposal } from "./useProposal";

const UNKNOWN = "Eso todavía no lo sé contestar. Prueba con una de las de arriba.";

/** The usual ones are a touch and never leave Zaltyko. Written in her words, the model only says which one it is. */
export function AskQuestion({
  place,
  questions,
  typed,
}: {
  place: Place;
  questions: Array<{ id: QuestionId; label: string }>;
  /** Whether she can also ask in her own words. */
  typed: boolean;
}) {
  const [text, setText] = useState("");
  const { proposal, busy, error, ask } = useProposal<Answer | { id: "none" }>("question", place);
  const answer = proposal && proposal.id !== "none" ? proposal : null;
  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {questions.map(({ id, label }) => (
          <li key={id}>
            <ClubButton
              tone="soft"
              className="aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              disabled={busy}
              aria-pressed={answer?.id === id} onClick={() => void ask({ id }, UNKNOWN)}>
              {label}
            </ClubButton>
          </li>
        ))}
      </ul>
      {typed ? <form
        className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void ask({ text }, UNKNOWN);
        }}
      >
        <label className="grid gap-1.5 font-semibold">
          O dilo con tus palabras, sin nombres
          <input value={text} maxLength={300} onChange={(event) => setText(event.target.value)} className={fieldClass} />
        </label>
        <ClubButton type="submit" disabled={busy || text.trim().length < 3}>
          Preguntar
        </ClubButton>
      </form> : null}
      <div aria-live="polite" aria-busy={busy} className="mt-8 min-h-8">
        {busy ? "Mirando…" : null}
        {!busy && (error || proposal?.id === "none") ? <p className="font-semibold">{error || UNKNOWN}</p> : null}
        {!busy && answer ? (
          <section aria-label="Respuesta">
            <h2 className="text-2xl font-bold">{answer.title}</h2>
            <ul className="mt-3 divide-y divide-club-fill-2">
              {answer.items.map((item, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-x-6 py-2.5">
                  <span className="font-semibold">{item.text}</span>
                  <span className="text-club-soft">{item.detail}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4">
              <Link href={answer.href} className="font-semibold underline underline-offset-4">
                {answer.more > 0 ? `Ver las ${answer.more} que faltan` : "Abrir su pantalla"}
              </Link>
            </p>
          </section>
        ) : null}
      </div>
    </>
  );
}
