"use client";

import { useId, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import { CLASS_GIRLS, CLASS_MINUTES, goalsFor } from "@/modules/class-builder/domain/build-class";
import {
  answersFrom,
  OFF_NAME_MOST,
  SEASON_AGES,
  SEASON_LEVELS,
  SEASON_OFF_MOST,
  SEASON_WISH_MOST,
  seasonAnswersSchema,
  type SeasonAnswers,
} from "@/modules/group-season/domain/answers";
import { USUAL_KNOWN } from "@/modules/group-season/domain/levels";
import { buildSeason, LEVEL, mondayOf, plus, stepsOf, withSteps, type Who } from "@/modules/group-season/domain/season";
import { competes, headline, nameOf, upper, WEEKDAYS, WHO_WORDS } from "@/modules/group-season/domain/words";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { Step } from "../plan/pieces";

const HINTS: Record<Who, string> = {
  peques: "5 y 6 años, a jugar",
  iniciacion: "7 y 8 años, sin competir",
  base1: "Compiten Base 1",
  base2: "Compiten Base 2",
  base3: "Compiten Base 3",
};
const toggled = <T,>(all: readonly T[], one: T) => (all.includes(one) ? all.filter((other) => other !== one) : [...all, one]);

/** What she says of the group. The answer to «¿llegamos?» is there while she writes, before anything is saved. */
export function SeasonForm({
  name,
  look,
  answers,
  today,
  fresh,
  onSave,
  onRemove,
  onClose,
}: {
  name: string;
  look: LeotardLook;
  /** What the form opens with: of a season already going, as it is today. */
  answers: SeasonAnswers;
  today: string;
  /** There is no season yet: what comes out is only what a group like this usually brings. */
  fresh: boolean;
  /** Fails with the sentence to show. */
  onSave: (answers: SeasonAnswers) => Promise<void>;
  onRemove?: () => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(answers);
  const [usual, setUsual] = useState(fresh && answers.known.length > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const change = (next: Partial<SeasonAnswers>) => {
    setError("");
    setDraft((now) => ({ ...now, ...next }));
  };
  const amount = (key: "minutes" | "girls" | "youngest"): Dispatch<SetStateAction<number>> => (next) => {
    setError("");
    setDraft((now) => ({ ...now, [key]: typeof next === "function" ? next(now[key]) : next }));
  };
  const read = useMemo(() => seasonAnswersSchema.safeParse(draft), [draft]);
  const next = useMemo(() => (read.success ? answersFrom(read.data, today) : null), [read, today]);
  const said = useMemo(() => (next ? headline(next, buildSeason(next)) : ""), [next]);
  const known = withSteps(draft.known);
  const level = LEVEL[draft.who];
  const going = mondayOf(today) > mondayOf(draft.from);

  const fail = (text: string) => {
    setError(text);
    setBusy(false);
    requestAnimationFrame(() => alert.current?.focus());
  };
  const save = async () => {
    if (busy) return;
    if (!read.success) {
      const { issues } = read.error;
      // A date that is not there makes the others look wrong too.
      const half = issues.some(({ code }) => code === "invalid_type" || code === "invalid_format");
      return fail(half ? "Falta una fecha, o no está entera." : issues[0]!.message);
    }
    setBusy(true);
    setError("");
    try {
      await onSave(next!);
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : "No se ha podido guardar.");
    }
  };

  const pick = (label: string, on: (id: string) => boolean, onPick: (id: string) => void, full = false) => (
    <div className="grid gap-4">
      {goalsFor(level).map((family) => (
        <div key={family.id} role="group" aria-label={`${label} ${family.name}`}>
          <p aria-hidden="true" className="mb-1.5 font-semibold">{family.name}</p>
          <div className="flex flex-wrap gap-1.5">
            {family.exercises.map(({ id }) => (
              <Choice key={id} on={on(id)} disabled={full && !on(id)} onClick={() => onPick(id)}>
                {nameOf(id)}
              </Choice>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <ClubDialog open label={`La temporada de ${name}`} keep onClose={onClose} className="w-[min(760px,calc(100%-24px))]">
      <div
        style={groupVars(look)}
        className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
      >
        <Cloth look={look} />
        <h2 className="relative text-[28px] font-bold leading-tight lg:text-[34px]">Cuéntame cómo es {name}</h2>
        <ClubButton tone="onGroup" className="relative" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 p-5 sm:p-7">
        <Part title="¿Quiénes son?">
          <div role="group" aria-label="¿Quiénes son?" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SEASON_LEVELS.map((who) => (
              <button
                key={who}
                type="button"
                aria-pressed={draft.who === who}
                onClick={() => change({ who, ...(usual || !draft.known.length ? { known: [...USUAL_KNOWN[who]] } : {}), wish: who === "iniciacion" ? draft.wish : [] })}
                className="min-h-14 rounded-[18px] bg-club-fill px-4 py-2.5 text-left aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                <b className="block text-lg font-semibold leading-tight">{WHO_WORDS[who]}</b>
                <span className="text-[15px] leading-snug">{HINTS[who]}</span>
              </button>
            ))}
          </div>
        </Part>
        <Part title="¿Qué días entrenan?">
          <div role="group" aria-label="¿Qué días entrenan?" className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((day, index) => (
              <Choice key={day} on={draft.days.includes(index + 1)} label={day} className="px-0 text-center" onClick={() => change({ days: toggled(draft.days, index + 1).sort() })}>
                {day === "miércoles" ? "X" : day.charAt(0).toUpperCase()}
              </Choice>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Count label="Minutos" value={draft.minutes} by={5} range={CLASS_MINUTES} onChange={amount("minutes")} />
            <Count label="Gimnastas" value={draft.girls} by={1} range={CLASS_GIRLS} onChange={amount("girls")} />
            <Count label="Años de la más pequeña" value={draft.youngest} by={1} range={SEASON_AGES} onChange={amount("youngest")} />
          </div>
        </Part>
        <Part title="¿Qué fechas tenéis?">
          <div className="grid gap-3 sm:grid-cols-2">
            <DateField label="Empiezan" value={draft.from} onChange={(from) => change({ from })} />
            <DateField label="Terminan" value={draft.to} onChange={(to) => change({ to })} />
            {draft.who === "peques" ? null : (
              <DateField label={competes(draft.who) ? "Compiten" : "Clase abierta, si hay"} value={draft.main ?? ""} onChange={(main) => change({ main: main || null })} />
            )}
            {competes(draft.who) ? (
              <DateField label="Ensayo, si hay" value={draft.trials[0] ?? ""} onChange={(trial) => change({ trials: trial ? [trial] : [] })} />
            ) : null}
          </div>
        </Part>
        <Part title="¿Cuándo no hay clase?" hint="Las vacaciones cambian en cada comunidad: míralas en tu calendario.">
          <ul className="grid gap-4">
            {draft.off.map((one, index) => {
              const put = (next: Partial<(typeof draft.off)[number]>) => change({ off: draft.off.map((other, at) => (at === index ? { ...other, ...next } : other)) });
              return (
                <li key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <TextField label="Qué es" value={one.name} onChange={(text) => put({ name: text })} />
                  <DateField label="Del" value={one.from} onChange={(from) => put({ from, ...(one.to < from ? { to: from } : {}) })} />
                  <DateField label="Al" value={one.to} onChange={(to) => put({ to })} />
                  <ClubButton tone="soft" aria-label={`Quitar ${one.name}`} className="justify-self-start" onClick={() => change({ off: draft.off.filter((_, at) => at !== index) })}>
                    Quitar
                  </ClubButton>
                </li>
              );
            })}
          </ul>
          {draft.off.length < SEASON_OFF_MOST ? (
            <ClubButton
              tone="soft"
              className="justify-self-start"
              onClick={() => {
                const day = plus(draft.from > today ? draft.from : today, 14);
                change({ off: [...draft.off, { name: "Sin clase", from: day, to: day }] });
              }}
            >
              Añadir días sin clase
            </ClubButton>
          ) : null}
        </Part>
        {draft.who === "iniciacion" ? (
          <Part title="¿Qué te gustaría que saliera?" hint={`Hasta ${SEASON_WISH_MOST === 3 ? "tres" : SEASON_WISH_MOST}. El año se ordena para llegar.`}>
            {pick("Me gustaría:", (id) => draft.wish.includes(id), (id) => change({ wish: toggled(draft.wish, id) }), draft.wish.length >= SEASON_WISH_MOST)}
          </Part>
        ) : null}
        {draft.who === "peques" ? null : (
          <Part
            title="¿Qué les sale ya?"
            hint={
              usual
                ? "Hemos marcado lo que suele traer un grupo así. Quita lo que no y añade lo que sí."
                : `Lo que casi todas hacen solas${going && !fresh ? ", a día de hoy" : ""}. Si marcas algo, sus pasos de antes se dan por hechos.`
            }
          >
            {pick(
              "Ya sale:",
              (id) => known.has(id),
              (id) => {
                setUsual(false);
                // Without a step, what comes after it does not come out either.
                change({ known: known.has(id) ? [...known].filter((one) => one !== id && !withSteps(stepsOf(one)).has(id)) : [...known, id] });
              }
            )}
          </Part>
        )}
        {onRemove ? (
          removing ? (
            <div role="group" aria-label="Quitar la temporada" className="grid gap-3 rounded-[18px] bg-club-fill p-4">
              <p className="text-lg font-semibold">¿Quitar la temporada de {name}?</p>
              <p>Se pierde lo que has contestado aquí. Los planes de sus clases se quedan como están.</p>
              <div className="flex flex-wrap gap-2">
                <ClubButton
                  tone="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRemove();
                    } catch (cause) {
                      fail(cause instanceof Error ? cause.message : "No se ha podido quitar.");
                    }
                  }}
                >
                  Quitarla
                </ClubButton>
                <ClubButton tone="ghost" disabled={busy} onClick={() => setRemoving(false)}>
                  No, dejarla
                </ClubButton>
              </div>
            </div>
          ) : (
            <ClubButton tone="ghost" className="justify-self-start px-0" onClick={() => setRemoving(true)}>
              Quitar la temporada
            </ClubButton>
          )
        ) : null}
      </div>
      <div className="sticky bottom-0 grid gap-2 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
        <p ref={alert} role="alert" tabIndex={-1} className="font-semibold text-club-due outline-none empty:hidden">
          {error}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <ClubButton onClick={() => void save()} disabled={busy}>
            {busy ? "Guardando…" : "Guardar y ver el año"}
          </ClubButton>
          <p role="status" className="min-w-0 flex-1 basis-40 leading-snug">
            {said}
          </p>
        </div>
        {going && !fresh ? <p className="text-[15px] text-club-soft">El año se rehace desde esta semana, con lo que ya les sale.</p> : null}
      </div>
    </ClubDialog>
  );
}

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div>
        <h3 className="text-xl font-semibold">{title}</h3>
        {hint ? <p className="mt-1 text-club-soft">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Choice({ on, label, disabled, className, onClick, children }: { on: boolean; label?: string; disabled?: boolean; className?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("min-h-12 rounded-[14px] bg-club-fill px-3.5 py-2 text-left font-semibold leading-tight disabled:opacity-55 aria-pressed:bg-club-ink aria-pressed:text-club-bg", className)}
    >
      {children}
    </button>
  );
}

function Count({ label, value, by, range, onChange }: { label: string; value: number; by: number; range: { min: number; max: number }; onChange: Dispatch<SetStateAction<number>> }) {
  const move = (step: number) => onChange((now) => Math.min(range.max, Math.max(range.min, now + step)));
  return (
    <div role="group" aria-label={`${label}: ${value}`} className="grid gap-1.5">
      <p className="font-semibold">{label}</p>
      <div className="flex items-center gap-2 justify-self-start rounded-full bg-club-fill p-1.5">
        <Step label={`${label}: ${by} menos`} sign="−" onClick={() => move(-by)} />
        <output className="min-w-[64px] text-center font-club-display text-[28px] font-bold leading-none">{value}</output>
        <Step label={`${label}: ${by} más`} sign="+" onClick={() => move(by)} />
      </div>
    </div>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass} />
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} type="text" maxLength={OFF_NAME_MOST} value={value} onChange={(event) => onChange(upper(event.target.value))} className={fieldClass} />
    </div>
  );
}
