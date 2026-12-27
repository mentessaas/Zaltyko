import type { ExerciseLevel } from "@/modules/class-builder/domain/exercises";
import { BLOCK_CONTENT_MAX, type PlanApparatus } from "@/modules/session-plans/domain/session-plan";

import type { SeasonAnswers } from "./answers";
import { buildSeason, dayOf, LEVEL, minutesOf, type Place, type SeasonClass, type SeasonWeek } from "./season";
import { listed, lower, nameOf, upper, weekWords } from "./words";

const APPARATUS: Record<Place, PlanApparatus> = { suelo: "floor", barra: "beam", paralelas: "uneven_bars", salto: "vault" };

/** What the season of the group has for that day: «Prepárame la clase» opens with it chosen, and she can change it. */
export interface BuilderSeason {
  level: ExerciseLevel;
  goals: readonly string[];
  /** Why, in one sentence. */
  said: string;
  /** What is done besides the exercises of the library: the routine, or what she has to put herself. */
  extra: ReadonlyArray<{ apparatus: PlanApparatus; content: string }>;
}

export interface ClassDay {
  /** What that week is for. */
  title: string;
  text: string;
  week: SeasonWeek;
  one: SeasonClass;
  /** How long the class works: in an easy week the rest is for play. */
  minutes: number;
  /** Missing when the day has nothing of the library to prepare: they choose, or they show it. */
  builder: BuilderSeason | null;
}

/** The plan of a class asks its season what the day is for. Null when the season has nothing to say of it. */
export function classDay(answers: SeasonAnswers, date: string, classMinutes: number): ClassDay | null {
  const season = buildSeason(answers);
  const day = dayOf(season, date);
  if (!day || day.week.stage === "descanso") return null;
  const { week, one } = day;
  const minutes = minutesOf(classMinutes, week.load);
  const extra = [
    ...(one.routine ?? []).map(({ place, join }) => ({
      apparatus: APPARATUS[place],
      content: `${join.length ? `Unir: ${join.join("; ")}` : week.stage === "partes" ? "Lo del ejercicio que ya sale, suelto" : one.rehearsal ? "El ejercicio entero, como si fuera el día" : "El ejercicio entero, una vez cada una"}.`.slice(0, BLOCK_CONTENT_MAX),
    })),
    ...(one.own ? [{ apparatus: APPARATUS[one.own.place], content: `${upper(one.own.text)}.${one.own.note ? ` ${upper(one.own.note)}.` : ""}` }] : []),
  ];
  const shorter = minutes < classMinutes ? ` Son ${minutes} de los ${classMinutes} minutos: el resto, para jugar.` : "";
  return {
    ...weekWords(week, answers, season),
    week,
    one,
    minutes,
    builder: one.goals.length ? { level: LEVEL[answers.who], goals: one.goals, said: `En la temporada toca: ${listed(one.goals.map((id) => lower(nameOf(id))))}. Cámbialo si hoy no va.${shorter}`, extra } : null,
  };
}
