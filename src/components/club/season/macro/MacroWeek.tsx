"use client";

import Link from "next/link";
import { useContext, useState } from "react";

import { cn } from "@/lib/utils";
import type { MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { mesoAim, microAim, preparations } from "@/modules/group-season/domain/macro/guide";
import { lengthOf, sessionsOf, sumsOf } from "@/modules/group-season/domain/macro/micro";
import { sportOf } from "@/modules/group-season/domain/macro/programme";
import { hoursText, MICRO_WORDS, namesText, notYetAt, PERIOD_WORDS } from "@/modules/group-season/domain/macro/words";
import { dayNumber, fullDay, spanText, weekdayOf } from "@/modules/group-season/domain/words-of-days";

import { ClubIcon } from "../../ClubIcon";
import { ClubButton } from "../../controls";
import { SeasonCountry } from "../words-of-country";
import { isLive, MICRO_TONE } from "./MacroChart";
import { SessionParts } from "./SessionParts";

/** One week, day by day: apparatus, elements and doses. */
export function MacroWeek({
  season,
  week,
  today,
  planOf,
  onWeek,
}: {
  season: MacroSeason;
  week: number;
  today: string;
  /** Where the plan of the class of that day is, if it is already in the timetable. */
  planOf: (date: string) => string | null;
  onWeek: (week: number) => void;
}) {
  const { weeks } = season;
  const country = useContext(SeasonCountry);
  const one = weeks[week]!;
  const { plan } = one;
  const sport = sportOf(plan.input.level);
  const sessions = sessionsOf(plan, one.n);
  const { elements, half, full } = sumsOf(plan.input.level, sessions);
  /** On a phone, one session at a time: the next one there is. */
  const [picked, setPicked] = useState<string | null>(null);
  const day = [picked, today].flatMap((date) => (date && sessions.find((session) => session.date >= date && (date !== picked || session.date === picked))) || [])[0]?.date ?? sessions[0]?.date;
  const next = (by: 1 | -1) => {
    let to = week + by;
    while (weeks[to] && !isLive(weeks[to]!)) to += by;
    return weeks[to] ? to : null;
  };
  const step = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={by === 1 ? "Microciclo siguiente" : "Microciclo anterior"}
      disabled={next(by) === null}
      onClick={() => onWeek(next(by)!)}
      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-ink text-club-bg disabled:opacity-40 print:hidden"
    >
      <ClubIcon name="anterior" className={by === 1 ? "rotate-90" : "-rotate-90"} />
    </button>
  );
  /** The day with most of them, and what that day has as its most. */
  const hardest = [...sessions].sort((a, b) => b.landings - a.landings)[0];
  const clean = sessions.reduce((sum, { blocks }) => sum + blocks.reduce((all, one) => all + (one.clean ?? 0), 0), 0);
  const facts: ReadonlyArray<readonly [string, string | number, string]> = [
    ["Volumen", elements, "elementos por gimnasta"],
    ["Intensidad", one.dates.length ? `${one.intensity} %` : "0 %", "según el período"],
    ["½ ejercicios", half, "por gimnasta"],
    ["Completos", full, clean ? `por gimnasta, ${clean} limpios` : "por gimnasta"],
    [sport === "gr" ? "Saltos" : "Recepciones", hardest?.landings ?? 0, `el día que más, de ${hardest?.limit ?? 0}`],
    ["Horas", hoursText(Math.round(sessions.reduce((sum, session) => sum + lengthOf(session), 0) / 15) / 4), one.dates.length === 1 ? "1 sesión" : `${one.dates.length} sesiones`],
  ];
  const unseen = [...new Set(sessions.flatMap(({ blocks }) => blocks.flatMap((block) => block.unseen)))];
  const short = one.meets.length && one.n !== plan.main ? notYetAt(plan, one.n, country) : null;
  const what = [...one.meets.map(({ name, date }) => `${name}, el ${fullDay(date)}`), ...one.controls];
  return (
    <section className="mt-9 print:mt-0 print:break-before-page">
      <h2 className="text-[26px] font-bold lg:text-[32px] print:hidden">El microciclo, sesión a sesión</h2>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] print:mt-0 print:grid-cols-1 items-center gap-3 sm:gap-4">
        {step(-1)}
        <div aria-live="polite" className="min-w-0">
          <h3 className="text-xl font-bold sm:text-2xl">
            Microciclo {one.n + 1}. {spanText(one.monday, one.sunday)}
          </h3>
          <p className="mt-1.5 leading-snug">
            {one.micro ? (
              <span className={cn("mr-2 inline-grid h-[26px] min-w-[30px] place-items-center rounded-[7px] px-1.5 text-sm font-bold", MICRO_TONE[one.micro])}>{one.micro}</span>
            ) : null}
            {one.micro ? `${MICRO_WORDS[one.micro]}. Período ${PERIOD_WORDS[one.period!].toLowerCase()}, mesociclo ${plan.mesos[one.meso!]!.name.toLowerCase()}` : one.off}
            {one.rest ? ". Vuelta de vacaciones" : ""}
          </p>
          {one.micro ? (
            <p className="mt-1 text-[15px] leading-snug text-club-soft">
              {mesoAim(plan.mesos[one.meso!]!.name, sport)}. Esta semana, {microAim(one.micro)}.
            </p>
          ) : null}
        </div>
        {step(1)}
      </div>
      {what.length ? <p className="mt-3 rounded-[14px] bg-[--step-1] px-4 py-2.5 font-semibold">{what.join(". ")}.{short ? <span className="mt-1 block font-normal">{short}</span> : null}</p> : null}
      {unseen.length ? (
        <p className="mt-3 max-w-[90ch] rounded-[14px] bg-club-fill px-4 py-2.5 print:p-0 print:text-xs">
          <b className="font-semibold">{half + full ? "Entran en el ejercicio solo de quien ya los tenga a 3:" : "Por confirmar, el plan los da a 3 y tú aún no los has marcado:"}</b>{" "}
          {namesText(unseen)}.{half + full ? " El plan los da por hechos y tú aún no los has marcado." : ""}
        </p>
      ) : null}
      <dl className="mt-4 grid grid-cols-2 print:mt-2 print:[zoom:0.7] gap-2 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6">
        {facts.map(([name, value, unit]) => (
          <div key={name} className="rounded-[14px] bg-club-fill px-3 py-2.5">
            <dt className="text-sm font-semibold">{name}</dt>
            <dd className="text-sm leading-tight text-club-soft">
              <b className="block font-club-display text-[25px] font-bold leading-tight text-club-ink tabular-nums">{value}</b>
              {unit}
            </dd>
          </div>
        ))}
      </dl>
      {one.period && sessions.length ? (
        <details className="mt-3 rounded-[14px] bg-club-fill px-4 py-1.5 print:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
            Qué se prepara en este período
            <ClubIcon name="siguiente" />
          </summary>
          <dl className="grid gap-x-8 gap-y-2.5 pb-2.5 md:grid-cols-2">
            {preparations(one.period, sport).map(([name, text]) => (
              <div key={name}>
                <dt className="font-semibold">{name}</dt>
                <dd className="text-club-soft">{text}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      {sessions.length > 1 ? (
        <div role="group" aria-label="Día" className="mt-4 flex flex-wrap gap-1.5 md:hidden print:hidden">
          {sessions.map(({ date }) => (
            <button
              key={date}
              type="button"
              aria-pressed={date === day}
              onClick={() => setPicked(date)}
              className="min-h-12 flex-1 rounded-[14px] bg-club-fill px-2.5 font-semibold first-letter:uppercase aria-pressed:bg-club-ink aria-pressed:text-club-bg"
            >
              <span className="sr-only">{fullDay(date)}</span>
              <span aria-hidden="true">
                {weekdayOf(date).slice(0, 3)} {dayNumber(date)}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {sessions.length ? (
        <ol aria-label="Sesiones" className={cn("mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 print:auto-cols-fr print:grid-flow-col print:grid-cols-none print:gap-1 print:mt-1 print:[zoom:0.56]", sessions.length === 4 ? "lg:grid-cols-4" : sessions.length > 2 && "lg:grid-cols-3")}>
          {sessions.map((session) => (
            <li
              key={session.date}
              className={cn(
                "grid content-start gap-3 rounded-[22px] border-[1.5px] border-club-line p-4 print:grid print:rounded-none print:border-0 print:border-l print:p-2",
                session.date !== day && "max-md:hidden"
              )}
            >
              <h4 className="text-[21px] font-bold leading-tight first-letter:uppercase">
                {weekdayOf(session.date)} <span className="font-semibold text-club-soft">{dayNumber(session.date)}</span>
              </h4>
              <SessionParts session={session} period={one.period} seen />
              {planOf(session.date) ? (
                <ClubButton asChild tone="soft" className="justify-self-start print:hidden">
                  <Link href={planOf(session.date)!}>
                    Su plan <span className="sr-only">del {fullDay(session.date)}</span>
                  </Link>
                </ClubButton>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 rounded-[22px] bg-club-fill p-5 text-lg">Esta semana no hay entrenamiento.</p>
      )}
    </section>
  );
}
