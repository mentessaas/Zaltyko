import { POINTS, same, type El, type Free } from "./elements";
import { acroLines, at, has, letter, look, RULES, type Rule, type Seen, type Step } from "./rules";

export interface Extra {
  text: string;
  /** The lines that earn it. */
  lines: number[];
  points: number;
}
export interface Score {
  reqs: ReadonlyArray<Pick<Rule, "code" | "text"> & { lines: number[] | null }>;
  /** Points of requirements, of the eight elements, and the whole D. */
  rc: number;
  dv: number;
  d: number;
  counted: readonly number[];
  /** Done again: it is worth nothing. */
  repeated: readonly number[];
  connections: readonly Extra[];
  bonus: readonly Extra[];
  /** Taken from the final score, and not from the D. */
  neutral: ReadonlyArray<{ kind: "requisito" | "corto" | "salida"; text: string; points: number }>;
  acro: number;
  dance: number;
  /** Different elements with value, whether they are counted or not. */
  performed: number;
  acroLines: number;
  dismount: number | null;
  /** On floor with only one acrobatic line: the D if the FIG rule of the dismount is applied. */
  strict: number | null;
}

export const round = (points: number) => Math.round(points * 100) / 100;
export const total = (list: ReadonlyArray<{ points: number }>) => round(list.reduce((sum, { points }) => sum + points, 0));
/** COP page 182, 6.3. RFEG 3: in Base 6 to 10 the short exercise is the one of the juniors. */
export const shortExercise = (elements: number) => (elements >= 6 ? 0 : elements === 5 ? 4 : elements >= 3 ? 6 : elements >= 1 ? 8 : 10);
/** COP 13.2: more lines than these do not count. */
export const LINES_MOST = 4;

const flight: (el: El) => boolean = ({ kind, cls, tags }) => kind === "acro" && cls !== "salida" && tags.has("vuelo");

/** What two in a row on beam earn (COP 12.4), only with what a Base level can have. */
function onBeam(a: El, b: El): Omit<Extra, "lines"> | null {
  const [low, high] = [Math.min(letter(a), letter(b)), Math.max(letter(a), letter(b))];
  const both = [a, b];
  if (both.every(flight)) {
    if (low >= 3) return high >= 4 ? { points: 0.2, text: "C/D + D, acrobacia con vuelo" } : { points: 0.1, text: "C + C, acrobacia con vuelo" };
    if (letter(a) === 2 && high === 4 && both.every(has("at"))) return { points: 0.1, text: "B + D atrás, acrobacia con vuelo" };
    if (low === 2 && high === 4 && both.every(has("ad"))) return { points: 0.2, text: "B + D adelante, acrobacia con vuelo" };
    return null;
  }
  if (both.every(({ kind }) => kind === "danza")) {
    if (low >= 4) return { points: 0.2, text: "D + D, danza" };
    if (low >= 3) return { points: 0.1, text: "C + C, danza" };
    return low === 1 && high >= 3 && both.every(({ cls }) => cls === "giro") ? { points: 0.1, text: "A + C, giros" } : null;
  }
  const mixed = both.some(flight) && both.some(({ kind }) => kind === "danza");
  return mixed && low >= 2 && high >= 4 ? { points: 0.1, text: "B + D, danza y acrobacia" } : null;
}
/** COP 13.4. */
function onFloor(a: El, b: El): Omit<Extra, "lines"> | null {
  const [low, high] = [Math.min(letter(a), letter(b)), Math.max(letter(a), letter(b))];
  if ([a, b].every(has("mortal"))) return low >= 3 ? { points: 0.1, text: "C + C, mortales seguidos" } : null;
  return [a, b].every(({ cls }) => cls === "giro") && low >= 2 && high >= 4 ? { points: 0.1, text: "D + B, giros" } : null;
}
/** An element that was already in another connection earns nothing in this one (COP 7.4.2). On bars, nothing that a Base level can do. */
function connections(app: Free, seen: Seen): Extra[] {
  const made: Extra[] = [];
  if (app === "UB") return made;
  const used: El[] = [];
  for (const run of seen.runs) {
    const fresh = (n: number) => Boolean(at(seen, n).value) && !used.some((el) => same(el, at(seen, n)));
    run.slice(1).forEach((n, k) => {
      const lines = [run[k]!, n];
      const extra = lines.every(fresh) ? (app === "BB" ? onBeam : onFloor)(at(seen, lines[0]!), at(seen, n)) : null;
      if (extra) made.push({ ...extra, lines });
    });
    const three = run
      .map((_, k) => run.slice(k, k + 3))
      .find((lines) => {
        const els = lines.map((n) => at(seen, n));
        return lines.length === 3 && lines.every(fresh) && els.every((el) => letter(el) >= 2 && !el.tags.has("pino")) && els.some((el) => letter(el) >= 3);
      });
    if (app === "BB" && three) made.push({ points: 0.1, text: "Serie de tres, B + B + C", lines: three });
    used.push(...run.map((n) => at(seen, n)));
  }
  return made;
}

const NONE: ReadonlySet<number> = new Set();
/**
 * The D of a routine, as a D judge counts it. `out`: the lines that did not come out. `absent`: those that she does not even try, which
 * is what takes points from the final score (RFEG 4). OURS: what she tries and is not given still counts as performed.
 */
export function score(level: string, app: Free, steps: readonly Step[], out: ReadonlySet<number> = NONE, absent: ReadonlySet<number> = out): Score {
  const rules = RULES[level]![app];
  const seen = look(app, steps, out);
  const tried = look(app, steps, absent);
  const lines = app === "FX" ? acroLines(seen) : [];
  const last = lines.at(Math.min(lines.length, LINES_MOST) - 1);

  // Worth once for each element, in order (COP 7.2.1), three of the same root on bars (11.2; a repeated one also counts for them, Help
  // Desk 60), and on floor nothing acrobatic after the last line (13.2).
  const before: El[] = [];
  const repeated: number[] = [];
  const roots = new Map<string, number>();
  const worth: number[] = [];
  seen.els.forEach((el, n) => {
    if (!el?.value) return;
    const root = [...el.tags].find((tag) => tag.startsWith("r-"));
    if (root) roots.set(root, (roots.get(root) ?? 0) + 1);
    if (before.some((other) => same(other, el))) {
      repeated.push(n);
      return;
    }
    before.push(el);
    if (root && roots.get(root)! > 3) return;
    if (app === "FX" && el.kind === "acro" && (!last || n > last.at(-1)!)) return;
    worth.push(n);
  });

  const off = seen.els.findIndex((el) => el?.cls === "salida");
  const byValue = (a: number, b: number) => letter(at(seen, b)) - letter(at(seen, a)) || a - b;
  /** On floor, the best salto of the last line (COP 13.2). */
  const dismount = app === "FX" ? ([...(last ?? [])].filter((n) => at(seen, n).tags.has("mortal")).sort(byValue)[0] ?? null) : off < 0 ? null : off;
  // Of the eight, three of acrobatics and three of dance at least (COP 12.2, 13.2): so never more than five of one of them.
  const kinds = { acro: 0, danza: 0, otro: 0 };
  const counted: number[] = [];
  for (const n of worth.sort((a, b) => Number(b === dismount) - Number(a === dismount) || byValue(a, b))) {
    const { kind } = at(seen, n);
    if (counted.length >= (dismount === null ? 7 : 8) || (app !== "UB" && kinds[kind] >= 5)) continue;
    kinds[kind] += 1;
    counted.push(n);
  }
  const dv = round(counted.reduce((sum, n) => sum + POINTS[at(seen, n).value!], 0));

  const reqs = rules.reqs.map(({ code, text, find }) => ({ code, text, lines: find(seen) }));
  const rc = 0.5 * Math.min(reqs.filter((req) => req.lines).length, rules.most ?? rules.reqs.length);
  const linked = connections(app, seen);
  const bonus = rules.bonus.flatMap(({ text, find }) => {
    const found = find(seen);
    return found ? [{ text, lines: found, points: 0.3 }] : [];
  });
  const extras = total(linked) + total(bonus);

  const missing = Math.max(0, (rules.least ?? rules.reqs.length) - rules.reqs.filter(({ find, attempt }) => find(tried) ?? attempt?.(tried)).length);
  const performed = tried.els.filter((el, n) => el?.value && !tried.els.slice(0, n).some((other) => other && same(other, el))).length;
  const short = shortExercise(performed);
  const neutral: Array<Score["neutral"][number]> = [];
  if (missing) neutral.push({ kind: "requisito", text: missing === 1 ? "Un requisito que no se intenta" : `${missing} requisitos que no se intentan`, points: missing });
  if (short) neutral.push({ kind: "corto", text: `Ejercicio corto, ${performed} ${performed === 1 ? "elemento" : "elementos"}`, points: short });
  if (app !== "FX" && !tried.els.some((el) => el?.cls === "salida")) neutral.push({ kind: "salida", text: "Sin salida", points: 0.5 });

  // COP 13.2 and 13.6: with one acrobatic line there is no dismount, so no value for it, and seven elements at most.
  const lost = lines.length === 1 && counted.length === 8 ? POINTS[at(seen, dismount!).value!] : 0;
  return {
    reqs,
    rc,
    dv,
    d: round(rc + dv + extras),
    counted: counted.sort((a, b) => a - b),
    repeated,
    connections: linked,
    bonus,
    neutral,
    acro: kinds.acro,
    dance: kinds.danza,
    performed,
    acroLines: lines.length,
    dismount,
    strict: lines.length === 1 ? round(rc + dv - lost + extras) : null,
  };
}
