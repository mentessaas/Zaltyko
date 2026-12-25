"use client";

import { useRef, useState } from "react";

import { ClubButton } from "../controls";

/** Asked before it is done: what is removed cannot be brought back. */
export function Remove({ question, doing, onRemove }: { question: string; doing: boolean; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  /** The answer was no: the focus goes back to the button that asked. */
  const saidNo = useRef(false);
  return sure ? (
    <p role="group" aria-label={question} className="mt-3 flex flex-wrap items-center gap-2 text-base text-club-ink">
      <span aria-hidden="true" className="mr-2 font-semibold">
        {question}
      </span>
      <ClubButton tone="soft" className="aria-disabled:opacity-55" aria-disabled={doing} onClick={onRemove}>
        Sí, borrar
      </ClubButton>
      <ClubButton
        tone="soft"
        autoFocus
        onClick={() => {
          saidNo.current = true;
          setSure(false);
        }}
      >
        No
      </ClubButton>
    </p>
  ) : (
    <button
      ref={(button) => {
        if (!button || !saidNo.current) return;
        saidNo.current = false;
        button.focus();
      }}
      type="button"
      onClick={() => setSure(true)}
      className="min-h-11 font-semibold underline underline-offset-4"
    >
      Borrar
    </button>
  );
}
