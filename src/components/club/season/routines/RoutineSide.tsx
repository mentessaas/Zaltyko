import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { decimal } from "@/modules/group-season/domain/macro/words";
import type { Check } from "@/modules/group-season/domain/routines/words";
import { MARK_WORDS, signed } from "@/modules/group-season/domain/routines/words";

import { ClubButton } from "../../controls";
import type { Dot } from "./RoutineDrawing";

export const cell = "border-t border-club-line py-2.5 print:py-1";
const figure = "font-semibold tabular-nums";
export const field =
  "min-h-11 w-full min-w-0 text-ellipsis rounded-[12px] border-[1.5px] border-club-line bg-club-bg px-2.5 font-semibold disabled:opacity-100 print:min-h-0 print:appearance-none print:border-0 print:bg-transparent print:p-0";
export const NUMBER: Record<Dot["kind"], string> = {
  acro: "bg-[--step-4] text-[--on-4]",
  otro: "bg-[--step-4] text-[--on-4]",
  danza: "bg-[--step-2]",
  giro: "shadow-[inset_0_0_0_3px_var(--step-4)]",
};
export const square = "grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-club-fill disabled:opacity-35";

/** How she does one element: the same mark as in the season. */
export function MarkSelect({ mark, what, id, onMark }: { mark: number; what: string; id: string; onMark?: (mark: number) => void }) {
  return (
    <label className="grid gap-0.5 text-sm font-semibold">
      <span className="text-club-soft">Dominio</span>
      <select aria-label={`Dominio de ${what}`} data-mark={id} value={mark} disabled={!onMark} onChange={(event) => onMark?.(Number(event.target.value))} className={cn(field, "text-base")}>
        {MARK_WORDS.map((words, n) => (
          <option key={words} value={n}>
            {words}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The D, and what it is made of. */
export function DScore({ d, parts, children }: { d: number; parts: ReadonlyArray<readonly [name: string, points: number]>; children?: ReactNode }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">Nota D</span>
        <b className="font-club-display text-[60px] font-bold leading-none tabular-nums print:text-4xl">{decimal(d)}</b>
      </p>
      <dl className="mt-2">
        {parts.map(([name, points]) => (
          <div key={name} className={cn(cell, "flex justify-between gap-4 leading-snug")}>
            <dt>{name}</dt>
            <dd className={figure}>{decimal(points)}</dd>
          </div>
        ))}
        <div className={cn(cell, "flex justify-between gap-4 text-club-soft")}>
          <dt>Nota de partida, con 10 de ejecución</dt>
          <dd className={figure}>{decimal(d + 10)}</dd>
        </div>
      </dl>
      {children}
    </div>
  );
}

export interface Asked {
  code: string;
  text: string;
  /** Where it is, or what is missing. */
  note: string;
  met: boolean;
  /** Not one of those that have to be there. */
  free?: boolean;
  points: number;
}
export function Requirements({ title, asked, note }: { title: string; asked: readonly Asked[]; note?: string }) {
  if (!asked.length) return null;
  return (
    <section className="print:break-inside-avoid">
      <h3 className="text-xl font-bold print:text-base">{title}</h3>
      <ul className="mt-1.5">
        {asked.map(({ code, text, note: where, met, free, points }) => (
          <li key={`${code} ${text}`} className={cn(cell, "grid grid-cols-[46px_minmax(0,1fr)_auto] gap-x-2.5 leading-snug")}>
            <b className={cn("font-club-display", !met && (free ? "text-club-soft" : "text-club-due"))}>{code}</b>
            <p>
              {text}
              {where ? <span className={cn("block text-sm print:ml-2 print:inline", met || free ? "text-club-soft" : "font-semibold text-club-due")}>{where}</span> : null}
            </p>
            <span className={cn(figure, !met && "text-club-soft")}>{decimal(met ? points : 0)}</span>
          </li>
        ))}
      </ul>
      {note ? <p className="mt-1 text-sm text-club-soft">{note}</p> : null}
    </section>
  );
}

export interface Raise {
  key: string;
  gain: number;
  text: ReactNode;
  why: string;
  /** Missing for who cannot change it now. */
  onTry?: () => void;
}
/** One change at a time. */
export function Raises({ raises, none }: { raises: readonly Raise[]; none: string }) {
  return (
    <section className="print:hidden">
      <h3 className="text-xl font-bold">Qué sube la nota</h3>
      {raises.length ? (
        <ul className="mt-1.5">
          {raises.map(({ key, gain, text, why, onTry }) => (
            <li key={key} className={cn(cell, "grid grid-cols-[54px_minmax(0,1fr)_auto] items-center gap-x-2.5 leading-snug")}>
              <b className="font-club-display text-xl font-bold tabular-nums">{signed(gain)}</b>
              <p>
                {text}
                <span className="block text-sm text-club-soft">{why}</span>
              </p>
              {onTry ? (
                <ClubButton tone="soft" className="min-h-11 px-4" data-mark={`raise ${key}`} onClick={onTry}>
                  Probar
                </ClubButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-club-soft">{none}</p>
      )}
    </section>
  );
}

const SIGN: Record<Check["how"], { sign: string; tone: string; said: string }> = {
  bien: { sign: "✓", tone: "bg-[--step-1]", said: "Bien: " },
  ojo: { sign: "!", tone: "bg-club-fill", said: "Ojo: " },
  mal: { sign: "✕", tone: "bg-club-due text-club-bg", said: "Quita puntos: " },
};
export function Checks({ checks }: { checks: readonly Check[] }) {
  return (
    <section className="print:break-inside-avoid">
      <h2 className="text-2xl font-bold print:text-base">Antes de competir</h2>
      <ul className="mt-3 grid gap-2.5 print:mt-1.5 print:gap-1 print:text-sm">
        {checks.map(({ how, text }) => (
          <li key={text} className={cn("grid grid-cols-[26px_minmax(0,1fr)] gap-x-2.5 leading-snug", how === "mal" && "font-semibold")}>
            <span aria-hidden="true" className={cn("grid h-6 w-6 place-items-center rounded-full text-sm font-bold", SIGN[how].tone)}>
              {SIGN[how].sign}
            </span>
            <p>
              <span className="sr-only">{SIGN[how].said}</span>
              {text}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
/** What the programme does not say. She can take it to her federation as it is. */
export function Questions({ questions }: { questions: readonly string[] }) {
  if (!questions.length) return null;
  return (
    <section className="print:hidden">
      <h2 className="text-2xl font-bold">Preguntas para tu federación</h2>
      <p className="mt-2 text-club-soft">El programa no lo aclara. Decimos cómo lo contamos aquí.</p>
      <ul className="mt-3 grid gap-2.5 leading-snug">
        {questions.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </section>
  );
}
