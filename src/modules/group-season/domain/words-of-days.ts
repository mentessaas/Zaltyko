import { weekday } from "./dates";

/** Days and weeks, written out. */
export const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const dayNumber = (date: string) => Number(date.slice(8));
export const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1]!;
export const dayText = (date: string) => `${dayNumber(date)} de ${monthOf(date)}`;
export const weekdayOf = (date: string) => WEEKDAYS[weekday(date) - 1]!;
export const fullDay = (date: string) => `${weekdayOf(date)} ${dayText(date)}`;
export const spanText = (from: string, to: string) =>
  monthOf(from) === monthOf(to) ? `Del ${dayNumber(from)} al ${dayText(to)}` : `Del ${dayText(from)} al ${dayText(to)}`;
export const listed = (all: readonly string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(all);
