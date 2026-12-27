import { easierThan, EL, same, type Cls, type El, type Free } from "./elements";
import { broken } from "./follow";
import { letter, RULES, type Step } from "./rules";
import { round, score, total, type Score } from "./score";

/** OURS: how much more it asks for than another of its class. Only to put the ideas in order. */
const cost = (el: El) => letter(el) + Number(el.tags.has("vuelo")) + Number(el.tags.has("mortal")) + Number(el.tags.has("vert"));
export const allowed = (level: string, el: El) =>
  (!el.only || el.only.includes(level)) && (!el.value || el.value <= RULES[level]![el.app].max[el.kind]);

/** What can take the place of another in this level, by its value. */
export const choices = (level: string, app: Free, cls: Cls, now?: string): El[] =>
  Object.values(EL[app])
    .filter((el) => el.cls === cls && (el.id === now || allowed(level, el)))
    .sort((a, b) => letter(a) - letter(b));

/** On bars a cast goes several times in the routine: they all change together, but for the one with a turn, that is done once. */
export function swap(app: Free, steps: readonly Step[], n: number, id: string): Step[] {
  const old = steps[n]!.id;
  const every = app === "UB" && EL.UB[old]!.cls === "impulso" && !EL.UB[id]!.tags.has("g360");
  return steps.map((step, k) => (k === n || (every && step.id === old) ? { ...step, id } : step));
}

export interface Idea {
  /** The line that changes, or the one after which it goes. */
  n: number;
  id: string;
  kind: "cambia" | "enlaza" | "añade";
  gain: number;
  why: ReadonlyArray<{ what: "requisito" | "valor" | "enlace" | "bonificación"; points: number }>;
  steps: Step[];
}
type Tried = Idea & { cost: number };
const better = (a: Tried, b: Tried) => b.gain / b.cost - a.gain / a.cost || a.cost - b.cost;

/**
 * What raises the D with one change, all of them tried one by one. OURS, the limits: one step more than what is in the routine and she
 * already does, one letter more unless it brings a requirement, never from no flight to a salto, and rolls and handstands only for
 * each other. `sure`: whether she does that line.
 */
export function ideas(level: string, app: Free, steps: readonly Step[], sure: (n: number) => boolean, most = 4): Idea[] {
  const now = score(level, app, steps);
  const follows = !broken(app, steps);
  const attempt = (next: Step[], one: Pick<Tried, "n" | "id" | "kind" | "cost">): Tried | null => {
    if (follows && broken(app, next)) return null;
    const after = score(level, app, next);
    const gain = round(after.d - now.d);
    if (gain <= 0 || now.reqs.some(({ lines }, k) => lines && !after.reqs[k]!.lines)) return null;
    const why = [
      { what: "requisito" as const, points: round(after.rc - now.rc) },
      { what: "valor" as const, points: round(after.dv - now.dv) },
      { what: "enlace" as const, points: round(total(after.connections) - total(now.connections)) },
      { what: "bonificación" as const, points: round(total(after.bonus) - total(now.bonus)) },
    ].filter(({ points }) => points > 0);
    return { ...one, gain, why, steps: next };
  };
  const inRoutine = (id: string) => steps.some((step, n) => step.id === id && sure(n));
  /** The step just before it is already in the routine. What has none in the list is only offered up to B. */
  const ready = (el: El) => {
    const [step] = easierThan(app, el.id);
    return step ? inRoutine(step) : letter(el) <= 2;
  };
  const goesUp = (n: number) => steps.slice(0, n).some(({ id }) => EL.UB[id]?.tags.has("sube"));

  const found: Tried[] = [];
  steps.forEach((step, n) => {
    if (!sure(n)) return;
    const el = EL[app][step.id]!;
    const options = choices(level, app, el.cls).flatMap((other) => {
      if (other.id === el.id || !ready(other) || steps.some(({ id }, k) => k !== n && same(EL[app][id]!, other))) return [];
      if (other.tags.has("mortal") && !el.tags.has("vuelo")) return [];
      if (["rol", "pino"].some((tag) => other.tags.has(tag) !== el.tags.has(tag))) return [];
      // The cast with a full turn is the one on the upper bar.
      const turning = other.tags.has("g360");
      if (now.repeated.includes(n) && !turning) return [];
      if (turning && el.cls === "impulso" && !goesUp(n)) return [];
      const one = attempt(swap(app, steps, n, other.id), { n, id: other.id, kind: "cambia", cost: Math.max(0.5, cost(other) - cost(el)) });
      return one && (letter(other) <= letter(el) + 1 || one.why.some(({ what }) => what === "requisito")) ? [one] : [];
    });
    const [best] = options.sort(better);
    if (best) found.push(best);
    if (!step.link && n < steps.length - 1) {
      const one = attempt(steps.map((other, k) => (k === n ? { ...other, link: true } : other)), { n, id: step.id, kind: "enlaza", cost: 1 });
      if (one) found.push(one);
    }
  });
  if (app === "UB" && follows) {
    // There is often room for one more: a second circle for the bonus, or one that takes her away from the short exercise.
    const more = Object.values(EL.UB).flatMap((el) => {
      if (el.cls !== "barra" || !allowed(level, el) || !(ready(el) || inRoutine(el.id))) return [];
      return steps.slice(1).flatMap((_, k) => {
        const again = steps[k]!.id === el.id;
        if (!again && steps.some(({ id }) => same(EL.UB[id]!, el))) return [];
        const next = [...steps.slice(0, k + 1), { id: el.id, link: true }, ...steps.slice(k + 1)];
        return attempt(next, { n: k, id: el.id, kind: "añade", cost: again ? 1 : cost(el) + 1 }) ?? [];
      });
    });
    const [best] = more.sort(better);
    if (best) found.push(best);
  }
  return found
    .sort((a, b) => better(a, b) || b.gain - a.gain)
    .filter((one, n, all) => one.kind !== "cambia" || all.findIndex(({ id, kind }) => id === one.id && kind === "cambia") === n)
    .slice(0, most)
    .map(({ n, id, kind, gain, why, steps: next }) => ({ n, id, kind, gain, why, steps: next }));
}

/** On floor these can begin on their own, with a run. */
const ALONE: ReadonlySet<Cls> = new Set<Cls>(["enlace adelante", "mortal adelante", "rueda"]);
/** What she cannot do does not come out in any of its lines. On floor, what hangs from it in the same acrobatic line goes too. */
export function falls(app: Free, steps: readonly Step[], n: number): number[] {
  const lines = steps.flatMap(({ id }, k) => (k === n || id === steps[n]!.id ? [k] : []));
  if (app !== "FX" || EL.FX[steps[n]!.id]!.kind !== "acro") return lines;
  for (let k = n; steps[k]!.link && steps[k + 1] && !ALONE.has(EL.FX[steps[k + 1]!.id]!.cls); k += 1) lines.push(k + 1);
  return lines;
}

const shortOf = ({ neutral }: Score) => neutral.find(({ kind }) => kind === "corto")?.points ?? 0;
/** What it costs that a line does not come out: of the D, and what else goes if she leaves it out. A line that repeats another costs nothing. */
export function without(level: string, app: Free, steps: readonly Step[], n: number): { d: number; short: number } {
  const now = score(level, app, steps);
  if (now.repeated.includes(n)) return { d: 0, short: 0 };
  const after = score(level, app, steps, new Set(falls(app, steps, n)));
  return { d: round(after.d - now.d), short: shortOf(after) - shortOf(now) };
}
