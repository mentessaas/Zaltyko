"use client";

import { useRef, useState } from "react";

import { clubRequest, ClubRequestError, errorText } from "@/lib/club-ui/request";
import { clubJobText, type JobQuestion } from "@/modules/coach-account/domain/coach-profile";

import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { webLook } from "../web/looks";

interface JobQuestionsProps {
  organizationId: string;
  questions: readonly JobQuestion[];
  onSaved: (text: string) => void;
  onFailed: () => void;
}

/** A coach asks whether her job here is true (ADR-0036). Only who runs the club gets this far. */
export function JobQuestions({ organizationId, questions, onSaved, onFailed }: JobQuestionsProps) {
  if (!questions.length) return null;
  return (
    <ul aria-label="Te preguntan" className="mb-8 grid gap-3">
      {questions.map((question) => (
        // With other dates it is another question.
        <Question
          key={`${question.id}:${question.startedOn}:${question.endedOn}`}
          organizationId={organizationId}
          question={question}
          onSaved={onSaved}
          onFailed={onFailed}
        />
      ))}
    </ul>
  );
}

const LOOK = webLook("violeta", "wave");
const outline = "min-w-[76px] shadow-[inset_0_0_0_2px_currentColor]";

function Question({
  organizationId,
  question,
  onSaved,
  onFailed,
}: Omit<JobQuestionsProps, "questions"> & { question: JobQuestion }) {
  const [busy, setBusy] = useState(false);
  // It cannot be taken back, so one tap is not enough.
  const [sure, setSure] = useState(false);
  const asked = useRef<HTMLParagraphElement>(null);
  const [error, setError] = useState("");
  const { name } = question;
  const answer = async (value: "yes" | "no") => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest(`/api/v1/owner/club/job-questions/${question.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          organizationId,
          answer: value,
          startedOn: question.startedOn,
          endedOn: question.endedOn,
        }),
      });
      onSaved(
        value === "yes"
          ? `Confirmado. ${name} ya lo tiene en su currículum.`
          : `Has dicho que no. En el currículum de ${name} no sale nada de tu club.`
      );
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
      // Refused: somebody else answered, or she took it back.
      if (cause instanceof ClubRequestError && cause.answered) onFailed();
    }
  };
  return (
    <li
      style={groupVars(LOOK)}
      className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:currentColor] lg:p-8"
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10">
        <Cloth look={LOOK} />
      </span>
      <h2 className="max-w-[24ch] break-words text-[clamp(26px,3.4vw,38px)] font-bold">
        ¿{name} {question.endedOn ? "entrenó" : "entrena"} en tu club?
      </h2>
      <p className="mt-2.5 max-w-[60ch] text-lg leading-snug">
        {question.endedOn ? "Estuvo" : "Está"} en tu equipo {clubJobText(question)}. Lo pide para su currículum: si
        dices que sí, saldrá el nombre de tu club con esas fechas. Si dices que no, no sale nada.
      </p>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-club-paper px-3.5 py-2 font-semibold text-club-paper-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        {sure ? (
          <>
            <p ref={asked} tabIndex={-1} className="w-full text-lg font-semibold outline-none">
              Lo que confirmas es suyo: después no se puede retirar.
            </p>
            <ClubButton tone="onGroup" disabled={busy} onClick={() => void answer("yes")}>
              {busy ? "Un momento…" : "Sí, confirmarlo"}
            </ClubButton>
            <ClubButton tone="ghost" className={outline} disabled={busy} onClick={() => setSure(false)}>
              Volver
            </ClubButton>
          </>
        ) : (
          <>
            <ClubButton
              tone="onGroup"
              disabled={busy}
              onClick={() => {
                setSure(true);
                requestAnimationFrame(() => asked.current?.focus());
              }}
            >
              Sí, es verdad
            </ClubButton>
            <ClubButton tone="ghost" className={outline} disabled={busy} onClick={() => void answer("no")}>
              {busy ? "Un momento…" : "No"}
            </ClubButton>
          </>
        )}
      </div>
    </li>
  );
}
