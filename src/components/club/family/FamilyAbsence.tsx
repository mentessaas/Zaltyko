"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { familyRequest } from "@/components/family-portal/family-access-fetch";

import { ClubButton } from "../controls";
import type { AbsenceDay } from "./words";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * "Hoy no va". One tap, without a reason: whoever gives the class finds her
 * already marked. The page is read again after it, so what it says is what the
 * club has.
 */
export function FamilyAbsence({ athleteId, name, days }: { athleteId: string; name: string; days: AbsenceDay[] }) {
  const router = useRouter();
  const [reading, startReading] = useTransition();
  const [sending, setSending] = useState<string | null>(null);
  const [said, setSaid] = useState<{ error: boolean; text: string } | null>(null);
  const [next, ...others] = days;
  if (!next) return null;
  const busy = sending !== null || reading;

  async function tell({ sessionId, when }: AbsenceDay, absent: boolean) {
    if (busy) return;
    setSending(sessionId);
    setSaid(null);
    const result = await familyRequest("/api/v1/family/absences", { sessionId, athleteId, absent });
    setSending(null);
    setSaid(
      result.ok
        ? { error: false, text: absent ? `Avisado: ${name} no va ${when}.` : `Hecho: ${name} sí va ${when}.` }
        : { error: true, text: result.message }
    );
    // Also after a "no": the list may have changed meanwhile.
    startReading(() => router.refresh());
  }

  const action = (item: AbsenceDay, primary: boolean) =>
    item.told ? (
      item.byClub ? null : (
        <ClubButton tone="soft" aria-disabled={busy || undefined} onClick={() => void tell(item, false)} aria-label={`Al final sí va ${item.when}`}>
          {sending === item.sessionId ? "Enviando…" : "Al final sí va"}
        </ClubButton>
      )
    ) : (
      <ClubButton
        tone={primary ? "go" : "soft"}
        aria-disabled={busy || undefined}
        onClick={() => void tell(item, true)}
        // What is read is what a voice says: the name starts with the words of the button.
        aria-label={primary ? undefined : `No va ${item.when}`}
      >
        {sending === item.sessionId ? "Enviando…" : primary ? `${capital(item.day)} no va` : "No va"}
      </ClubButton>
    );

  return (
    <section aria-label={`Avisar de que ${name} no va`} className="mt-5 grid gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {action(next, true)}
        <p className="min-w-[200px] flex-1 leading-snug text-club-soft">
          {next.told ? `El club sabe que ${next.when} no va.` : `¿No puede ir ${next.when}? Avisa aquí y su entrenadora lo verá en la lista.`}
        </p>
      </div>
      <p role={said?.error ? "alert" : "status"} className={said ? "rounded-2xl bg-club-fill px-4 py-3 font-semibold" : "sr-only"}>
        {said?.text}
      </p>
      {others.length ? (
        <details>
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
            Avisar de otro día
          </summary>
          <ul className="max-w-[560px]">
            {others.map((item) => (
              <li key={item.sessionId} className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 border-t border-club-line py-1.5">
                <span>
                  {capital(item.when)}
                  {item.told ? <b className="block font-semibold">No va, y el club lo sabe</b> : null}
                </span>
                {action(item, false)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
