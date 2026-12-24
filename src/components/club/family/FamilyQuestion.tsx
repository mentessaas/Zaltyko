"use client";

import { useRef, useState } from "react";

import { familyRequest } from "@/components/family-portal/family-access-fetch";
import { cn } from "@/lib/utils";
import type { FamilyAnswer, FamilyQuestion as Question } from "@/modules/family-answers/domain/family-answers";

import { saidBy } from "./words";

/** A question with its last day written by the server, with the calendar of the site that asks. */
export type AskedQuestion = Pick<Question, "open" | "kids"> & { until: string };

const OPTIONS = [
  { value: "yes", label: "Sí" },
  { value: "no", label: "No" },
] as const;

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
  const [answers, setAnswers] = useState<Record<string, FamilyAnswer | null>>(() =>
    Object.fromEntries(question.kids.map(({ athleteId, answer }) => [athleteId, answer]))
  );
  /** One at a time for each gymnast; two sisters can be answered in a row. */
  const sending = useRef(new Set<string>());
  const [said, setSaid] = useState<{ error: boolean; text: string } | null>(null);

  async function answer(athleteId: string, name: string, value: FamilyAnswer) {
    const before = answers[athleteId] ?? null;
    if (sending.current.has(athleteId) || before === value) return;
    sending.current.add(athleteId);
    setAnswers((all) => ({ ...all, [athleteId]: value }));
    setSaid({ error: false, text: "Enviando…" });
    const result = await familyRequest("/api/v1/family/notices/answer", { noticeId, athleteId, answer: value });
    sending.current.delete(athleteId);
    if (!result.ok) setAnswers((all) => ({ ...all, [athleteId]: before }));
    setSaid(
      result.ok
        ? { error: false, text: `Contestado: ${saidBy([{ name, answer: value }])} El club ya lo ve.` }
        : { error: true, text: `No se ha guardado lo de ${name}. ${result.message}` }
    );
  }

  if (!question.kids.length) return null;
  const now = question.kids.map((kid) => ({ ...kid, answer: answers[kid.athleteId] ?? null }));
  if (!question.open) {
    return (
      <p className="mt-2 text-club-soft">
        Se cerró el {question.until}. {saidBy(now)}
      </p>
    );
  }
  return (
    <div className="mt-4 grid gap-2.5">
      {now.map(({ athleteId, name, answer: chosen }) => (
        <div key={athleteId} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 sm:justify-start">
          <span className="min-w-[96px] break-words text-lg font-semibold">{name}</span>
          <div role="group" aria-label={`${title}: ${name}`} className="flex gap-2">
            {OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={chosen === value}
                onClick={() => void answer(athleteId, name, value)}
                className={cn(
                  "inline-flex min-h-12 min-w-[84px] items-center justify-center gap-1.5 rounded-[14px] px-4 text-lg font-bold shadow-[inset_0_0_0_2px_var(--club-ink)] transition-transform duration-100 active:scale-[0.96]",
                  chosen === value && "bg-club-ink text-club-bg"
                )}
              >
                {chosen === value ? (
                  <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor">
                    <path d="M2.5 8.5 6.5 12.5 13.5 4" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="text-club-soft">
        {now.some(({ answer: chosen }) => !chosen)
          ? `Contesta antes de que acabe el ${question.until}.`
          : `Puedes cambiarlo hasta el ${question.until}.`}
      </p>
      <p
        role={said?.error ? "alert" : "status"}
        className={
          said ? cn("rounded-2xl bg-club-fill px-4 py-3 font-semibold", said.error && "text-club-due") : "sr-only"
        }
      >
        {said?.text}
      </p>
    </div>
  );
}
