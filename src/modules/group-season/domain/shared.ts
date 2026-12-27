import { z } from "zod";

import { CLASS_GIRLS } from "@/modules/class-builder/domain/build-class";

import { isDay, plus } from "./dates";

/** What the two kinds of season ask in the same way. */
/** From the first of May, a season goes until the summer of the year after. */
export const SEASON_DAYS_MOST = 430;
export const SEASON_OFF_MOST = 20;
export const SEASON_AGES = { min: 3, max: 18 } as const;
export const OFF_NAME_MOST = 40;

/** A year with fewer or more than four digits stops the sums of days, and the season would never end. */
export const daySchema = z.iso
  .date("Escribe la fecha entera.")
  .refine((date) => date >= "2000" && date < "2100", "Revisa el año de las fechas.");

export const datesShape = {
  from: daySchema,
  to: daySchema,
  off: z
    .array(
      z
        .object({ from: daySchema, to: daySchema, name: z.string().trim().min(1, "Pon un nombre a los días sin clase.").max(OFF_NAME_MOST) })
        .strict()
    )
    .max(SEASON_OFF_MOST, `Hasta ${SEASON_OFF_MOST} vacaciones o fiestas.`),
};
export const groupShape = {
  days: z
    .array(z.number().int().min(1).max(7))
    .min(1, "Di qué días entrenan.")
    .max(7)
    .refine((days) => new Set(days).size === days.length, "Hay un día repetido."),
  girls: z.number().int().min(CLASS_GIRLS.min).max(CLASS_GIRLS.max),
  youngest: z.number().int().min(SEASON_AGES.min).max(SEASON_AGES.max),
};

/** What is wrong with the dates of any season, with the field it is in. */
export function datesProblems({ from, to, off, main }: {
  from: string;
  to: string;
  off: ReadonlyArray<{ from: string; to: string }>;
  main: string | null;
}): Array<[path: string, message: string]> {
  // It is asked too when one of them is half written: that is said by its own field.
  if (!isDay(from) || !isDay(to)) return [];
  return [
    ...(to <= from ? [["to", "La temporada tiene que acabar después de empezar."] as [string, string]] : []),
    ...(to > plus(from, SEASON_DAYS_MOST) ? [["to", "Son demasiados meses: una temporada es un curso."] as [string, string]] : []),
    ...(main && (main < from || main > to) ? [["main", "Ese día queda fuera de la temporada."] as [string, string]] : []),
    ...(off.some((one) => one.to < one.from) ? [["off", "Unas vacaciones acaban antes de empezar."] as [string, string]] : []),
  ];
}
