import "server-only";

import { kv } from "@vercel/kv";

import { isKvConfigured } from "@/lib/rate-limit";

/** How far people get on /crea-tu-gimnasta. Three totals a day: never who, from where or what she looks like. */
export const STEPS = ["empezada", "terminada", "guardada"] as const;
export type Step = (typeof STEPS)[number];
export type DayCount = { day: string } & Record<Step, number>;

const KEPT_SECONDS = 400 * 24 * 60 * 60;
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", dateStyle: "short" });
const keyOf = (day: string, step: Step) => `gimnasta:${day}:${step}`;

export async function countStep(step: Step, now = new Date()): Promise<void> {
  if (!isKvConfigured()) return;
  const key = keyOf(dayFormat.format(now), step);
  // Both at once, so that no total is left without its end.
  await kv.multi().incr(key).expire(key, KEPT_SECONDS).exec();
}

/** The last days, today first. Null when there is nowhere to count. */
export async function readCounts(days = 30, now = new Date()): Promise<DayCount[] | null> {
  if (!isKvConfigured()) return null;
  const dates = Array.from({ length: days }, (_, i) => dayFormat.format(now.getTime() - i * 86_400_000));
  const totals = await kv.mget<Array<number | null>>(...dates.flatMap((day) => STEPS.map((step) => keyOf(day, step))));
  return dates.map((day, i) => ({
    day,
    ...(Object.fromEntries(STEPS.map((step, j) => [step, Number(totals[i * STEPS.length + j] ?? 0)])) as Record<Step, number>),
  }));
}
