/* Copy of src/components/club/schedule/week.ts: edit it there and run `npm run sync:club`. */
import type { WeekClass } from "./contracts";
import { addDays, localDateOf, startOfWeek } from "./calendar";

import { clock, minutesOfDay } from "./day";

export const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "los lunes", "los sábados". */
export const everyWeekday = (isoWeekday: number) => {
  const name = WEEKDAYS[isoWeekday - 1]!;
  return `los ${name.endsWith("s") ? name : `${name}s`}`;
};
export const listed = (items: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(items);

const dated = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("es-ES", { ...options, timeZone: "UTC" });
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
};
export const dayAndMonth = dated({ day: "numeric", month: "long" });
export const dayNumber = dated({ day: "numeric" });
/** "Lunes 11 de enero". */
export const fullDay = (date: string) =>
  capital(dated({ weekday: "long", day: "numeric", month: "long" })(date).replace(",", ""));

export function weekTitle(from: string, today: string): string {
  const current = startOfWeek(today);
  if (from === current) return "Esta semana";
  if (from === addDays(current, 7)) return "La semana que viene";
  if (from === addDays(current, -7)) return "La semana pasada";
  return `Semana del ${dayAndMonth(from)}`;
}

/** "Del 11 al 17 de enero", "Del 28 de diciembre al 3 de enero". */
export function weekSpan(from: string): string {
  const to = addDays(from, 6);
  return `Del ${from.slice(0, 7) === to.slice(0, 7) ? dayNumber(from) : dayAndMonth(from)} al ${dayAndMonth(to)}`;
}

export interface Placed {
  item: WeekClass;
  from: number;
  to: number;
  /** Side by side with the ones at the same time. */
  lane: number;
  lanes: number;
}

/** The classes of one day, in minutes of the site, each in its lane. */
export function placeDay(classes: readonly WeekClass[], date: string): Placed[] {
  const placed = classes
    .filter((item) => localDateOf(item.startsAt, item.timezone) === date)
    .map((item): Placed => {
      const from = minutesOfDay(new Date(item.startsAt), item.timezone);
      return {
        item,
        from,
        to: from + (Date.parse(item.endsAt) - Date.parse(item.startsAt)) / 60_000,
        lane: 0,
        lanes: 1,
      };
    })
    .sort((one, other) => one.from - other.from || one.to - other.to);
  // Everything that touches shares the width: a group ends when nothing crosses.
  let group: Placed[] = [];
  let until = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane)) + 1;
    for (const one of group) one.lanes = lanes;
  };
  for (const one of placed) {
    if (one.from >= until) {
      close();
      group = [];
      until = -1;
    }
    const busy = new Set(group.filter((other) => other.to > one.from).map(({ lane }) => lane));
    while (busy.has(one.lane)) one.lane += 1;
    group.push(one);
    until = Math.max(until, one.to);
  }
  close();
  return placed;
}

/** Whole hours that hold the classes; an afternoon when there are none. */
export function hoursOf(days: readonly Placed[][]): { from: number; to: number } {
  const all = days.flat();
  if (!all.length) return { from: 16, to: 21 };
  return {
    from: Math.floor(Math.min(...all.map(({ from }) => from)) / 60),
    to: Math.min(24, Math.max(...all.map(({ to }) => Math.ceil(to / 60)))),
  };
}

export const isOver = (item: WeekClass, now: Date) => Date.parse(item.endsAt) <= now.getTime();
export const hasStarted = (item: WeekClass, now: Date) => Date.parse(item.startsAt) <= now.getTime();
/** Over, with gymnasts and nobody marked. */
export const missesList = (item: WeekClass, now: Date) =>
  !item.cancelled && isOver(item, now) && item.gymnasts > 0 && item.recorded === 0;

export const hoursText = (item: WeekClass) =>
  `de ${clock(item.startsAt, item.timezone)} a ${clock(item.endsAt, item.timezone)}`;

/** Who gives it, by first name. Nobody is said out loud: it is a hole in the week. */
export function whoGives(item: WeekClass): string {
  if (!item.coachNames) return "";
  return item.coachNames.length ? listed(item.coachNames.map((name) => name.split(" ")[0]!)) : "Sin nadie";
}

/** What has to be seen before the hour: it is off, or its list is missing. */
export const classFlag = (item: WeekClass, now: Date): string =>
  item.cancelled ? "Cancelada" : missesList(item, now) ? "Lista sin pasar" : "";

const minutes = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3, 5));
/** Minutes between two hours; null while one is half written. */
export const lengthOf = (start: string, end: string): number | null =>
  start && end && end > start ? minutes(end) - minutes(start) : null;
/** The end follows the start: moving a class does not make it longer. */
export function endAfter(start: string, length: number | null): string | null {
  const end = start && length ? minutes(start) + length : 24 * 60;
  if (end >= 24 * 60) return null;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}
