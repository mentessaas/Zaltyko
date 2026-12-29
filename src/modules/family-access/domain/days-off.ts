import { z } from "zod";

import { addDays } from "@/modules/scheduling/domain/calendar";
import type { DaysOff } from "@/modules/scheduling/domain/days-off-reason";
import { SESSION_HORIZON_REFILL_DAYS } from "@/modules/scheduling/domain/session-horizon";

/**
 * Days without any class: Christmas, a bank holiday, a leak in the gym. The
 * classes are always on the calendar this many days ahead, so further away
 * there would be some that nobody has cancelled.
 */
export const DAYS_OFF_AHEAD = SESSION_HORIZON_REFILL_DAYS;

const day = z.iso.date();
const place = {
  organizationId: z.guid(),
  /** The sites that close. */
  locationIds: z.array(z.guid()).min(1).max(50),
};
const range = {
  from: day,
  to: day,
  name: z
    .string()
    .trim()
    .max(60)
    .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
};
const inOrder = (value: { from: string; to: string }) => value.to >= value.from;
const order = { path: ["to"], message: "El último día va después del primero." };

export const daysOffCommandSchema = z.discriminatedUnion("action", [
  z.object({ ...place, action: z.literal("look"), from: day, to: day }).strict().refine(inOrder, order),
  z.object({ ...place, ...range, action: z.literal("close") }).strict().refine(inOrder, order),
  z.object({ ...place, ...range, action: z.literal("reopen") }).strict().refine(inOrder, order),
]);
export type DaysOffCommand = z.infer<typeof daysOffCommandSchema>;

/** What looking answers: what would be cancelled, and what is already closed. */
export interface DaysOffLook {
  classes: number;
  /** Families that would read it: they have an account. */
  families: number;
  /** Gymnasts whose family has nobody with an account: the club tells them by itself. */
  untold: number;
  closed: Array<DaysOff & { classes: number }>;
}
export interface DaysOffDone {
  classes: number;
  families: number;
  /** After opening: classes of those days that are cancelled for another reason. */
  stillCancelled: number;
  replayed: boolean;
}

export const lastDayOff = (today: string) => addDays(today, DAYS_OFF_AHEAD);

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-ES", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)).replace(",", "");

/** "el lunes 28 de febrero", "del 22 de diciembre al 7 de enero". */
export function daysOffSpan({ from, to }: Pick<DaysOff, "from" | "to">): string {
  if (from === to) return `el ${format(from, { weekday: "long", day: "numeric", month: "long" })}`;
  const long = { day: "numeric", month: "long" } as const;
  return `del ${format(from, from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } : long)} al ${format(to, long)}`;
}

/** How those notices begin, and no other: they are for the whole site, though the table asks for a class. */
export const DAYS_OFF_TITLE = "^(Sin|Sí hay|Vuelve a haber) clase (el|del) ";

/** What the families read. The reason goes in its own line, as in any other change of a class. */
export function daysOffText(days: DaysOff, site: string, open: { stillCancelled: number } | null): { title: string; body: string } {
  const span = daysOffSpan(days);
  return open
    ? open.stillCancelled
      ? { title: `Vuelve a haber clase ${span}`, body: `Al final ${site} abre ${span}, pero alguna clase sigue cancelada. Mira tu horario antes de ir.` }
      : { title: `Sí hay clase ${span}`, body: `Al final ${site} abre ${span}, con el horario de siempre.` }
    : {
        title: `Sin clase ${span}`,
        body: `${site} cierra ${span}. Después sigue el horario de siempre.${days.name ? `\nMotivo: ${days.name}` : ""}`,
      };
}
