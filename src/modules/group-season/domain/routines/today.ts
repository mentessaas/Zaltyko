import { easierThan, EL, INSTEAD_OF_TURN, risky, same, type Free } from "./elements";
import { broken } from "./follow";
import { allowed, falls, swap } from "./ideas";
import type { Step } from "./rules";
import { round, score, total, type Score } from "./score";

/** In the scale of the FIG, from 0 to 4: with 3 it is ready to compete. */
export const SURE = 3;

export interface Change {
  n: number;
  /** What takes its place. */
  id: string | null;
  /**
   * cambia: an easier one. vale: another way of meeting the requirement. intenta: she tries it. fuera: it goes out. enlace: it goes out
   * too, so that the rest follows on.
   */
  how: "cambia" | "vale" | "intenta" | "fuera" | "enlace";
  /** Leaving it out loses a requirement. */
  asked: boolean;
}
export interface Today {
  steps: Step[];
  changes: Change[];
  /** She tries them: shown, and not counted. */
  tries: ReadonlySet<number>;
  gone: ReadonlySet<number>;
  /** Nothing that is taken out makes the rest follow on. */
  stuck: boolean;
  score: Score;
}

/** What is left when some lines go out: the one before a hole no longer goes on to the next. */
export const kept = (steps: readonly Step[], gone: ReadonlySet<number>): Step[] =>
  steps.flatMap((step, n) => (gone.has(n) ? [] : [step.link && gone.has(n + 1) ? { id: step.id } : step]));

/**
 * The routine for a day in which some lines are not ready, by the mark of each one. An easier one takes its place when every
 * requirement stays. If not, with a 2 she tries what has no risk, because leaving it out costs one point more (RFEG 4); what has
 * flight, a salto or a giant goes out, because a fall costs that same point (COP 9). Of the ways that are left, the one that scores most.
 */
export function today(level: string, app: Free, steps: readonly Step[], marks: ReadonlyMap<number, number>): Today {
  let list: Step[] = [...steps];
  const changes: Change[] = [];
  /** The mark is of the element: it goes for every line that has it. */
  const failed = new Map<string, number>();
  for (const [n, mark] of marks) failed.set(steps[n]!.id, Math.min(mark, failed.get(steps[n]!.id) ?? mark));
  const tried = new Set<string>();
  const extra = new Set<number>();
  const holes = (all: readonly Step[], safe: ReadonlySet<string> = new Set()) =>
    new Set([...extra, ...all.flatMap(({ id }, k) => (failed.has(id) && !safe.has(id) ? falls(app, all, k) : []))]);
  const met = (all: readonly Step[], out: ReadonlySet<number>) => score(level, app, all, out).reqs.map(({ lines }) => Boolean(lines));
  /** With what is taken from the final score. */
  const worth = (all: readonly Step[], safe: ReadonlySet<string> = tried) => {
    const one = score(level, app, all, holes(all), holes(all, safe));
    return round(one.d - total(one.neutral));
  };

  const settled = new Set<string>();
  for (let n = 0; n < steps.length; n += 1) {
    const { id } = list[n]!;
    if (!failed.has(id) || settled.has(id)) continue;
    const el = EL[app][id]!;
    const needed = met(list, new Set([...holes(list)].filter((k) => list[k]!.id !== id)));
    const asked = met(list, holes(list)).some((ok, k) => !ok && needed[k]!);
    const keeps = (next: readonly Step[]) => {
      const ok = met(next, holes(next));
      return needed.every((had, k) => !had || ok[k]);
    };
    const others = (ids: readonly string[]) =>
      ids.flatMap((other) => {
        const next = EL[app][other]!;
        const there = (step: Step, k: number) => k !== n && step.id !== id && same(EL[app][step.id]!, next);
        if (failed.has(other) || !allowed(level, next) || list.some(there)) return [];
        const changed = swap(app, list, n, other);
        return broken(app, changed) && !broken(app, list) ? [] : [{ id: other, list: changed }];
      });
    const easier = others(easierThan(app, id));
    const instead = app === "BB" && el.cls === "giro" && asked ? others(INSTEAD_OF_TURN).find((one) => keeps(one.list)) : undefined;
    const whole = easier.find((one) => keeps(one.list));
    if (whole ?? instead) {
      const best = (whole ?? instead)!;
      list = best.list;
      changes.push({ n, id: best.id, how: whole ? "cambia" : "vale", asked });
      continue;
    }
    const may = failed.get(id)! === SURE - 1 && !risky(el);
    const ways: Array<{ how: Change["how"]; id: string | null; list: Step[]; worth: number }> = [
      ...(may ? [{ how: "intenta" as const, id: null, list, worth: worth(list, new Set([...tried, id])) }] : []),
      ...easier.map((one) => ({ how: "cambia" as const, ...one, worth: worth(one.list) })),
      ...(may ? [] : [{ how: "fuera" as const, id: null, list, worth: worth(list) }]),
    ];
    const way = ways.sort((a, b) => b.worth - a.worth)[0]!;
    list = way.list;
    if (way.how === "intenta") tried.add(id);
    if (way.how !== "cambia") settled.add(id);
    changes.push({ n, id: way.id, how: way.how, asked });
  }

  const stuck = app === "UB" && !broken(app, steps) && !mend();
  const out = holes(list);
  const gone = holes(list, tried);
  return { steps: list, changes, tries: new Set([...out].filter((k) => !gone.has(k))), gone, stuck, score: score(level, app, list, out, gone) };

  /** On bars a hole can leave two casts in a row, or a grip that does not fit: the one or two lines that no longer make sense go out too. */
  function mend(): boolean {
    const follows = () => !broken(app, kept(list, holes(list, tried)));
    if (follows()) return true;
    const here = list.flatMap((_, k) => (holes(list, tried).has(k) ? [] : [k]));
    let best: { lines: number[]; worth: number } | null = null;
    for (const lines of [...here.map((k) => [k]), ...here.flatMap((k, i) => here.slice(i + 1).map((m) => [k, m]))]) {
      for (const k of lines) extra.add(k);
      if (follows()) {
        const points = worth(list);
        if (!best || points > best.worth) best = { lines, worth: points };
      }
      for (const k of lines) extra.delete(k);
    }
    for (const k of best?.lines ?? []) {
      extra.add(k);
      // Whatever was said of it before, now it goes out: one thing about each line.
      const said = changes.findIndex(({ n }) => n === k);
      if (said >= 0) changes.splice(said, 1);
      changes.push({ n: k, id: null, how: "enlace", asked: false });
    }
    return Boolean(best);
  }
}
