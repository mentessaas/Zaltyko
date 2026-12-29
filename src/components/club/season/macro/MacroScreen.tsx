"use client";

import Link from "next/link";
import { useMemo, useState, type RefObject } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { isOurs, MAIN_NAME, weekAt, type MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { FIG_MANUAL, figClassAt } from "@/modules/group-season/domain/macro/fig-classes";
import { dScore, rateOf, type Track } from "@/modules/group-season/domain/macro/macro";
import { sessionsOf, sumsOf } from "@/modules/group-season/domain/macro/micro";
import { appsOf, sportOf, type Level, type Sport } from "@/modules/group-season/domain/macro/programme";
import { MEXICO_DOCUMENT } from "@/modules/group-season/domain/macro/programme-mexico";
import { allApps, decimal, hoursText, judged, macroHeadline, macroNotes, SPORT_WORDS } from "@/modules/group-season/domain/macro/words";
import { dayText, weekdayOf } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../../controls";
import { Cloth, groupVars } from "../../Leotard";
import { SeasonSources, type Source } from "../SeasonSources";
import { isLive, MacroChart, MacroLegend, Mark } from "./MacroChart";
import { MacroPhysical } from "./MacroPhysical";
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
  onAsk,
  docsHref,
}: {
  season: MacroSeason;
  look: LeotardLook;
  /** Who they are and when they train, in one line. */
  about: string;
  today: string;
  titleRef: RefObject<HTMLHeadingElement>;
  planOf: (date: string) => string | null;
  /** What they take to the competition. Only women's has it. */
  routinesHref?: string;
  /** Missing for who cannot change it now. */
  onChange?: () => void;
  changeLabel: string;
  onMark?: (track: Track, mark: number) => void;
  onPick?: (track: Track, fig: string) => void;
  onAsk?: (id: string, on: boolean, name: string) => void;
  /** What the federation of the club publishes. */
  docsHref?: string;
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

  const sport = sportOf(level);
  const scores = appsOf(level).map((app) => dScore(plan, app));
  const bonus = scores.reduce((sum, one) => sum + one.bonus, 0);
  const fixed = scores.every(({ points }) => points !== null);
  const facts: ReadonlyArray<readonly [string, string, string]> = [
    ["Competición principal", dayText(main.date), main.name === MAIN_NAME ? weekdayOf(main.date) : main.name],
    sport === "gr"
      ? ["Dificultad corporal", decimal(dScore(plan, "DB").points!), "en cada ejercicio, con lo que llega a tiempo"]
      : level.own
        ? ["Vuestra lista", String(judged(plan).length), `elementos, en ${allApps(plan).replace(/^de /, "")}`]
        : [
          "Nota D que se prepara",
          fixed ? decimal(scores.reduce((sum, one) => sum + one.points!, 0)) : sport === "gam" ? `${decimal(scores.reduce((sum, one) => sum + (one.points ?? 0), 0))} + salto` : "RC + VD",
          fixed || sport === "gam" ? (bonus ? `y hasta ${decimal(bonus)} de bonificación` : `suma ${allApps(plan)}`) : "según los elementos que elijas",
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
          {level.own ? (isOurs(sport, season.answers.own!, season.answers.asks) ? "Con la lista de Zaltyko, sin cambiar todavía." : "Con la lista de vuestro club.") : `${level.by === "fmg" ? MEXICO_DOCUMENT.text : DOCUMENT[sport]}, página ${level.page}.`}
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
          {routinesHref ? (
            <ClubButton asChild tone={onChange ? "ghost" : "onGroup"}>
              <Link href={routinesHref}>Los ejercicios</Link>
            </ClubButton>
          ) : null}
          <ClubButton tone="ghost" onClick={() => window.print()}>
            Imprimir o guardar en PDF
          </ClubButton>
        </div>
      </section>
      {notes.map((note) => (
        <p key={note} className="mt-3 max-w-[90ch] rounded-[18px] bg-club-fill p-4 font-medium print:mt-1.5 print:max-w-none print:rounded-lg print:p-2 print:text-xs">
          {note}
        </p>
      ))}

      <section className="mt-9 print:mt-3 print:[zoom:0.87]">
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
        <MacroLegend sport={sport} />
      </section>

      <MacroWeek season={season} week={week} today={today} planOf={planOf} onWeek={setChosen} />
      <MacroPhysical season={season} />
      <MacroProgramme season={season} now={now} onMark={onMark} onPick={onPick} onAsk={onAsk} docsHref={docsHref} />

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

      <SeasonSources ours={<Ours rate={rateOf(plan.stage)} sport={sport} own={Boolean(level.own)} />} sources={[...sourcesOf(level), ...PHYSICAL_SOURCES]} />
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

const DOCUMENT: Record<Sport, string> = {
  gaf: `Programa técnico de ${SPORT_WORDS.gaf} de la RFEG 2027`,
  gam: `Programa técnico de ${SPORT_WORDS.gam} de la RFEG 2027`,
  gr: `Exigencias técnicas de ${SPORT_WORDS.gr} de la RFEG 2027`,
};
const PERIODS: Source = [
  "Períodos, mesociclos y tipos de microciclo.",
  "El preparatorio general, del 60 al 70 % en quien empieza.",
  "Cano y Moreira, 2014",
  "https://efdeportes.com/efd189/guia-para-la-planificacion-del-entrenamiento.htm",
];
/** What the physical part of the three sports comes from. */
const PHYSICAL_SOURCES: readonly Source[] = [
  ["Series, repeticiones y descanso, según los años de entrenamiento.", "Para fuerza y para potencia, en menores.", "NSCA, 2009, páginas 13 y 14", "https://www.nsca.com/globalassets/about/position-statements/position_stand_youth_resistance_training---2009.pdf#page=13"],
  ["Cuánta fuerza general y cuánta especial en cada período.", "Es la opinión de un entrenador: no hay una tabla oficial.", "Dave Tilley", "https://shiftmovementscience.com/ultimategymnasticsstrengthguide/"],
  ["Más general cuanto menos llevan entrenando.", "", "Norma federal rusa de gimnasia artística, orden 1136 de 2025", "http://publication.pravo.gov.ru/document/0001202602030002"],
  ["Tres semanas que suben y una suave. Cerca del día, menos series, y ninguna el día de antes.", "", "Gymnastics BC, 2020, páginas 44 a 47", "https://www.gymbc.org/media/lipd1gyc/strength-and-conditioning-manual-2020.pdf#page=44"],
  ["Estirar 3 × 30 s, tres días a la semana.", "Gimnastas de 8 a 10 años.", "Donti y otros, 2021", "https://doi.org/10.5114/biolsport.2021.101127"],
  ["Nada de estiramientos largos justo antes de saltar.", "Gimnastas de rítmica de élite.", "Di Cagno y otros, 2010", "https://doi.org/10.1519/JSC.0b013e3181e34811"],
];
const SOURCES: Record<Sport, readonly Source[]> = {
  gaf: [
    ["Requisitos, alturas, valores y penalizaciones.", "", "RFEG, programa técnico 2027, páginas 3 a 14", "https://rfegimnasia.es/wp-content/uploads/2026/11/GAF_PROGRAMA-TECNICO_2027-14oct.pdf#page=4"],
    PERIODS,
    ["Física, técnica y artística por período, intensidad y ejercicios completos.", "Gimnastas de 11 y 12 años.", "Nanu y Savu, 2015", "https://gymnasium.ub.ro/journal/article/download/93/87/173"],
    ["Bajar a la mitad los elementos antes de competir.", "Equipo brasileño de 11 años.", "Freitas y otros, 2023", "https://revistas.usp.br/rbefe/pt_BR/article/download/215338/201688"],
    ["Escala de 0 a 4, no pasar de elemento sin un 3, y las pruebas físicas.", "", "FIG, programa por edades, páginas 87 a 111", "https://www.gymnastics.sport/site/pages/education/agegroup-wag-manual-e.pdf#page=92"],
    ["De elementos a enlaces, medios y completos.", "", "Sands, 2022", "https://gymnasticscoaching.com/wp-content/uploads/2022/11/peaking-and-tapering.pdf"],
  ],
  gam: [
    ["Secciones, alturas, valores, bonificaciones y penalizaciones.", "", "RFEG, programa técnico 2027, páginas 2 a 32", "https://rfegimnasia.es/wp-content/uploads/2026/11/GAM_PROGRAMA-TECNICO-NIVELES_2027.pdf#page=3"],
    PERIODS,
    ["Escala de 0 a 4, no pasar de elemento sin un 3, y las pruebas físicas.", "", "FIG, programa por edades, páginas 85 a 93", "https://www.gymnastics.sport/site/pages/education/agegroup-mag-manual-e.pdf#page=91"],
    ["De elementos a enlaces, medios y completos.", "", "Sands, 2022", "https://gymnasticscoaching.com/wp-content/uploads/2022/11/peaking-and-tapering.pdf"],
    ["Muñecas, y revisar las calleras cada tres a seis meses.", "La muñeca duele sobre todo de los 10 a los 16 años.", "Hart y otros, 2024", "https://doi.org/10.1016/j.jposna.2024.100016"],
  ],
  gr: [
    ["Dificultades, riesgos, intercambios y colaboraciones de cada categoría.", "", "RFEG, exigencias técnicas 2027", "https://rfegimnasia.es/reglamentos/"],
    PERIODS,
    ["Del montaje a las partes, las mitades y los enteros; solo cuentan los limpios, con 5 fallos y luego con 3.", "Conjunto nacional de Brasil, de 15 a 25 años.", "Laffranchi, 2005", "https://cifi2d.fade.up.pt/files/barbara-laffranchi.pdf"],
    ["Partes de cuatro a siete elementos.", "Conjunto nacional de Portugal.", "Monteiro, 2000", "https://repositorio-aberto.up.pt/bitstream/10216/9941/3/3390_TM_01_P.pdf"],
    ["Escala de 0 a 4, no pasar de elemento sin un 3, la barra y las pruebas físicas.", "", "FIG, programa por edades, páginas 40 a 72", "https://www.gymnastics.sport/site/pages/education/agegroup-rg-manual-e.pdf#page=47"],
    ["Grupos técnicos de cada aparato, riesgos y pasos de danza.", "", "FIG, Código de Puntuación 2025–2028", "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20RG%20Code%20of%20Points%202025-2028%20-%20valid%20from%201st%20April%202025.pdf#page=29"],
  ],
};

/** The first one of each sport is the programme of its level: the Spanish one, the Mexican one, or the guide of the FIG, when the club has written it. */
const sourcesOf = (level: Level): readonly Source[] => {
  const [programme, ...rest] = SOURCES[sportOf(level)];
  if (level.own) {
    const { id, page } = figClassAt(sportOf(level), level.stage ?? 0, level.group);
    return [["La lista con la que empieza el nivel: lo que pide una clase parecida, y en qué orden se aprende.", "Es para cualquier país. Lo que pide vuestro nivel está en vuestro reglamento.", `FIG, programa por edades, clase ${id}, página ${page}`, `${FIG_MANUAL[sportOf(level)]}#page=${page}`], ...rest];
  }
  return [level.by === "fmg" ? ([programme![0], "La copia es de la asociación de Ciudad de México.", MEXICO_DOCUMENT.text, MEXICO_DOCUMENT.href] as const) : programme!, ...rest];
};

/** What no document gives. It is said first, because it is where her eye is needed. */
function Ours({ rate, sport, own }: { rate: number; sport: Sport; own: boolean }) {
  const shared = (
    <>
      {own ? <li>Qué elementos trae la lista de cada nivel, y a qué clase de la FIG se parece.</li> : null}
      <li>Los ejercicios de preparación física, los segundos de los que se aguantan y en qué grupo de la tabla de series pone Zaltyko a cada nivel.</li>
      <li>Cuántos elementos nuevos a la vez, y qué va antes de cada uno.</li>
    </>
  );
  if (sport === "gr") {
    return (
      <ul className="mt-2 grid gap-2">
        <li>Los elementos que propone: son un punto de partida para que elijas los de tu grupo.</li>
        <li>Cuánto se tarda en cada uno: 4 semanas si vale 0,10; 8, si vale 0,20; 13, hasta 0,40; y 20, de ahí para arriba.</li>
        <li>Los saltos: al día, cuatro por cada año de quien menos tiene, a los dos lados y contando ejercicios y diagonales. No hay un número oficial; los saltitos de tobillo no cuentan.</li>
        <li>Cuántos ejercicios enteros en cada clase, y los minutos de cada parte: lo publicado es de equipos nacionales, y aquí va mucho más suave.</li>
        {shared}
      </ul>
    );
  }
  return (
    <ul className="mt-2 grid gap-2">
      <li>Cuánto se tarda en cada elemento desde cero: 4, 8, 13 o 20 semanas, según cuál. Una voltereta, 4; el kippe, 20.</li>
      <li>El volumen: hasta {rate} elementos por hora de aparato en este nivel, y menos si son muchos en el grupo.</li>
      <li>Las recepciones: al día, cuatro por cada año de quien menos tiene, contando cajón y ejercicios; a la semana, un tercio más que la que más tuvo de las tres anteriores. Un elemento nuevo con recepción, nunca dos días seguidos.</li>
      <li>Tras diez días sin clase, las dos primeras sesiones de cada aparato van sin mortales ni ejercicios completos. Lo que tiene recepción solo entra en el ejercicio si se ha entrenado esa semana.</li>
      {sport === "gam" ? <li>Qué aparatos van cada día: ningún documento lo dice. Zaltyko separa, si puede, los que son de caer, de apoyarse y de colgarse.</li> : <li>Sin microciclos de choque {own ? "en los niveles que empiezan" : "en Base 1, 2 y 3"}.</li>}
      {shared}
    </ul>
  );
}
