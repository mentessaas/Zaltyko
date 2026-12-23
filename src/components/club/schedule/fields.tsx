import { useRef } from "react";

import type { CoachRef } from "@/modules/coach-assignment/domain/coach-assignment";

import { capital, endAfter, lengthOf, WEEKDAYS } from "./week";

const chip =
  "min-h-12 rounded-[14px] bg-club-fill font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";
export const fieldClass = "min-h-[50px] w-full min-w-0 rounded-[14px] bg-club-fill px-3.5 font-medium";

/** Days of the week by their initial; the whole name is read aloud. */
export function DayPicker({
  value,
  onToggle,
  labelledBy,
}: {
  value: readonly number[];
  onToggle: (isoWeekday: number) => void;
  labelledBy: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex gap-px sm:gap-1">
      {WEEKDAYS.map((name, index) => (
        <button
          key={name}
          type="button"
          aria-pressed={value.includes(index + 1)}
          aria-label={capital(name)}
          onClick={() => onToggle(index + 1)}
          className={`${chip} min-w-0 flex-1 text-[15px] sm:text-base`}
        >
          {capital(name.slice(0, 3))}
        </button>
      ))}
    </div>
  );
}

export function HourFields({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (value: { start?: string; end?: string }) => void;
}) {
  // Kept while an hour is half written.
  const length = useRef(lengthOf(start, end));
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="grid min-w-0 gap-1.5 font-semibold">
        Desde
        <input
          type="time"
          required
          value={start}
          onChange={({ target: { value } }) => {
            const moved = endAfter(value, length.current);
            onChange({ start: value, ...(moved ? { end: moved } : {}) });
          }}
          className={fieldClass}
        />
      </label>
      <label className="grid min-w-0 gap-1.5 font-semibold">
        Hasta
        <input
          type="time"
          required
          value={end}
          onChange={({ target: { value } }) => {
            length.current = lengthOf(start, value) ?? length.current;
            onChange({ end: value });
          }}
          className={fieldClass}
        />
      </label>
    </div>
  );
}

export function CoachPicker({
  coaches,
  value,
  onToggle,
  labelledBy,
}: {
  coaches: readonly CoachRef[];
  value: readonly string[];
  onToggle: (staffProfileId: string) => void;
  labelledBy: string;
}) {
  if (!coaches.length) return <p className="text-club-soft">Todavía no hay nadie del equipo en esta sede.</p>;
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-1.5">
      {coaches.map((coach) => (
        <button
          key={coach.staffProfileId}
          type="button"
          aria-pressed={value.includes(coach.staffProfileId)}
          onClick={() => onToggle(coach.staffProfileId)}
          className={`${chip} px-4`}
        >
          {coach.name}
        </button>
      ))}
    </div>
  );
}

export const toggled = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
