"use client";

import Link from "next/link";

import { dayNumber, LOAD_WORDS, nameOf, PLACE_WORDS, spanText, upper, weekdayOf, weekWords } from "@/modules/group-season/domain/words";
import { placeOf, type Place, type Season, type SeasonClass, type SeasonRequest, type SeasonWeek as Week } from "@/modules/group-season/domain/season";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { PlaceIcon } from "./PlaceIcon";

const Line = ({ place, children }: { place: Place; children: string }) => (
  <li className="flex items-center gap-2.5 font-semibold leading-snug">
    <PlaceIcon place={place} />
    <span className="min-w-0">{children}</span>
  </li>
);

/** What is done in one class: also in the plan of that class. */
export function DayThings({ one, week }: { one: SeasonClass; week: Week }) {
  const { goals, own, routine, rehearsal, show } = one;
  const things = (
    <>
      {goals.map((id) => (
        <Line key={id} place={placeOf(id)}>{nameOf(id)}</Line>
      ))}
      {own ? <Line place={own.place}>{own.card ? upper(own.text) : `${upper(own.text)} (lo pones tú)`}</Line> : null}
    </>
  );
  const some = goals.length > 0 || own;
  if (show) {
    return (
      <>
        <p className="text-club-soft">Cada una enseña lo que le sale. Por ejemplo:</p>
        <ul className="grid gap-2">{show.map((id) => <Line key={id} place={placeOf(id)}>{nameOf(id)}</Line>)}</ul>
      </>
    );
  }
  if (week.choose) {
    return (
      <>
        <p className="text-club-soft">{week.play === "repetir" ? "Pueden elegir entre:" : "Lo que eligieron, de esto:"}</p>
        <ul className="grid gap-2">{week.choose.map((id) => <Line key={id} place={placeOf(id)}>{nameOf(id)}</Line>)}</ul>
      </>
    );
  }
  if (routine) {
    return (
      <>
        <p className="text-club-soft">{rehearsal ? "Como si fuera el día:" : week.stage === "partes" ? "Unir:" : "Ejercicios:"}</p>
        <ul className="grid gap-2">
          {routine.flatMap(({ place, join }) =>
            join.length
              ? join.map((text) => <Line key={text} place={place}>{upper(text)}</Line>)
              : [<Line key={place} place={place}>{week.stage === "partes" ? `${PLACE_WORDS[place]}, lo que ya sale` : `${PLACE_WORDS[place]}, entero`}</Line>]
          )}
        </ul>
        {some ? (
          <>
            <p className="text-club-soft">Y aparte:</p>
            <ul className="grid gap-2">{things}</ul>
          </>
        ) : null}
      </>
    );
  }
  if (some) return <ul className="grid gap-2">{things}</ul>;
  return <p className="text-club-soft">{week.over ? "Lo que se hizo está en el plan de la clase." : week.stage === "descanso" ? "Juegos, circuitos y lo que ellas elijan." : "Nada previsto."}</p>;
}

/** The week that she is looking at, still on the cloth, with the way to the one before and the next one. */
export function WeekPanel({ request, season, week, onWeek }: { request: SeasonRequest; season: Season; week: number; onWeek: (week: number) => void }) {
  const one = season.weeks[week]!;
  const { title, text } = weekWords(one, request, season);
  const step = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={by === 1 ? "Semana siguiente" : "Semana anterior"}
      disabled={!season.weeks[week + by]}
      onClick={() => onWeek(week + by)}
      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-paper text-club-paper-ink disabled:opacity-40"
    >
      <ClubIcon name="anterior" className={by === 1 ? "rotate-90" : "-rotate-90"} />
    </button>
  );
  return (
    <section aria-label="La semana" className="relative mt-4 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-[22px] bg-[#0a062040] p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-5">
      <div aria-live="polite" className="col-span-3 min-w-0 sm:order-2 sm:col-span-1">
        <p>
          {spanText(one.monday, one.sunday)}
          {one.off || one.play || one.over ? "" : ` · ${LOAD_WORDS[one.load]}`}
        </p>
        <h2 className="mt-0.5 text-[26px] font-bold leading-tight">{title}</h2>
        <p className="mt-1 max-w-[60ch]">{text}</p>
      </div>
      <span className="col-start-2 sm:order-1 sm:col-start-auto">{step(-1)}</span>
      <span className="sm:order-3">{step(1)}</span>
    </section>
  );
}

/** Its classes, one by one. */
export function WeekDays({
  week,
  planOf,
  onClass,
}: {
  week: Week;
  /** Where the plan of the class of that day is, if it is already in the timetable. */
  planOf: (date: string) => string | null;
  onClass: (index: number) => void;
}) {
  if (!week.classes.length) return null;
  return (
    <ul aria-label="Clases de la semana" className="mt-3 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
      {week.classes.map((one, index) => {
        const plan = planOf(one.date);
        const day = `${weekdayOf(one.date)} ${dayNumber(one.date)}`;
        return (
          <li key={one.date} className="grid content-start gap-3 rounded-[22px] bg-club-fill p-4 sm:p-5">
            <h3 className="text-[21px] font-bold leading-tight">
              {upper(weekdayOf(one.date))} <span className="font-semibold text-club-soft">{dayNumber(one.date)}</span>
            </h3>
            <DayThings one={one} week={week} />
            {one.goals.length || plan ? (
              <div className="flex flex-wrap gap-2">
                {one.goals.length ? (
                  <ClubButton onClick={() => onClass(index)}>
                    Ver la clase <span className="sr-only">del {day}</span>
                  </ClubButton>
                ) : null}
                {plan ? (
                  <ClubButton asChild tone="soft" className="bg-club-bg">
                    <Link href={plan}>
                      Su plan <span className="sr-only">del {day}</span>
                    </Link>
                  </ClubButton>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
