"use client";

import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { COACH_PROFILE, type CoachAccount } from "@/modules/coach-account/domain/coach-account";
import { ENTRY_KINDS, whenText, whenWord, type CoachEntry } from "@/modules/coach-account/domain/coach-profile";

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
    <div
      style={groupVars(look)}
      className="relative isolate mt-2 overflow-clip rounded-[26px] p-3 sm:p-8 lg:rounded-[30px] lg:p-12 print:m-0 print:rounded-none print:p-0"
    >
      {/* The sheet reaches the edges: without this the browser writes its own date and address on it. */}
      <style>{"@page { margin: 0 }"}</style>
      {/* Behind and not around: the cloth of the sheet itself is in full colour. */}
      <span aria-hidden="true" className="club-worn absolute inset-0 -z-10 print:hidden">
        <Cloth look={look} />
      </span>
      <div className="mx-auto mb-4 flex max-w-[860px] flex-wrap items-center justify-between gap-x-5 gap-y-1 px-1 pt-1 sm:px-0 sm:pt-0 print:hidden">
        <ClubButton onClick={() => window.print()}>Imprimir o guardar en PDF</ClubButton>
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
          "mx-auto max-w-[860px] overflow-clip rounded-[20px] [print-color-adjust:exact] print:max-w-none print:rounded-none"
        )}
      >
        <header
          style={groupVars(look)}
          className="relative isolate overflow-clip bg-group px-6 py-8 text-club-paper sm:px-10 sm:py-10 print:!py-7"
        >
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
        <div className="box-decoration-clone grid gap-9 px-6 py-8 sm:px-10 sm:py-10 print:block print:space-y-6 print:!py-[11mm]">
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
                    className="grid break-inside-avoid gap-x-6 border-t border-club-line py-3 print:py-2 sm:grid-cols-[190px_minmax(0,1fr)] print:grid-cols-[170px_minmax(0,1fr)]"
                  >
                    <p className="text-club-soft">{whenText(entry)}</p>
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-semibold !leading-snug [font-family:inherit]">
                        {entry.title}
                      </h3>
                      {entry.place ? <p className="break-words">{entry.place}</p> : null}
                      {entry.club ? (
                        <>
                          <p>
                            {entry.club.here ? "Entrena" : "Entrenó"} en este club. Las fechas son las de su alta en
                            Zaltyko, el programa con el que trabaja el club.
                          </p>
                          {/* A mark of its own: nothing she writes can look like it. */}
                          <p
                            style={groupVars(ENTRY_WORDS.job.look)}
                            className="mt-1.5 inline-block rounded-[10px] bg-group px-3 py-1 font-semibold text-club-paper"
                          >
                            Confirmado por el club
                            {entry.club.answeredOn ? ` en ${whenWord(entry.club.answeredOn)}` : ""}
                            {entry.club.confirmedName && entry.club.confirmedName !== account.displayName
                              ? `, a nombre de ${entry.club.confirmedName}`
                              : ""}
                          </p>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="break-before-avoid border-t border-club-line pt-4 text-[15px] text-club-soft">
            {entries.some(({ club }) => club)
              ? `El recuadro «Confirmado por el club», debajo de un trabajo, lo contestó en Zaltyko quien dirige ese club. Lo demás lo ha escrito ${account.displayName}.`
              : `Escrito por ${account.displayName} en Zaltyko.`}
          </p>
        </div>
      </article>
      <p className="mx-auto mt-3 max-w-[860px] px-1 sm:px-0 print:hidden">
        <Link
          href={COACH_PROFILE}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Volver a tu perfil
        </Link>
      </p>
    </div>
  );
}
