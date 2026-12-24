"use client";

import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { COACH_PROFILE, type CoachAccount } from "@/modules/coach-account/domain/coach-account";
import {
  clubJobText,
  ENTRY_KINDS,
  whenText,
  whenWord,
  type CoachEntry,
} from "@/modules/coach-account/domain/coach-profile";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { whatSheCoaches } from "./CoachCard";
import { disciplineLook, ENTRY_WORDS } from "./words";

/** Always the colours of the day: it is a sheet of paper, also at night. */
const paper =
  "[--club-bg:#ffffff] [--club-ink:#161a3a] [--club-soft:#5a5f80] [--club-line:#e2e2ed] bg-club-bg text-club-ink";

/**
 * Her curriculum: one sheet to print or to save as PDF with the browser. What a
 * club did not say yes to is not here; what it did says so, and nothing says
 * "verified": a sheet of paper cannot.
 */
export function Curriculum({
  account,
  entries,
  email,
}: {
  account: CoachAccount;
  /** Without what is still waiting or was not confirmed. */
  entries: readonly CoachEntry[];
  email: string | null;
}) {
  const [withEmail, setWithEmail] = useState(true);
  const look = disciplineLook[account.disciplines[0]!];
  const parts = ENTRY_KINDS.map((kind) => ({ kind, items: entries.filter((entry) => entry.kind === kind) })).filter(
    ({ items }) => items.length
  );
  if (!parts.length) {
    return (
      <EmptyStage
        of="entrenadora"
        as="h1"
        title="Tu currículum está por escribir"
        className="mt-2"
        actions={
          <ClubButton asChild>
            <Link href={COACH_PROFILE}>Contar lo que he hecho</Link>
          </ClubButton>
        }
      >
        <p>Añade en tu perfil dónde has entrenado y tus titulaciones, y aquí sale la hoja lista para imprimir.</p>
      </EmptyStage>
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          <ClubButton onClick={() => window.print()}>Imprimir o guardar en PDF</ClubButton>
          <ClubButton asChild tone="soft">
            <Link href={COACH_PROFILE}>Volver a tu perfil</Link>
          </ClubButton>
        </div>
        {email ? (
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={withEmail}
              onChange={(event) => setWithEmail(event.target.checked)}
              className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
            />
            Que salga mi correo
          </label>
        ) : null}
      </div>

      <article
        className={cn(
          paper,
          "mx-auto max-w-[860px] overflow-clip rounded-[26px] shadow-[0_0_0_1px_var(--club-line)] [print-color-adjust:exact] print:max-w-none print:rounded-none print:shadow-none"
        )}
      >
        <header style={groupVars(look)} className="relative isolate overflow-clip bg-group px-6 py-8 text-club-paper sm:px-10 sm:py-10">
          {/* A pixel short: on paper the cut showed under the edge. */}
          <span aria-hidden="true" className="absolute inset-0 -z-10 print:bottom-px">
            <Cloth look={look} />
          </span>
          <h1 className="max-w-[16ch] break-words text-[clamp(36px,6vw,60px)] font-bold !leading-none print:text-[44px]">
            {account.displayName}
          </h1>
          <p className="mt-3 text-xl leading-snug">{whatSheCoaches(account)}</p>
          {email && withEmail ? <p className="mt-1 break-words text-lg">{email}</p> : null}
        </header>
        <div className="grid gap-9 px-6 py-8 sm:px-10 sm:py-10 print:gap-7">
          {parts.map(({ kind, items }) => (
            <section key={kind}>
              <h2 className="flex items-center gap-3 break-after-avoid text-[26px] font-bold">
                <Leotard look={ENTRY_WORDS[kind].look} className="w-7" />
                {ENTRY_WORDS[kind].onPaper}
              </h2>
              <ul className="mt-3">
                {items.map((entry) => (
                  <li
                    key={entry.id}
                    className="grid break-inside-avoid gap-x-6 border-t border-club-line py-3 sm:grid-cols-[190px_minmax(0,1fr)] print:grid-cols-[170px_minmax(0,1fr)]"
                  >
                    <p className="text-club-soft first-letter:uppercase">
                      {entry.club ? clubJobText({ startedOn: entry.startedOn!, endedOn: entry.endedOn }) : whenText(entry)}
                    </p>
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-semibold leading-snug [font-family:inherit]">{entry.title}</h3>
                      {entry.place ? <p className="break-words">{entry.place}</p> : null}
                      {entry.club ? (
                        <p>
                          {entry.club.here ? "Entrena" : "Entrenó"} en este club.{" "}
                          <b className="font-semibold">
                            Confirmado por el club{entry.club.answeredOn ? ` en ${whenWord(entry.club.answeredOn)}` : ""}.
                          </b>
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="border-t border-club-line pt-4 text-[15px] text-club-soft">
            {entries.some(({ club }) => club)
              ? `«Confirmado por el club» lo contestó en Zaltyko quien dirige ese club. Lo demás lo ha escrito ${account.displayName}.`
              : `Escrito por ${account.displayName} en Zaltyko.`}
          </p>
        </div>
      </article>
    </>
  );
}
