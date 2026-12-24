/* Copy of src/components/club/today/day.ts: edit it there and run `npm run sync:club`. */
import type { ClubClass } from "./contracts";

/** What the day says about a class. Pure functions over what the server read. */
export type ClassState = "saved" | "now" | "late" | "next" | "cancelled";

const HOUR = 60;

export function classState(item: ClubClass, now: Date): ClassState {
  if (item.cancelled) return "cancelled";
  if (item.gymnasts.length > 0 && item.gymnasts.every((gymnast) => gymnast.mark)) return "saved";
  if (Date.parse(item.endsAt) <= now.getTime()) return "late";
  return Date.parse(item.startsAt) <= now.getTime() ? "now" : "next";
}

/** Coaches take the list as they arrive; before that nobody can have come. */
const OPENS_MINUTES_BEFORE = 15;
export const isFarAhead = (item: ClubClass, now: Date) =>
  Date.parse(item.startsAt) - now.getTime() > OPENS_MINUTES_BEFORE * 60_000;

/** Over, with gymnasts and without its whole list. */
export const missesList = (item: ClubClass, now: Date) => classState(item, now) === "late" && item.gymnasts.length > 0;

export const cameIn = (item: ClubClass) =>
  item.gymnasts.filter(({ mark }) => mark === "present" || mark === "late").length;

const plural = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

export function clock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(iso));
}

/** Minutes since midnight at the site. */
export function minutesOfDay(date: Date, timeZone: string): number {
  const [hours = 0, minutes = 0] = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  })
    .format(date)
    .split(":")
    .map(Number);
  return hours * HOUR + minutes;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function longDate(date: Date, timeZone: string): string {
  const text = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone }).format(
    date
  );
  return capital(text.replace(",", ""));
}

/** "Ayer", or the date of a class of another day. */
export function classDay(item: ClubClass, now: Date): string {
  // Swedish writes YYYY-MM-DD on every phone; Canadian English does not since 2022.
  const day = (date: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: item.timezone }).format(date);
  const away = Math.round((Date.parse(day(new Date(item.startsAt))) - Date.parse(day(now))) / 86_400_000);
  if (away === 0) return "Hoy";
  if (away === -1) return "Ayer";
  if (away === 1) return "Mañana";
  return longDate(new Date(item.startsAt), item.timezone);
}

/** One short line under the name of the class. */
export function classStatus(item: ClubClass, now: Date): string {
  const total = item.gymnasts.length;
  const state = classState(item, now);
  if (state === "cancelled") return "Cancelada";
  if (total === 0) return "Sin gimnastas";
  if (state === "saved") return isFarAhead(item, now) ? "Lista adelantada" : `${cameIn(item)} de ${total} han venido`;
  if (state === "late") return item.gymnasts.some(({ mark }) => mark) ? "Lista a medias" : "Lista sin pasar";
  const gymnasts = plural(total, "gimnasta", "gimnastas");
  if (state === "now") return `${gymnasts}, ahora`;
  const wait = Math.ceil((Date.parse(item.startsAt) - now.getTime()) / 60_000);
  return wait < HOUR ? `En ${wait} min` : gymnasts;
}

/** The title answers the question: what is left today. */
export function dayTitle(classes: readonly ClubClass[], now: Date): string {
  const next = classes.filter((item) => classState(item, now) === "next");
  if (next.length) {
    const afternoon = next.every((item) => minutesOfDay(new Date(item.startsAt), item.timezone) >= 14 * HOUR);
    return `${next.length === 1 ? "Queda" : "Quedan"} ${plural(next.length, "clase", "clases")} ${afternoon ? "esta tarde" : "hoy"}`;
  }
  const live = classes.find(
    (item) => !item.cancelled && Date.parse(item.startsAt) <= now.getTime() && Date.parse(item.endsAt) > now.getTime()
  );
  if (live) return `${live.name} está en el tapiz`;
  const missing = classes.filter((item) => missesList(item, now));
  if (missing.length)
    return missing.length === 1 ? `Falta la lista de ${missing[0]!.name}` : `Faltan ${missing.length} listas de hoy`;
  return classes.length ? "No quedan clases hoy" : "Hoy no hay clases";
}

/**
 * The class to open: the one on the floor without its list, or the first with its list to do. When that one is still far
 * away, the one on the floor even with its list done: a coach comes back to it to write something down.
 */
export function firstToOpen(classes: readonly ClubClass[], now: Date): ClubClass | undefined {
  const pending = classes.filter(
    (item) => !item.cancelled && item.gymnasts.length > 0 && classState(item, now) !== "saved"
  );
  const first = pending.find((item) => classState(item, now) === "now") ?? pending[0];
  if (first && !isFarAhead(first, now)) return first;
  const live = classes.find(
    (item) => !item.cancelled && Date.parse(item.startsAt) <= now.getTime() && Date.parse(item.endsAt) > now.getTime()
  );
  return live ?? first ?? classes.find((item) => !item.cancelled) ?? classes[0];
}

/** After saving one list: the class on the floor, then a list of today nobody took, then the next class. */
export function nextAfter(classes: readonly ClubClass[], current: ClubClass, now: Date): ClubClass | undefined {
  const pending = classes.filter((item) => item.id !== current.id && item.gymnasts.length > 0);
  return (["now", "late", "next"] as const)
    .map((state) => pending.find((item) => classState(item, now) === state))
    .find(Boolean);
}

export interface Lane {
  place: string;
  rows: number;
  items: Array<{ item: ClubClass; row: number; from: number; to: number }>;
}

/** One lane per place; two classes at once in the same place go one under the other. */
export function dayLanes(classes: readonly ClubClass[]): { lanes: Lane[]; from: number; to: number } {
  const lanes = new Map<string, Lane & { ends: number[] }>();
  let from = 24 * HOUR;
  let to = 0;
  for (const item of classes) {
    const start = minutesOfDay(new Date(item.startsAt), item.timezone);
    // By its length, so a class that ends at midnight does not end before it starts.
    const end = start + Math.max(30, (Date.parse(item.endsAt) - Date.parse(item.startsAt)) / 60_000);
    from = Math.min(from, start);
    to = Math.max(to, end);
    const lane = lanes.get(item.place) ?? { place: item.place, rows: 0, items: [], ends: [] };
    const free = lane.ends.findIndex((last) => last <= start);
    const row = free === -1 ? lane.ends.length : free;
    lane.ends[row] = end;
    lane.rows = lane.ends.length;
    lane.items.push({ item, row, from: start, to: end });
    lanes.set(item.place, lane);
  }
  const first = Math.floor(from / HOUR);
  return {
    lanes: [...lanes.values()]
      .map(({ place, rows, items }) => ({ place, rows, items }))
      .sort((one, other) => one.place.localeCompare(other.place, "es", { numeric: true })),
    from: first * HOUR,
    // Four hours at least: with one class alone it would fill the whole width.
    to: Math.max(first + 4, Math.ceil(to / HOUR)) * HOUR,
  };
}
