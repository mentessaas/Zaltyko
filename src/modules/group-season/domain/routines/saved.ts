import { z } from "zod";

import { FREE_APPS, type Free } from "./elements";
import { isFree } from "./rules";
import { blocksOf, isAsked, levelOf, readLines, slotKey, startOf, writeLines, type LevelAnswers, type Line } from "./start";

/**
 * The routines of a group, kept with its season: the elements and their order, never who does them. How each element is done is said
 * once, in the season; here only of those that the season does not work on their own.
 */
export const LINES_IN_ROUTINE = 24;
const apps = z.enum(FREE_APPS);
const givenSchema = z
  .object({
    /** The requirements, in the order she puts them. */
    order: z.array(z.number().int().min(0).max(9)).max(10).optional(),
    picks: z.record(z.string().max(16), z.string().max(12)).optional(),
    joins: z.boolean().optional(),
  })
  .strict();
export const routinesSchema = z
  .object({
    /** The level they are of: with another one, they start again. */
    who: z.string().max(8),
    /** Base 3 to 5: which of the two vaults. */
    vault: z.enum(["a", "b"]).optional(),
    /** Base 6 to 10, as `writeLines` writes them. */
    free: z.partialRecord(apps, z.string().max(500).regex(/^[a-z0-9.\-=+ ]*$/)).optional(),
    given: z.partialRecord(apps, givenSchema).optional(),
  })
  .strict();
export type SavedRoutines = z.output<typeof routinesSchema>;
export type Given = z.output<typeof givenSchema>;
export type RoutineAnswers = LevelAnswers & { routines?: SavedRoutines };

const empty = (one: object) => !Object.keys(one).length;
/** Only what is still understood, and of the level that they are now. */
export function cleanRoutines(saved: SavedRoutines | undefined, who: string): SavedRoutines | undefined {
  // Only women's has its routines here.
  if (!saved || saved.who !== who || !who.startsWith("base")) return undefined;
  const level = levelOf({ who });
  const { vault } = saved;
  const free: SavedRoutines["free"] = {};
  const given: SavedRoutines["given"] = {};
  for (const app of FREE_APPS) {
    if (isFree(level.id)) {
      const lines = readLines(app, saved.free?.[app] ?? "").slice(0, LINES_IN_ROUTINE);
      if (lines.length) free[app] = writeLines(lines);
      continue;
    }
    const one = saved.given?.[app];
    if (!one) continue;
    const blocks = blocksOf(level, app);
    const fixed = blocks.every((block, n) => isAsked(block) || one.order?.[n] === n);
    const order = one.order && fixed && [...one.order].sort((a, b) => a - b).join() === blocks.map((_, n) => n).join() ? one.order : undefined;
    const slots = new Map(blocks.flatMap(({ code, parts }) => parts.flatMap((part, p) => part.slots.map((slot, k) => [slotKey(code, p, k), slot] as const))));
    const picks = Object.fromEntries(Object.entries(one.picks ?? {}).filter(([key, id]) => slots.get(key)?.from.includes(id) && slots.get(key)!.start !== id));
    const next: Given = { ...(order ? { order } : {}), ...(empty(picks) ? {} : { picks }), ...(one.joins ? { joins: true } : {}) };
    if (!empty(next)) given[app] = next;
  }
  const next = { ...(vault && !isFree(level.id) ? { vault } : {}), ...(empty(free) ? {} : { free }), ...(empty(given) ? {} : { given }) };
  return empty(next) ? undefined : { who, ...next };
}

/** The routine that she made, or the one it starts from. */
export function linesOf(answers: RoutineAnswers, app: Free): Line[] {
  const saved = readLines(app, answers.routines?.who === answers.who ? (answers.routines.free?.[app] ?? "") : "");
  return saved.length ? saved : startOf(answers, app);
}
export const isOwn = ({ routines }: RoutineAnswers, app: Free) => Boolean(routines?.free?.[app] ?? routines?.given?.[app]);
export const givenOf = ({ routines }: RoutineAnswers, app: Free): Given => routines?.given?.[app] ?? {};

/** What is saved after a change. Without lines, or without anything of hers, it goes back to the start. */
export function changeRoutines(answers: RoutineAnswers, change: { vault?: "a" | "b" } | { app: Free; lines: readonly Line[] | null } | { app: Free; given: Given | null }): SavedRoutines | undefined {
  const was: SavedRoutines = answers.routines?.who === answers.who ? answers.routines : { who: answers.who };
  if (!("app" in change)) return cleanRoutines({ ...was, vault: change.vault }, answers.who);
  if ("lines" in change) return cleanRoutines({ ...was, free: { ...was.free, [change.app]: writeLines(change.lines ?? []) } }, answers.who);
  return cleanRoutines({ ...was, given: { ...was.given, [change.app]: change.given ?? {} } }, answers.who);
}
