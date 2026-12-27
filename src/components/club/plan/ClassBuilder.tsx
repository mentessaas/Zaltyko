"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import {
  ALONE_WITH_LITTLE_ONES,
  buildClassWith,
  CLASS_GIRLS,
  CLASS_LEVELS,
  CLASS_MINUTES,
  exerciseLabel,
  FOCUS_START,
  goalsFor,
  itemText,
  knownFor,
  maxGoals,
  OTHER_MINUTES,
  toPlan,
  type ClassItem,
  type ClassPart,
} from "@/modules/class-builder/domain/build-class";
import { EXERCISES, type ExerciseLevel, type ExerciseWay } from "@/modules/class-builder/domain/exercises";
import type { BuilderSeason } from "@/modules/group-season/domain/class-day";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { apparatusWord, kindWord, planLook } from "../coach/words";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { ExerciseCard } from "./ExerciseCard";
import { Chips, Step } from "./pieces";

/** A class ready to be put in the form of a plan. */
export type MadeClass = ReturnType<typeof toPlan> & { focusStart: string };

const by = new Map(EXERCISES.map((one) => [one.id, one]));
const label = (id: string) => exerciseLabel(by.get(id)!);
const list = new Intl.ListFormat("es", { type: "conjunction" });
const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(Math.max(value, min), max);
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * She says who they are and what has to come out, and the class is there at once, made from the library of exercises.
 * It changes with every tap and nothing is kept until she puts it in the plan, which is still hers to change.
 */
export function ClassBuilder({
  look,
  minutes: planned = 60,
  girls: enrolled = 10,
  season,
  replaces,
  onUse,
  onClose,
}: {
  /** In a club, the leotard of the group. In her own space each apparatus has its own, as in the plan. */
  look?: LeotardLook;
  minutes?: number;
  girls?: number;
  season?: BuilderSeason;
  /** There is something written that this takes the place of. */
  replaces: boolean;
  onUse: (made: MadeClass) => void;
  onClose: () => void;
}) {
  const [level, setLevel] = useState<ExerciseLevel | null>(season?.level ?? null);
  const [way, setWay] = useState<ExerciseWay | null>(null);
  const [picked, setPicked] = useState<readonly string[]>(season?.goals ?? []);
  const [minutes, setMinutes] = useState(() => within(planned, CLASS_MINUTES));
  const [girls, setGirls] = useState(() => within(enrolled || 10, CLASS_GIRLS));
  const [without, setWithout] = useState<readonly string[]>([]);

  const ways = level ? goalsFor(level) : [];
  const steps = ways.find(({ id }) => id === way)?.exercises ?? [];
  const most = level ? maxGoals(minutes, level) : 1;
  // A shorter class, or another level, leaves out what no longer fits in it.
  const goals = useMemo(
    () => (level ? picked.filter((id) => by.get(id)!.goes[level]).slice(0, most) : []),
    [level, most, picked]
  );
  const others = season?.extra.length ?? 0;
  const made = useMemo(() => {
    if (!level || !goals.length) return null;
    const request = { level, minutes, girls, goals, without };
    const draft = buildClassWith(request, others);
    return { ...draft, plan: toPlan(draft, request) };
  }, [girls, goals, level, minutes, others, without]);
  const known = level ? [...new Set(goals.flatMap((goal) => knownFor(goal, level).map(({ id }) => id)))].filter((id) => !goals.includes(id)) : [];
  const full = goals.length >= most;
  const cloth = look ?? planLook(made?.parts.flatMap(({ apparatus }) => apparatus ?? []) ?? []);

  return (
    <ClubDialog open label="Prepárame la clase" keep onClose={onClose} className="w-[min(760px,calc(100%-24px))]">
      <div
        style={groupVars(cloth)}
        className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
      >
        <Cloth look={cloth} />
        <h2 className="relative text-[28px] font-bold leading-tight lg:text-[34px]">Prepárame la clase</h2>
        <ClubButton tone="onGroup" className="relative" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-5 sm:p-7">
        <section className="grid gap-2.5">
          <h3 className="text-xl font-semibold">¿Quiénes son?</h3>
          <div role="group" aria-label="¿Quiénes son?" className="grid gap-2 sm:grid-cols-3">
            {CLASS_LEVELS.map(({ id, name, hint }) => (
              <button
                key={id}
                type="button"
                aria-pressed={level === id}
                onClick={() => {
                  setLevel(id);
                  if (!goalsFor(id).some((one) => one.id === way)) setWay(null);
                }}
                className="min-h-14 rounded-[18px] bg-club-fill px-4 py-2.5 text-left aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                <b className="block text-lg font-semibold leading-tight">{name}</b>
                <span className="text-[15px]">{hint}</span>
              </button>
            ))}
          </div>
        </section>

        {level ? (
          <section className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
            <h3 className="text-xl font-semibold">¿Qué quieres que salga hoy?</h3>
            {season ? <p>{season.said}</p> : null}
            <div className="rounded-[18px] bg-club-fill p-4">
              <Chips
                label="De qué"
                wrap
                options={ways.map(({ id, name }) => ({ value: id, label: name }))}
                value={way}
                onChange={setWay}
              />
              {steps.length ? (
                <ul className="mt-3 grid gap-1.5" aria-label="Ejercicios, del más fácil al más difícil">
                  {steps.map((one) => {
                    const on = goals.includes(one.id);
                    return (
                      <li key={one.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          disabled={!on && full}
                          onClick={() => {
                            setPicked(on ? goals.filter((id) => id !== one.id) : [...goals, one.id]);
                            setWithout(without.filter((id) => id !== one.id));
                          }}
                          className="flex min-h-12 w-full items-center gap-3 rounded-[14px] bg-club-bg px-3.5 py-2 text-left font-semibold disabled:opacity-55 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                        >
                          <span className="min-w-0 flex-1">{one.name}</span>
                          {on ? <ClubIcon name="hecho" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
            <p role="status" className="text-club-soft">
              {full && steps.some(({ id }) => !goals.includes(id))
                ? `En ${minutes} minutos ${most === 1 ? "cabe una cosa" : `caben ${most}`}. Quita ${most === 1 ? "la que hay" : "una"} para elegir otra.`
                : most > 1
                  ? `Hasta ${most} en ${minutes} minutos.`
                  : ""}
            </p>
            {goals.length ? (
              <ul aria-label="Lo que has elegido" className="flex flex-wrap gap-2">
                {goals.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-label={`Quitar ${label(id)}`}
                      onClick={() => setPicked(goals.filter((goal) => goal !== id))}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-club-ink py-1.5 pl-4 pr-3 text-left font-semibold text-club-bg"
                    >
                      {label(id)}
                      <ClubIcon name="cerrar" className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {known.length ? (
              <p className="rounded-[18px] bg-club-fill p-4 text-lg leading-snug">
                <b className="font-semibold">Para esto ya tiene que salirles:</b> {list.format(known.map((id) => lower(label(id))))}. Si
                todavía no, empieza por ahí.
              </p>
            ) : null}
          </section>
        ) : null}

        {level ? (
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Amount label="Minutos" value={minutes} by={5} range={CLASS_MINUTES} onChange={setMinutes} />
            <Amount label="Gimnastas" hint="con una entrenadora" value={girls} by={1} range={CLASS_GIRLS} onChange={setGirls} />
          </div>
        ) : null}

        {made && level ? (
          <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <h3 className="text-2xl font-bold">Tu clase de {minutes} minutos</h3>
            <p className="text-club-soft">Toca un ejercicio para ver cómo se hace.</p>
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
              {made.parts.map((part, index) => (
                <MadePart
                  key={index}
                  part={part}
                  look={part.apparatus ? (look ?? planLook([part.apparatus])) : null}
                  level={level}
                  onWithout={(id) =>
                    goals.includes(id) ? setPicked(goals.filter((goal) => goal !== id)) : setWithout([...without, id])
                  }
                />
              ))}
            </ol>
            {season?.extra.length ? (
              <div className="rounded-[22px] bg-club-fill p-4">
                <p className="text-lg font-semibold">Y además, de la temporada</p>
                <ul className="mt-1 grid gap-1">
                  {season.extra.map(({ apparatus, content }) => (
                    <li key={`${apparatus} ${content}`}>
                      <b className="font-semibold">{apparatusWord(apparatus)}:</b> {content}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-club-soft">
                  {made.free >= others * OTHER_MINUTES
                    ? `Va en los ${made.free} minutos que quedan libres.`
                    : "No queda sitio para esto: quita algo de lo de arriba, o la clase se alarga."}
                </p>
              </div>
            ) : null}
            {made.later.length ? (
              <p className="font-semibold text-club-due">
                En {minutes} minutos y con {girls} gimnastas no cabe todo bien. Se queda para otro día:{" "}
                {list.format(made.later.map((id) => lower(label(id))))}.
              </p>
            ) : null}
            {made.tight ? (
              <p className="font-semibold text-club-due">
                Va muy justa: con estas gimnastas y este tiempo no da para hacerlo bien. Pon más minutos o pide ayuda.
              </p>
            ) : null}
            {level === 1 && girls > ALONE_WITH_LITTLE_ONES ? (
              <p className="font-semibold text-club-due">
                Con más de {ALONE_WITH_LITTLE_ONES} peques hace falta otra persona: mientras tú sujetas a una, alguien tiene que estar
                con los demás.
              </p>
            ) : null}
            {made.free && !others ? (
              <p className="text-lg">
                {made.free <= 8
                  ? `Sobran ${made.free === 1 ? "1 minuto" : `${made.free} minutos`}, para beber agua y cambiar de sitio.`
                  : `Quedan ${made.free} minutos libres. ${full ? "Son para lo vuestro." : "Elige otra cosa que quieras que salga, o déjalos para lo vuestro."}`}
              </p>
            ) : null}
            {without.length ? (
              <p>
                Has quitado: {list.format(without.map((id) => lower(label(id))))}.{" "}
                <button
                  type="button"
                  onClick={() => setWithout([])}
                  className="min-h-11 font-semibold underline underline-offset-4"
                >
                  Volver a contar con todo
                </button>
              </p>
            ) : null}
            <p className="text-club-soft">
              Los ejercicios salen de manuales de gimnasia. Cuántas veces se hace cada uno lo propone Zaltyko, porque los manuales
              casi nunca lo dicen: cámbialo a tu grupo.
            </p>
          </section>
        ) : null}
      </div>
      {made ? (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
          <ClubButton onClick={() => onUse({ ...made.plan, blocks: withSeason(made.plan.blocks, season?.extra ?? [], made.free), focusStart: FOCUS_START })}>Ponerlo en el plan</ClubButton>
          <p className="min-w-0 flex-1 basis-40 text-[15px] leading-snug text-club-soft">
            {replaces ? "Quita lo que hay escrito en las partes. " : ""}Baja para verla entera. Después puedes cambiar lo que quieras.
          </p>
        </div>
      ) : null}
    </ClubDialog>
  );
}

/** What the season adds goes before the calm end, and shares the minutes that were free. */
function withSeason(blocks: MadeClass["blocks"], extra: BuilderSeason["extra"], free: number): MadeClass["blocks"] {
  if (!extra.length) return blocks;
  const each = Math.max(OTHER_MINUTES, Math.floor(free / extra.length));
  const more = extra.map(({ apparatus, content }) => ({ kind: "technique" as const, discipline: "gaf" as const, apparatus, content, durationMinutes: each }));
  return [...blocks.slice(0, -1), ...more, ...blocks.slice(-1)];
}

function Amount({
  label: name,
  hint,
  value,
  by: step,
  range,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  by: number;
  range: { min: number; max: number };
  onChange: Dispatch<SetStateAction<number>>;
}) {
  return (
    <div role="group" aria-label={`${name}: ${value}`} className="grid gap-1.5">
      <p className="font-semibold">
        {name}
        {hint ? <span className="font-medium text-club-soft">, {hint}</span> : null}
      </p>
      <div className="flex items-center gap-2 justify-self-start rounded-full bg-club-fill p-1.5">
        <Step label={`${name}: ${step} menos`} sign="−" onClick={() => onChange((now) => within(now - step, range))} />
        <output className="min-w-[64px] text-center font-club-display text-[28px] font-bold leading-none">{value}</output>
        <Step label={`${name}: ${step} más`} sign="+" onClick={() => onChange((now) => within(now + step, range))} />
      </div>
    </div>
  );
}

/** One part of a class, with how each exercise is done. Also in the season of a group, where nothing is taken out. */
export function MadePart({
  part,
  look,
  level,
  onWithout,
}: {
  part: ClassPart;
  /** What it wears in the plan. Without an apparatus, nothing. */
  look: LeotardLook | null;
  level: ExerciseLevel;
  onWithout?: (id: string) => void;
}) {
  const { kind, apparatus, minutes, groups, coach, circuit, laps } = part;
  const items = (all: readonly ClassItem[]) => (
    <ul className="grid gap-1.5">
      {all.map((item) => (
        <li key={item.id}>
          <details className="rounded-[14px] bg-club-bg text-club-ink [--club-focus:var(--club-go)]">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2 font-semibold [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">{itemText(item, level)}</span>
              <ClubIcon name="siguiente" className="text-club-soft" />
            </summary>
            <div className="grid gap-3 px-3.5 pb-3.5 pt-1">
              <ExerciseCard exercise={by.get(item.id)!} />
              {onWithout ? (
                <ClubButton tone="soft" className="justify-self-start" onClick={() => onWithout(item.id)}>
                  No, este no
                </ClubButton>
              ) : null}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
  return (
    <li
      style={look ? groupVars(look) : undefined}
      className={cn(
        "relative isolate grid grid-cols-[minmax(0,1fr)] gap-2 overflow-clip rounded-[22px] p-4 [&>*:not(svg)]:relative",
        look ? "club-edge bg-group text-club-paper" : "bg-club-fill"
      )}
    >
      {look ? <Cloth look={look} /> : null}
      <h4 className="flex items-baseline gap-2.5 text-lg font-semibold">
        <span className="shrink-0 whitespace-nowrap font-club-display text-[26px] font-bold leading-none">
          {minutes}
          <span className="text-sm font-medium"> min</span>
        </span>
        {kindWord(kind)}
        {apparatus ? `, ${apparatusWord(apparatus).toLowerCase()}` : ""}
      </h4>
      {coach.length ? (
        <>
          <p>
            <b className="font-semibold">Contigo</b>
            {groups > 1 ? `, en ${groups} grupos que cambian cada ${minutes / groups} minutos` : circuit.length ? ", por turnos" : ""}
          </p>
          {items(coach)}
          {circuit.length ? (
            <p>
              <b className="font-semibold">{groups > 1 ? "Los demás" : "Mientras esperan"}</b>
              {laps > 1 ? `, ${laps} vueltas` : ""}
            </p>
          ) : null}
        </>
      ) : null}
      {circuit.length ? items(circuit) : null}
    </li>
  );
}
