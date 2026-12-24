"use client";

import { useState } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { Segmented } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { webLook } from "./looks";
import { BASE1, BASE3, MINI } from "./pieces";

interface Lesson {
  at: string;
  name: string;
  coach: string;
  look: LeotardLook;
}
const base1: Lesson = { at: "16:15", name: "Base 1", coach: "Marta", look: BASE1 };
const base3: Lesson = { at: "17:30", name: "Base 3", coach: "Marta", look: BASE3 };
const mini: Lesson = { at: "17:45", name: "Rítmica mini", coach: "Nerea", look: MINI };
const boys: Lesson = { at: "16:30", name: "Masculina base", coach: "Iván", look: webLook("cielo", "band") };
const level5: Lesson = { at: "19:15", name: "Nivel 5", coach: "Iván", look: webLook("granate", "gems") };
const WEEK: readonly (readonly [string, readonly Lesson[]])[] = [
  ["Lunes", [base1, base3, level5]],
  ["Martes", [boys, mini]],
  ["Miércoles", [base1, base3, level5]],
  ["Jueves", [boys, mini]],
  ["Viernes", [base3, level5]],
];
const COACHES = ["Marta", "Iván", "Nerea"].map((value) => ({ value, label: value }));
type Reach = "day" | "always";

/** The timetable of an invented club: touching a class changes who gives it, that day or always. */
export function TryWeek() {
  const [open, setOpen] = useState<{ day: string; lesson: Lesson }>({ day: "Miércoles", lesson: base3 });
  const [reach, setReach] = useState<Reach>("day");
  // By class, and by class and day: a day wins over always.
  const [changes, setChanges] = useState<Readonly<Record<string, string>>>({});
  const coachOf = (day: string, { name, coach }: Lesson) => changes[`${name}/${day}`] ?? changes[name] ?? coach;
  const change = (coach: string) => {
    const { name } = open.lesson;
    setChanges((all) =>
      reach === "day"
        ? { ...all, [`${name}/${open.day}`]: coach }
        : { ...Object.fromEntries(Object.entries(all).filter(([key]) => !key.startsWith(`${name}/`))), [name]: coach }
    );
  };
  return (
    <div>
      <div
        style={groupVars(open.lesson.look)}
        className="sticky top-2 z-10 mb-6 grid items-center gap-x-6 gap-y-3 rounded-[24px] bg-club-bg p-4 shadow-[0_0_0_1px_var(--club-line),0_18px_40px_-26px_#0b0d2070] sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5 lg:static lg:shadow-[0_0_0_1px_var(--club-line)]"
      >
        <p role="status" className="flex items-center gap-3 leading-tight">
          <Leotard look={open.lesson.look} className="w-10" />
          <span>
            <b className="block font-club-display text-xl font-bold">
              {open.lesson.name}, {open.day.toLowerCase()} a las {open.lesson.at}
            </b>
            La da {coachOf(open.day, open.lesson)}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Segmented label="Quién la da" options={COACHES} value={coachOf(open.day, open.lesson)} onChange={change} />
          <Segmented<Reach>
            label="Hasta cuándo"
            options={[
              { value: "day", label: "Solo ese día" },
              { value: "always", label: "Siempre" },
            ]}
            value={reach}
            onChange={setReach}
          />
        </div>
      </div>
      <ol className="grid gap-x-3 gap-y-5 lg:grid-cols-5">
        {WEEK.map(([day, lessons]) => (
          <li key={day}>
            <h3 className="text-lg font-bold">{day}</h3>
            <ul className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-1">
              {lessons.map((lesson) => {
                const { at, name, look } = lesson;
                const chosen = open.day === day && open.lesson.name === name;
                const coach = coachOf(day, lesson);
                return (
                  <li key={name} style={groupVars(look)}>
                    <button
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setOpen({ day, lesson })}
                      className={cn(
                        "club-edge relative isolate block min-h-[84px] w-full overflow-clip rounded-2xl bg-group px-3.5 py-2.5 text-left leading-tight text-club-paper transition-transform duration-150 active:scale-[0.97]",
                        chosen && "shadow-[0_0_0_3px_var(--club-bg),0_0_0_6px_var(--group)]"
                      )}
                    >
                      <Cloth look={look} />
                      <b className="relative block font-club-display text-lg font-bold leading-tight">{name}</b>
                      <span className="relative text-[15px]">
                        {at},{" "}
                        <span key={coach} className="club-turn inline-block">
                          {coach}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
