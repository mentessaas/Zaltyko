"use client";

import { useState } from "react";

import { familyRequest } from "@/components/family-portal/family-access-fetch";
import type {
  FamilyAnswer,
  FamilyQuestion as Question,
} from "@/modules/family-answers/domain/family-answers";

import { Segmented } from "../controls";

/** A question with its last day written by the server, with the calendar of the club. */
export type AskedQuestion = Pick<Question, "open" | "kids"> & { until: string };

const OPTIONS = [
  { value: "yes", label: "Sí" },
  { value: "no", label: "No" },
] as const;
const SAID = { yes: "sí", no: "no" } as const;

/** What the club asks: one answer for each gymnast, which can be changed until the last day. */
export function FamilyQuestion({
  noticeId,
  title,
  question,
}: {
  noticeId: string;
  title: string;
  question: AskedQuestion;
}) {
  const [answers, setAnswers] = useState<Record<string, FamilyAnswer | null>>(
    () =>
      Object.fromEntries(
        question.kids.map(({ athleteId, answer }) => [athleteId, answer])
      )
  );
  const [sending, setSending] = useState<string | null>(null);
  const [said, setSaid] = useState<{ error: boolean; text: string } | null>(
    null
  );

  async function answer(athleteId: string, name: string, value: FamilyAnswer) {
    if (sending || answers[athleteId] === value) return;
    setSending(athleteId);
    setSaid(null);
    const result = await familyRequest("/api/v1/family/notices/answer", {
      noticeId,
      athleteId,
      answer: value,
    });
    setSending(null);
    if (result.ok) setAnswers((all) => ({ ...all, [athleteId]: value }));
    setSaid(
      result.ok
        ? {
            error: false,
            text: `Contestado: ${name}, ${SAID[value]}. El club ya lo ve.`,
          }
        : { error: true, text: result.message }
    );
  }

  if (!question.kids.length) return null;
  if (!question.open) {
    return (
      <p className="mt-2 text-club-soft">
        Se cerró el {question.until}.{" "}
        {question.kids
          .map(({ athleteId, name }) => {
            const last = answers[athleteId];
            return `${name}: ${last ? SAID[last] : "sin contestar"}.`;
          })
          .join(" ")}
      </p>
    );
  }
  return (
    <div className="mt-3 grid gap-2">
      {question.kids.map(({ athleteId, name }) => (
        <div
          key={athleteId}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 sm:justify-start"
        >
          <span className="min-w-[96px] break-words font-semibold">{name}</span>
          <Segmented
            label={`${title}: ${name}`}
            options={OPTIONS}
            value={answers[athleteId] ?? null}
            onChange={(value) => void answer(athleteId, name, value)}
            className="[&_button]:min-h-12 [&_button]:min-w-[76px]"
          />
        </div>
      ))}
      <p className="text-club-soft">
        Puedes cambiarlo hasta el {question.until}.
      </p>
      <p
        role={said?.error ? "alert" : "status"}
        className={
          said ? "rounded-2xl bg-club-fill px-4 py-3 font-semibold" : "sr-only"
        }
      >
        {said?.text}
      </p>
    </div>
  );
}
