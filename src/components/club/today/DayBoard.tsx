import { useId } from "react";

import { ClassBlock } from "@/components/club/ClassBlock";
import { cn } from "@/lib/utils";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";

import { classState, classStatus, clock, dayLanes, minutesOfDay, missesList } from "./day";

interface DayBoardProps {
  classes: readonly ClubClass[];
  now: Date;
  currentId?: string;
  onOpen: (item: ClubClass) => void;
  /** Instead of the part of the day. */
  title?: string;
}

const HOUR = 60;
const BLOCK = 76;
/** Leaves room for the ring of the open class. */
const ROW = BLOCK + 10;

/** The day at a glance: a list on a phone, one lane per place on a wide screen. */
export function DayBoard({ classes, now, currentId, onOpen, title }: DayBoardProps) {
  const id = useId();
  const { lanes, from, to } = dayLanes(classes);
  const at = (minutes: number) => `${((minutes - from) / (to - from)) * 100}%`;
  const step = (to - from) / HOUR > 8 ? 2 : 1;
  const hours = Array.from({ length: Math.floor((to - from) / HOUR / step) + 1 }, (_, i) => from / HOUR + i * step);
  const minute = minutesOfDay(now, classes[0]!.timezone);
  const block = (item: ClubClass) => ({
    look: item.look,
    name: item.name,
    // A list nobody took must not look like a class that is still to come.
    detail: missesList(item, now) ? (
      <span className="inline-block rounded-md bg-club-paper px-1.5 font-bold text-[#b3260f]">
        {classStatus(item, now)}
      </span>
    ) : (
      classStatus(item, now)
    ),
    worn: ["saved", "cancelled"].includes(classState(item, now)),
    current: item.id === currentId,
    onClick: () => onOpen(item),
  });

  return (
    <section aria-labelledby={id} className={title ? "mt-2" : "mt-9"}>
      <h2 id={id} className={title ? "sr-only" : "mb-3.5 text-2xl font-bold"}>
        {title ?? (classes.every((item) => minutesOfDay(new Date(item.startsAt), item.timezone) >= 14 * HOUR)
          ? "La tarde"
          : "El día")}
      </h2>

      <ul className="grid gap-2 lg:hidden">
        {classes.map((item) => (
          <li key={item.id} className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-2">
            <time dateTime={item.startsAt} className="font-club-display text-lg font-bold">
              {clock(item.startsAt, item.timezone)}
            </time>
            <ClassBlock {...block(item)} className="min-h-16 w-full px-4" />
          </li>
        ))}
      </ul>

      <div className="relative hidden pt-8 lg:block">
        <div aria-hidden="true" className="absolute left-[150px] right-0 top-0 h-6 text-sm text-club-soft">
          {hours.map((hour, index) => (
            // The hour the clock is on would be behind its label.
            <span
              key={hour}
              className={cn(
                "absolute first:translate-x-0 last:-translate-x-full",
                Math.abs(hour * HOUR - minute) < (to - from) / 18 && "invisible"
              )}
              style={{
                left: at(hour * HOUR),
                ...(index && index < hours.length - 1 ? { transform: "translateX(-50%)" } : {}),
              }}
            >
              {hour % 24}:00
            </span>
          ))}
        </div>
        {minute >= from && minute <= to ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 top-6 w-[3px] rounded bg-club-ink"
            style={{ left: `calc(150px + (100% - 150px) * ${(minute - from) / (to - from)})` }}
          >
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded-lg bg-club-ink px-2 text-sm font-bold text-club-bg">
              {clock(now.toISOString(), classes[0]!.timezone)}
            </span>
          </div>
        ) : null}
        {lanes.map((lane) => (
          <div key={lane.place} className="flex items-center border-t border-club-line">
            <h3 className="w-[150px] shrink-0 pr-3.5 text-base font-semibold [font-family:inherit]">{lane.place}</h3>
            <ul className="relative my-2 flex-1" style={{ height: lane.rows * ROW - 10 }}>
              {lane.items.map(({ item, row, from: start, to: end }) => (
                <li
                  key={item.id}
                  className="absolute p-px"
                  style={{
                    left: at(start),
                    width: `${((end - start) / (to - from)) * 100}%`,
                    top: row * ROW,
                    height: BLOCK,
                  }}
                >
                  <ClassBlock
                    {...block(item)}
                    aria-label={`${item.name}, a las ${clock(item.startsAt, item.timezone)}. ${classStatus(item, now)}`}
                    className="h-full w-full"
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
