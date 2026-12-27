import type { ExerciseLevel } from "@/modules/class-builder/domain/exercises";

import { competes, type SeasonAnswers } from "./answers";
import { macroDay, type MacroDay } from "./macro/day";
import { buildSeason, dayOf, LEVEL, minutesOf, type SeasonClass, type SeasonWeek } from "./season";
import { listed, lower, nameOf, weekWords } from "./words";

/** What the season of the group has for that day: «Prepárame la clase» opens with it chosen, and she can change it. */
export interface BuilderSeason {
  level: ExerciseLevel;
  goals: readonly string[];
  /** Why, in one sentence. */
  said: string;
}

/** A day of who does not compete. */
export interface PlayDay {
  kind: "play";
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
export type ClassDay = PlayDay | MacroDay;

/** The plan of a class asks its season what the day is for. Null when the season has nothing to say of it. */
export function classDay(answers: SeasonAnswers, date: string, classMinutes: number): ClassDay | null {
  if (competes(answers)) return macroDay(answers, date, classMinutes);
  const season = buildSeason(answers);
  const day = dayOf(season, date);
  if (!day) return null;
  const { week, one } = day;
  const minutes = minutesOf(classMinutes, week.load);
  const shorter = minutes < classMinutes ? ` Son ${minutes} de los ${classMinutes} minutos: el resto, para jugar.` : "";
  return {
    kind: "play",
    ...weekWords(week, answers, season),
    week,
    one,
    minutes,
    builder: one.goals.length
      ? { level: LEVEL[answers.who], goals: one.goals, said: `En la temporada toca: ${listed(one.goals.map((id) => lower(nameOf(id))))}. Cámbialo si hoy no va.${shorter}` }
      : null,
  };
}
