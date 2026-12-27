import { daysBetween } from "@/modules/group-season/domain/dates";
import { dayText, listed, WEEKDAYS } from "@/modules/group-season/domain/words-of-days";

import type { Day, WeekGroup } from "./facts";

const NUMBERS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
/** Of gymnasts, families, classes, weeks: all of them are «una». */
export const count = (n: number) => NUMBERS[n] ?? String(n);
export const many = (n: number, one: string, more: string) => `${count(n)} ${n === 1 ? one : more}`;
export const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
/** «Luna, Candela y dos más». */
export function names(all: readonly string[], most = 3): string {
  const shown = all.map(first);
  return listed(shown.length > most ? [...shown.slice(0, most - 1), `${count(shown.length - most + 1)} más`] : shown);
}
export const ago = (day: Day, today: Day) => {
  const n = daysBetween(day, today);
  return n <= 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
};
/** The whole amount without cents: «376 €». */
export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency, useGrouping: true, minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100);
export const monthName = (month: string) => dayText(`${month}-01`).slice(5);
/** «lunes y miércoles a las 17:00», or each day with its hour when they are not all the same. */
export function hours({ slots }: Pick<WeekGroup, "slots">): string {
  const times = [...new Set(slots.map(({ time }) => time))];
  const name = (day: number) => WEEKDAYS[day - 1]!;
  return times.length === 1 ? `${listed(slots.map(({ day }) => name(day)))} a las ${times[0]}` : listed(slots.map(({ day, time }) => `${name(day)} a las ${time}`));
}
export { listed };
