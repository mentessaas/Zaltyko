"use client";

import { useState } from "react";
import { AppHead, TabletFrame } from "./devices";

const FIRST_DAY = { year: 2026, month: 12, day: 7 };
const DAYS = [
  { index: 0, initial: "L", label: "Lunes" },
  { index: 1, initial: "M", label: "Martes" },
  { index: 2, initial: "X", label: "Miércoles" },
  { index: 3, initial: "J", label: "Jueves" },
  { index: 4, initial: "V", label: "Viernes" },
  { index: 5, initial: "S", label: "Sábado" },
] as const;
const DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function nextSessions(activeDays: readonly number[]): string[] {
  if (activeDays.length === 0) return [];

  const firstTimestamp = Date.UTC(
    FIRST_DAY.year,
    FIRST_DAY.month - 1,
    FIRST_DAY.day
  );
  const sessions: string[] = [];
  for (let offset = 0; sessions.length < 6; offset += 1) {
    const timestamp = firstTimestamp + offset * 24 * 60 * 60 * 1000;
    const weekday = (new Date(timestamp).getUTCDay() + 6) % 7;
    if (!activeDays.includes(weekday)) continue;

    const date = DATE_FORMAT.format(new Date(timestamp));
    sessions.push(date.charAt(0).toLocaleUpperCase("es-ES") + date.slice(1));
  }
  return sessions;
}

export function WeekSchedule(): JSX.Element {
  const [activeDays, setActiveDays] = useState<number[]>([0, 2]);
  const sessions = nextSessions(activeDays);

  function toggleDay(day: number) {
    setActiveDays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort()
    );
  }

  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead
        compact
        title="Base 3 GAF"
        sub="Clase semanal · ejemplo con datos ficticios"
        right={
          <span className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
            17:30
          </span>
        }
      />
      <div className="bg-white px-[22px] py-5">
        <p className="floor-label text-ramp-600">Días de la clase</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DAYS.map((day) => {
            const active = activeDays.includes(day.index);
            return (
              <button
                key={day.label}
                type="button"
                aria-label={day.label}
                aria-pressed={active}
                onClick={() => toggleDay(day.index)}
                className={`inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center rounded-md border-2 font-bold ${
                  active
                    ? "border-mat bg-mat text-white"
                    : "border-ramp-400 text-ramp-600"
                }`}
              >
                {day.initial}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-ramp-600">
          17:30 – 19:00 · Pista 1 · 10 plazas
        </p>
        <div className="mt-5">
          <p className="floor-label text-ramp-600">Sesiones que se crean</p>
          <div
            aria-live="polite"
            className="mt-2 border-t-[3px] border-mat-night"
          >
            {sessions.length > 0 ? (
              <ul>
                {sessions.map((session, index) => (
                  <li
                    key={`${session}-${index}`}
                    className="flex items-center justify-between gap-4 border-b border-chalk-line py-3"
                  >
                    <span className="min-w-0">{session}</span>
                    <span className="tabular font-semibold">17:30</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-sm text-ramp-600">
                Elige al menos un día y las sesiones se crean solas.
              </p>
            )}
          </div>
        </div>
      </div>
      <p className="bg-chalk px-[18px] py-3 text-[0.8125rem] text-ramp-600">
        Defines el horario una vez; cada sesión aparece en «Hoy en el club» el
        día que toca.
      </p>
    </TabletFrame>
  );
}
