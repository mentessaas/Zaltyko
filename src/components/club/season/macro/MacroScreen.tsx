"use client";

import Link from "next/link";
import { useMemo, useState, type RefObject } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { weekAt, type MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { dScore, rateOf, type Track } from "@/modules/group-season/domain/macro/macro";
import { sessionsOf, sumsOf } from "@/modules/group-season/domain/macro/micro";
import { APPS } from "@/modules/group-season/domain/macro/programme";
import { decimal, hoursText, judged, macroHeadline, macroNotes } from "@/modules/group-season/domain/macro/words";
import { dayText } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../../controls";
import { Cloth, groupVars } from "../../Leotard";
import { SeasonSources, type Source } from "../SeasonSources";
import { isLive, MacroChart, MacroLegend, Mark } from "./MacroChart";
import { MacroProgramme } from "./MacroProgramme";
import { MacroWeek } from "./MacroWeek";

/** The macrocycle of a group that competes: the plan of the year, each week by sessions, and what its programme asks for. */
export function MacroScreen({
  season,
  look,
  about,
  today,
  titleRef,
  planOf,
  routinesHref,
  onChange,
  changeLabel,
  onMark,
  onPick,
}: {
  season: MacroSeason;
  look: LeotardLook;
  /** Who they are and when they train, in one line. */
  about: string;
  today: string;
  titleRef: RefObject<HTMLHeadingElement>;
  planOf: (date: string) => string | null;
  /** What they take to the competition. */
  routinesHref: string;
  /** Missing for who cannot change it now. */
  onChange?: () => void;
  changeLabel: string;
  onMark?: (track: Track, mark: number) => void;
  onPick?: (track: Track, fig: string) => void;
}) {
  const { plan, weeks } = season;
  const { level, meets } = plan.input;
  const main = meets.find(({ kind }) => kind === "principal")!;
  const volumes = useMemo(() => weeks.map(({ n, plan: then }) => sumsOf(then.input.level, sessionsOf(then, n)).elements), [weeks]);
  const now = weekAt(season, today);
  // On a Sunday, the classes that are coming are the ones of the week after.
  const next = weeks.findIndex(({ dates, meets: of }) => [...dates, ...of.map(({ date }) => date)].some((date) => date >= today));
  const [chosen, setChosen] = useState<number | null>(null);
  const week = Math.min(chosen ?? (next < 0 ? weeks.findLastIndex(isLive) : next), weeks.length - 1);

  const scores = APPS.map((app) => dScore(plan, app));
  const bonus = scores.reduce((sum, one) => sum + one.bonus, 0);
  const fixed = scores.every(({ points }) => points !== null);
  const facts: ReadonlyArray<readonly [string, string, string]> = [
    ["Competición principal", dayText(main.date), main.name],
    [
      "Nota D que se prepara",
      fixed ? decimal(scores.reduce((sum, one) => sum + one.points!, 0)) : "RC + VD",
      fixed ? (bonus ? `y hasta ${decimal(bonus)} de bonificación` : "suma de los cuatro aparatos") : "según los elementos que elijas",
    ],
    ["Carga", `${hoursText(plan.hours)} h`, `por semana, ${weeks.filter(isLive).length} microciclos`],
  ];
  const spots = weeks.flatMap((one) => [
    ...one.meets.map(({ name, date, kind }) => ({ n: one.n, kind, when: dayText(date), name, what: kind === "principal" ? "Objetivo del macrociclo" : "Ejercicio completo con jueces" })),
    ...(one.controls.length ? [{ n: one.n, kind: "test" as const, when: `Semana del ${dayText(one.monday)}`, name: one.controls.join(" y ").replace(" y Tests", " y tests"), what: controlText(one.controls, judged(plan).length) }] : []),
  ]);
  const notes = macroNotes(season);

  return (
    <div style={groupVars(look)} className="club-scale">
      {/* On paper it is wide, as it is always drawn. */}
      <style>{"@page { size: A4 landscape; margin: 9mm }"}</style>
      <section className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7 lg:rounded-[30px] lg:p-10 print:rounded-none print:bg-transparent print:p-0 print:text-black">
        <div className="print:hidden">
          <Cloth look={look} />
        </div>
        <h1 ref={titleRef} tabIndex={-1} className="relative max-w-[22ch] text-balance break-words text-[clamp(33px,5vw,60px)] font-bold leading-none outline-none print:max-w-none print:text-3xl">
          {macroHeadline(season, today)}
        </h1>
        <p className="relative mt-3 text-lg print:text-sm">{about}</p>
        <p className="relative print:text-sm">
          Programa técnico de artística femenina de la RFEG 2027, página {level.page}.
        </p>
        <dl className="relative mt-6 grid gap-x-7 gap-y-4 sm:grid-cols-3 print:mt-3 print:grid-cols-3">
          {facts.map(([name, value, unit]) => (
            <div key={name} className="border-t-[3px] border-[var(--group-light)] pt-2">
              <dt className="font-semibold">{name}</dt>
              <dd>
                <b className="block font-club-display text-[30px] font-bold leading-tight tabular-nums print:text-xl">{value}</b>
                {unit}
              </dd>
            </div>
          ))}
        </dl>
        <div className="relative mt-6 flex flex-wrap gap-2 print:hidden">
          {onChange ? (
            <ClubButton tone="onGroup" onClick={onChange}>
              {changeLabel}
            </ClubButton>
          ) : null}
          <ClubButton asChild tone={onChange ? "ghost" : "onGroup"}>
            <Link href={routinesHref}>Los ejercicios</Link>
          </ClubButton>
          <ClubButton tone="ghost" onClick={() => window.print()}>
            Imprimir o guardar en PDF
          </ClubButton>
        </div>
      </section>
      {notes.map((note) => (
        <p key={note} className="mt-3 max-w-[90ch] rounded-[18px] bg-club-fill p-4 font-medium">
          {note}
        </p>
      ))}

      <section className="mt-9 print:mt-4">
        <h2 className="text-[26px] font-bold lg:text-[32px]">Plan gráfico</h2>
        <p className="mb-4 mt-2 max-w-[76ch] print:hidden">Se cuenta hacia atrás desde la competición principal. Toca un microciclo para ver sus sesiones.</p>
        <MacroChart
          season={season}
          volumes={volumes}
          week={week}
          today={today}
          onWeek={(to, focus) => {
            setChosen(to);
            if (focus) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-week="${to}"]`)?.focus());
          }}
        />
        <MacroLegend />
      </section>

      <MacroWeek season={season} week={week} today={today} planOf={planOf} onWeek={setChosen} />
      <MacroProgramme season={season} now={now} onMark={onMark} onPick={onPick} />

      <section className="mt-9 print:break-inside-avoid print:[zoom:0.8]">
        <h2 className="text-[26px] font-bold lg:text-[32px]">Controles y competiciones</h2>
        <ol className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-4">
          {spots.map(({ n, kind, when, name, what }) => (
            <li key={`${n} ${name}`} className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-2.5 leading-snug">
              <span className="grid h-6 place-items-center text-[--step-4]">
                <Mark kind={kind} />
              </span>
              <p>
                <b className="block font-semibold">{when}</b>
                {name}
                <span className="block text-[15px] text-club-soft">{what}</span>
              </p>
            </li>
          ))}
        </ol>
      </section>

      <SeasonSources ours={<Ours rate={rateOf(plan.rank)} />} sources={SOURCES} />
    </div>
  );
}

const controlText = (controls: readonly string[], reqs: number) =>
  [
    ...(controls.includes("Control técnico") ? [`${reqs === 1 ? "1 requisito" : `${reqs} requisitos`}, de 0 a 4`] : []),
    ...(controls.includes("Tests físicos") ? ["fuerza, potencia y flexibilidad, de 1 a 10"] : []),
  ]
    .join("; ")
    .replace(/^f/, "F");

const SOURCES: readonly Source[] = [
  ["Requisitos, alturas, valores y penalizaciones.", "", "RFEG, programa técnico 2027, páginas 3 a 14", "https://rfegimnasia.es/wp-content/uploads/2026/11/GAF_PROGRAMA-TECNICO_2027-14oct.pdf#page=4"],
  ["Períodos, mesociclos y tipos de microciclo.", "El preparatorio general, del 60 al 70 % en quien empieza.", "Cano y Moreira, 2014", "https://efdeportes.com/efd189/guia-para-la-planificacion-del-entrenamiento.htm"],
  ["Física, técnica y artística por período, intensidad y ejercicios completos.", "Gimnastas de 11 y 12 años.", "Nanu y Savu, 2015", "https://gymnasium.ub.ro/journal/article/download/93/87/173"],
  ["Bajar a la mitad los elementos antes de competir.", "Equipo brasileño de 11 años.", "Freitas y otros, 2023", "https://revistas.usp.br/rbefe/pt_BR/article/download/215338/201688"],
  ["Escala de 0 a 4, no pasar de elemento sin un 3, y las pruebas físicas.", "", "FIG, programa por edades, páginas 87 a 111", "https://www.gymnastics.sport/site/pages/education/agegroup-wag-manual-e.pdf#page=92"],
  ["De elementos a enlaces, medios y completos.", "", "Sands, 2022", "https://gymnasticscoaching.com/wp-content/uploads/2022/11/peaking-and-tapering.pdf"],
];

/** What no document gives. It is said first, because it is where her eye is needed. */
function Ours({ rate }: { rate: number }) {
  return (
    <ul className="mt-2 grid gap-2">
      <li>Cuánto se tarda en cada elemento desde cero: 4, 8, 13 o 20 semanas, según cuál. Una voltereta, 4; el kippe o el mortal, 20.</li>
      <li>El volumen: hasta {rate} elementos por hora de aparato en este nivel, y menos si son muchas. El plan rumano pasa de 170 con 11 y 12 años.</li>
      <li>Las recepciones: al día, cuatro por cada año de la más pequeña, contando cajón y ejercicios; a la semana, un tercio más que la que más tuvo de las tres anteriores. Un elemento nuevo con recepción, nunca dos días seguidos.</li>
      <li>Tras diez días sin clase, las dos primeras sesiones de cada aparato van sin mortales ni ejercicios completos. Lo que tiene recepción solo entra en el ejercicio si se ha entrenado esa semana.</li>
      <li>Cuántos elementos nuevos a la vez, y qué elemento va antes de cada uno: sale de cómo crece el propio programa.</li>
      <li>Sin microciclos de choque en Base 1, 2 y 3.</li>
      <li>Series, repeticiones y preparación física: no hemos encontrado un documento que las dé para un club.</li>
    </ul>
  );
}
