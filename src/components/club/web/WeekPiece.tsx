import type { Leotard as LeotardLook } from "@/lib/club-ui/design";

import { Cloth, groupVars } from "../Leotard";
import { webLook } from "./looks";
import { BASE1, BASE3, MINI } from "./pieces";

type Lesson = readonly [at: string, name: string, coach: string, look: LeotardLook];
const base1: Lesson = ["16:15", "Base 1", "Marta", BASE1];
const base3: Lesson = ["17:30", "Base 3", "Marta", BASE3];
const mini: Lesson = ["17:45", "Rítmica mini", "Nerea", MINI];
const boys: Lesson = ["16:30", "Masculina base", "Iván", webLook("cielo", "band")];
const level5: Lesson = ["19:15", "Nivel 5", "Iván", webLook("granate", "gems")];
const WEEK: readonly (readonly [string, readonly Lesson[]])[] = [
  ["Lunes", [base1, base3, level5]],
  ["Martes", [boys, mini]],
  ["Miércoles", [base1, base3, level5]],
  ["Jueves", [boys, mini]],
  ["Viernes", [base3, level5]],
];

/** The timetable of an invented club: days across on a computer, one under another on a phone. */
export function WeekPiece() {
  return (
    <ol className="grid gap-x-3 gap-y-5 lg:grid-cols-5">
      {WEEK.map(([day, lessons]) => (
        <li key={day}>
          <h3 className="text-lg font-bold">{day}</h3>
          <ul className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-1">
            {lessons.map(([at, name, coach, look]) => (
              <li
                key={name}
                style={groupVars(look)}
                className="club-edge relative isolate min-h-[84px] overflow-clip rounded-2xl bg-group px-3.5 py-2.5 leading-tight text-club-paper"
              >
                <Cloth look={look} />
                <b className="relative block font-club-display text-lg font-bold leading-tight">{name}</b>
                <span className="relative text-[15px]">
                  {at}, {coach}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
