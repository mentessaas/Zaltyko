import { EL, POINTS, same, type El, type Free, type Value } from "./elements";

/**
 * What each free level asks for, and how it is seen in a routine. RFEG: women's artistic technical programme 2027, page. COP: FIG Code
 * of Points 2025–2028, section. OURS: how it is read where neither of them says it; the page shows those as questions.
 */
export interface Step {
  id: string;
  /** Without a stop to the next one. */
  link?: boolean;
}
/** A routine as the judge sees it: what did not come out is null, and it cuts the series it was in. */
export interface Seen {
  els: Array<El | null>;
  /** Lines that go one after the other without a stop. */
  runs: number[][];
}
export function look(app: Free, steps: readonly Step[], out: ReadonlySet<number>): Seen {
  const els = steps.map(({ id }, n) => (out.has(n) ? null : (EL[app][id] ?? null)));
  const runs: number[][] = [];
  els.forEach((el, n) => {
    if (!el) return;
    if (n && els[n - 1] && steps[n - 1]!.link) runs.at(-1)!.push(n);
    else runs.push([n]);
  });
  return { els, runs };
}

type Find = (seen: Seen) => number[] | null;
type Test = (el: El) => boolean;
export const at = ({ els }: Seen, n: number): El => els[n]!;
/** 0 without value, 1 for A, up to 4 for D. */
export const letter = ({ value }: Pick<El, "value">) => (value ? Math.round(POINTS[value] * 10) : 0);
const atLeast = (el: El, value: Value) => letter(el) >= letter({ value });
export const has = (tag: string): Test => ({ tags }) => tags.has(tag);

const all = (seen: Seen, test: Test) => seen.els.flatMap((el, n) => (el && test(el) ? [n] : []));
const one = (test: Test): Find => (seen) => {
  const [n] = all(seen, test);
  return n === undefined ? null : [n];
};
const windows = (seen: Seen, size: number) =>
  seen.runs.flatMap((run) => run.slice(0, Math.max(0, run.length - size + 1)).map((_, n) => run.slice(n, n + size)));
const elsAt = (seen: Seen, lines: readonly number[]) => lines.map((n) => at(seen, n));
const different = (els: readonly El[]) => els.every((el, n) => els.every((other, k) => n === k || !same(el, other)));
/** These, one after the other. */
const inARow = (...tags: string[]): Find => (seen) =>
  windows(seen, tags.length).find((lines) => elsAt(seen, lines).every((el, k) => el.tags.has(tags[k]!))) ?? null;

/** COP 12.3: handstands and holds never meet a requirement of acrobatics, and rolls only the one of the turn. */
const acrobatic: Test = ({ cls, tags }) => cls === "acro" && !tags.has("pino") && !tags.has("rol");
const front: Test = ({ tags }) => tags.has("ad") || tags.has("lat");
const back = has("at");

/**
 * Beam, COP 12.3: two different ones in a row, one with split or straddle. RFEG 10 to 13: «y salto libre». OURS: it goes in the same
 * series, so three in a row, and it is one of the Code (7.3 a): the tuck jump and the stretched one are only named in Base 3 and 4.
 */
const beamDance = (size: 2 | 3, least?: Value): Find => (seen) =>
  windows(seen, size).find((lines) => {
    const els = elsAt(seen, lines);
    return (
      els.every(({ fig, cls }) => fig && (cls === "salto" || (size === 2 && cls === "giro"))) &&
      different(els) &&
      els.some(has("split")) &&
      (!least || els.some((el) => atLeast(el, least)))
    );
  }) ?? null;

/** Floor, COP 13.3: two different leaps or hops, one with split or straddle; jumps on the spot do not count. RFEG 10: and one free jump, «uno de los 3». */
const floorDance = (size: 2 | 3, least?: Value): Find => (seen) =>
  windows(seen, size).find((lines) => {
    const els = elsAt(seen, lines);
    const leaps = els.filter(has("leap"));
    return (
      els.every(({ fig, cls }) => fig && cls === "salto") &&
      different(els) &&
      els[0]!.tags.has("leap") &&
      leaps.length >= 2 &&
      leaps.some(has("split")) &&
      (!least || els.some((el) => atLeast(el, least)))
    );
  }) ?? null;

/** COP 13.2: at least two acrobatic elements with flight in a row, one of them a salto. */
export const acroLines = (seen: Seen) =>
  seen.runs.filter(
    (run) => elsAt(seen, run).some(has("mortal")) && run.some((n, k) => k > 0 && [run[k - 1]!, n].every((line) => at(seen, line).tags.has("vuelo")))
  );
const saltosIn = (seen: Seen, tag: string) => (run: readonly number[]) => elsAt(seen, run).some(({ tags }) => tags.has("mortal") && tags.has(tag));

/** A requirement that has to be different from another one: the two are looked for together, so that no element is wasted. */
function together(first: (seen: Seen) => number[][], second: Test): [Find, Find] {
  const both = (seen: Seen): [number[] | null, number[] | null] => {
    const pairs = first(seen);
    const others = all(seen, second);
    for (const pair of pairs) for (const n of others) if (!pair.some((k) => same(at(seen, k), at(seen, n)))) return [pair, [n]];
    return pairs.length ? [pairs[0]!, null] : [null, others.length ? [others[0]!] : null];
  };
  return [(seen) => both(seen)[0], (seen) => both(seen)[1]];
}
const pairs = (test: (el: El, other: El) => boolean) => (seen: Seen) => {
  const list = all(seen, acrobatic);
  return list.flatMap((a, n) => list.slice(n + 1).flatMap((b) => (test(at(seen, a), at(seen, b)) ? [[a, b]] : [])));
};
const series = (test: (els: El[]) => boolean) => (seen: Seen) =>
  windows(seen, 2).filter((lines) => elsAt(seen, lines).every(acrobatic) && test(elsAt(seen, lines)));
const bothWays = (a: El, b: El) => (front(a) && back(b)) || (back(a) && front(b));

const change = one(({ cls }) => cls === "cambio");
const turnOfBeam = one(({ cls }) => cls === "giro");
const turnOrRoll = one(({ cls, tags }) => cls === "giro" || tags.has("rol"));
const turnOfFloor = (least?: Value) => one((el) => el.cls === "giro" && Boolean(el.fig) && (!least || atLeast(el, least)));
const frontSalto = one(({ tags }) => tags.has("mortal") && tags.has("ad"));
const [ways7, other7] = together(pairs(bothWays), (el) => acrobatic(el) && atLeast(el, "B"));
const [series8, flight8] = together(series(() => true), (el) => acrobatic(el) && el.tags.has("vuelo"));
const [series9, other9] = together(series((els) => els.some(has("vuelo"))), acrobatic);

export interface Rule {
  code: string;
  text: string;
  find: Find;
  /** What the programme takes as an attempt, without the requirement. */
  attempt?: Find;
}
export interface Rules {
  /** Highest value that the level admits. */
  max: { acro: Value; danza: Value; otro: Value };
  reqs: readonly Rule[];
  /** How many of them it asks for, and how many count, when it is not all. */
  least?: number;
  most?: number;
  bonus: ReadonlyArray<{ text: string; find: Find }>;
}
const upTo = (value: Value) => ({ acro: value, danza: value, otro: value });
const rule = (code: string, text: string, find: Find, attempt?: Find): Rule => ({ code, text, find, ...(attempt ? { attempt } : {}) });
const bonus = (text: string, find: Find) => ({ text, find });

const BEAM_DANCE = "Serie de danza FIG y salto libre, tres seguidos y diferentes, uno con split o en carpa abierta";
const FLOOR_DANCE = "Pasaje de danza FIG y salto libre: dos zancadas o saltos a un pie diferentes, uno con split, y otro salto";
const TURN_OR_ROLL = rule("R4", "Giro del grupo 3, o rol o tijera del Código", turnOrRoll);
/** COP 11.3. The second one, flight in the same bar, is forbidden in the Base levels (RFEG 3). */
const BARS_OF_CODE = [
  rule("RC 1", "Vuelo de la superior a la inferior", one(has("baja"))),
  rule("RC 3", "Presa diferente, que no sea en el impulso, la entrada o la salida", one(has("palmar"))),
  rule("RC 4", "Elemento sin vuelo con giro de 360°", one(has("g360"))),
];
const throughHandstand = one(({ tags }) => tags.has("g180") || tags.has("g360"));

/** RFEG 10 to 14. */
export const RULES: Record<string, Record<Free, Rules>> = {
  B6: {
    UB: {
      max: upTo("B"),
      reqs: [
        rule("R1", "Kippe en las dos bandas", (seen) => {
          const [low] = all(seen, has("kippe-bi"));
          const [high] = all(seen, has("kippe-bs"));
          return low === undefined || high === undefined ? null : [low, high];
        }),
        rule("R2", "Impulso atrás, mínimo a 45°", one(has("imp45")), one(has("hor"))),
        rule("R3", "Un cambio de banda", change),
        rule("R4", "Vuelta atrás al apoyo", one(has("vuelta-at"))),
      ],
      bonus: [bonus("El impulso de R2, a la vertical", one(has("vert"))), bonus("El cambio de R3, con vuelta de plantas", one(has("plantas")))],
    },
    BB: {
      max: upTo("C"),
      reqs: [
        rule("R1", "Entrada de valor B", one((el) => el.cls === "entrada" && atLeast(el, "B"))),
        rule("R2", `${BEAM_DANCE}; uno de valor B`, beamDance(3, "B")),
        rule("R3", "Dos acrobáticos diferentes", (seen) => pairs((a, b) => !same(a, b))(seen)[0] ?? null),
        rule("R4", "Giro del grupo 3", turnOfBeam),
      ],
      bonus: [bonus("Acrobático con vuelo en R3", one((el) => acrobatic(el) && el.tags.has("vuelo")))],
    },
    FX: {
      max: upTo("B"),
      reqs: [
        rule("R1", `${FLOOR_DANCE}; uno de valor B`, floorDance(3, "B")),
        rule("R2", "Rondada, flic-flac y mortal atrás", inARow("rondada", "flic", "m-at")),
        rule("R3", "Paloma a dos piernas, flic-flac adelante, salto y rueda", inARow("paloma", "flic-ad", "puente", "rueda")),
        rule("R4", "Giro y medio en passé", one(has("g540"))),
      ],
      bonus: [],
    },
  },
  B7: {
    UB: {
      max: upTo("C"),
      reqs: [
        rule("R1", "Impulso atrás a la vertical", one(has("vert"))),
        rule("R2", "Cambio de banda", change),
        rule("R3", "Quinta, Stalder o pisada a 45°", one(has("circ45"))),
        rule("R4", "Vuelta de molino, o molino atrás", one(({ tags }) => tags.has("vuelta-molino") || tags.has("gig-at"))),
      ],
      bonus: [
        bonus("El cambio de R2, con un elemento del Código", one(({ cls, tags }) => cls === "cambio" && tags.has("cop"))),
        bonus("El circular de R3, de valor C", one((el) => el.tags.has("circ45") && atLeast(el, "C"))),
        bonus("Molino atrás en R4", one(has("gig-at"))),
      ],
    },
    BB: {
      max: upTo("C"),
      reqs: [
        rule("R1", `${BEAM_DANCE}; uno de valor B`, beamDance(3, "B")),
        rule("R2", "Dos acrobáticos en direcciones diferentes: uno adelante o lateral, y otro atrás", ways7),
        rule("R3", "Acrobático de valor B, diferente a los de R2", other7),
        TURN_OR_ROLL,
      ],
      bonus: [],
    },
    FX: {
      max: { acro: "B", danza: "C", otro: "C" },
      reqs: [
        rule("R1", `${FLOOR_DANCE}; uno de valor B`, floorDance(3, "B")),
        rule("R2", "Dos líneas acrobáticas FIG, una atrás como mínimo", (seen) => {
          const lines = acroLines(seen);
          return lines.length > 1 && lines.some(saltosIn(seen, "at")) ? lines.slice(0, 2).flat() : null;
        }),
        rule("R3", "Mortal adelante", frontSalto),
        rule("R4", "Giro del grupo 2, mínimo B", turnOfFloor("B")),
      ],
      bonus: [],
    },
  },
  B8: {
    UB: {
      max: upTo("D"),
      reqs: [
        rule("R1", "Molino atrás", one(has("gig-at"))),
        rule("R2", "Quinta, Stalder o pisada a 45°", one(has("circ45"))),
        rule("R3", "Un cambio de banda del Código", one(({ cls, tags }) => cls === "cambio" && tags.has("cop"))),
        rule("R4", "Impulso atrás a la vertical", one(has("vert"))),
      ],
      bonus: [
        bonus("El circular de R2, de valor C", one((el) => el.tags.has("circ45") && atLeast(el, "C"))),
        bonus("Dos circulares seguidos, mínimo a 45°", inARow("circ", "circ")),
        bonus("El cambio de R3, de la superior a la inferior", one(has("baja"))),
      ],
    },
    BB: {
      max: upTo("D"),
      reqs: [
        rule("R1", BEAM_DANCE, beamDance(3)),
        rule("R2", "Serie de dos acrobáticos", series8),
        rule("R3", "Acrobático con vuelo, diferente a los de R2", flight8),
        TURN_OR_ROLL,
      ],
      bonus: [],
    },
    FX: {
      max: { acro: "C", danza: "D", otro: "D" },
      reqs: [
        rule("R1", `${FLOOR_DANCE}; uno de valor C`, floorDance(3, "C")),
        rule("R2", "Dos líneas acrobáticas FIG diferentes", (seen) => {
          const [first, ...rest] = acroLines(seen);
          const ids = (run: readonly number[]) => elsAt(seen, run).map(({ id }) => id).join();
          const other = first && rest.find((run) => ids(run) !== ids(first));
          return other ? [...first, ...other] : null;
        }),
        rule("R3", "Mortal adelante", frontSalto),
        rule("R4", "Giro del grupo 2", turnOfFloor()),
      ],
      bonus: [],
    },
  },
  B9: {
    UB: {
      max: upTo("D"),
      least: 1,
      most: 2,
      reqs: BARS_OF_CODE,
      bonus: [
        bonus("Elemento con 180° o más pasando por la vertical", throughHandstand),
        bonus("Cambio de la superior a la inferior", one(has("baja"))),
      ],
    },
    BB: {
      max: upTo("D"),
      reqs: [
        rule("R1", BEAM_DANCE, beamDance(3)),
        rule("R2", "Serie de dos acrobáticos, uno con vuelo como mínimo", series9),
        rule("R3", "Acrobático diferente a los de R2", other9),
        TURN_OR_ROLL,
      ],
      bonus: [],
    },
    FX: {
      max: upTo("D"),
      reqs: [
        rule("R1", `${FLOOR_DANCE}; uno de valor C`, floorDance(3, "C")),
        rule("R2", "Línea acrobática atrás", (seen) => acroLines(seen).find(saltosIn(seen, "at")) ?? null),
        rule("R3", "Línea acrobática adelante", (seen) => {
          const lines = acroLines(seen);
          const taken = lines.find(saltosIn(seen, "at"));
          return lines.find((run) => run !== taken && saltosIn(seen, "ad")(run)) ?? null;
        }),
        rule("R4", "Giro del grupo 2, mínimo B", turnOfFloor("B")),
      ],
      bonus: [],
    },
  },
  B10: {
    UB: {
      max: upTo("D"),
      least: 2,
      most: 3,
      reqs: BARS_OF_CODE,
      bonus: [bonus("Dos circulares seguidos a la vertical, de los grupos 2, 4 o 5", inARow("circv", "circv"))],
    },
    BB: {
      max: upTo("D"),
      least: 3,
      most: 4,
      reqs: [
        rule("RC 1", "Dos elementos de danza seguidos y diferentes, uno con split o en carpa abierta", beamDance(2)),
        rule("RC 2", "Giro del grupo 3, o rol o tijera", turnOrRoll),
        rule("RC 3", "Serie de dos acrobáticos con vuelo, uno mortal", (seen) => series((els) => els.every(has("vuelo")) && els.some(has("mortal")))(seen)[0] ?? null),
        rule("RC 4", "Acrobáticos en direcciones diferentes: adelante o lateral, y atrás", (seen) => pairs(bothWays)(seen)[0] ?? null),
      ],
      bonus: [],
    },
    FX: {
      max: upTo("D"),
      least: 1,
      most: 3,
      reqs: [
        rule("RC 1", "Pasaje de dos zancadas o saltos a un pie diferentes, uno con split", floorDance(2)),
        rule("RC 2", "Mortal con pirueta de 360° o más, en línea", (seen) => {
          const n = acroLines(seen).flat().find((line) => at(seen, line).tags.has("la360"));
          return n === undefined ? null : [n];
        }),
        rule("RC 4", "Mortal atrás y mortal adelante, en línea", (seen) => {
          const saltos = acroLines(seen).flat().filter((line) => at(seen, line).tags.has("mortal"));
          const backwards = saltos.find((line) => back(at(seen, line)));
          const forwards = saltos.find((line) => at(seen, line).tags.has("ad"));
          return backwards === undefined || forwards === undefined ? null : [backwards, forwards];
        }),
      ],
      bonus: [],
    },
  },
};
export const isFree = (level: string) => Object.hasOwn(RULES, level);
