/**
 * The physical preparation of one class: the general one (the whole body, whatever the sport), the special one (what the elements of that
 * week ask for) and the flexibility. SOURCED marks what comes from a document that was opened; OURS, what is only a proposal.
 */
import { daysBetween } from "../dates";
import type { MicroType, Period } from "./macro";

export type Discipline = "gaf" | "gam" | "gr";
/** What each exercise is there for. */
export type Side = "danza" | "general" | "especial" | "resistencia" | "prevencion" | "flexibilidad" | "tests";
export interface Exercise {
  side: Side;
  name: string;
  dose: string;
  /** Of the special ones: what it prepares. */
  why?: string;
}
/** «control» is a leg held or a balance: it is not strength of any part. */
type Area = "empuje" | "traccion" | "piernas" | "tronco" | "control";
type Three = readonly [number, number, number];
interface Drill {
  name: string;
  area: Area;
  /** Held, and not repeated: seconds for who starts, who has been at it for some time and who trains a lot. OURS. */
  hold?: Three;
  /** Few and fast, never until they are tired. */
  fast?: boolean;
  /** It lands from a height: it counts with the landings of the day. */
  jump?: boolean;
  /** With each arm or leg. */
  sides?: boolean;
  /** Counted in climbs, or in runs of twenty metres. */
  climbs?: boolean;
  runs?: boolean;
  /** Always as many. */
  reps?: number;
  /** A strength of its own, and hard: few each time, whatever the week. */
  most?: number;
  /** What who starts does in its place, and how many when it hangs or holds the whole body. */
  easier?: string;
  few?: number;
  /** From which grade on, and up to which one. */
  from?: 1 | 2;
  until?: 0 | 1;
  /** The elements it helps with. */
  for?: RegExp;
  why?: string;
}

/** OURS: the exercises of each part of the body, from easy to hard. The parts are SOURCED (Gymnastics BC, 2020; NSCA, 2009). */
const GENERAL: Record<Exclude<Area, "control">, readonly Drill[]> = {
  empuje: [
    { name: "Flexiones con las manos en un banco", area: "empuje" },
    { name: "Flexiones con las rodillas apoyadas", area: "empuje" },
    { name: "Flexiones de brazos", area: "empuje" },
    { name: "Flexiones con los pies en alto", area: "empuje" },
    { name: "Flexiones en pino, con los pies en la pared", area: "empuje" },
  ],
  traccion: [
    { name: "Remo tumbado bajo una barra", area: "traccion" },
    { name: "Dominadas con goma", few: 6, area: "traccion" },
    { name: "Dominadas con goma, bajando en tres segundos", area: "traccion" },
    { name: "Dominadas", area: "traccion" },
    { name: "Dominadas con algo de peso", area: "traccion", most: 6 },
  ],
  piernas: [
    { name: "Sentadillas", area: "piernas" },
    { name: "Subidas al banco a una pierna", area: "piernas", sides: true },
    { name: "Zancadas caminando", area: "piernas", sides: true },
    { name: "Sentadillas con peso", area: "piernas" },
    { name: "Sentadilla a una pierna, con apoyo", area: "piernas", sides: true },
  ],
  tronco: [
    { name: "Plancha frontal", area: "tronco", hold: [15, 30, 40] },
    { name: "Puente de glúteos a una pierna", area: "tronco", sides: true },
    { name: "Plancha lateral", area: "tronco", hold: [10, 20, 30], sides: true },
    { name: "Puente de isquios, deslizando los pies", area: "tronco" },
    { name: "Plancha frontal, llevando los brazos adelante", area: "tronco", hold: [10, 15, 25] },
  ],
};
/** Which of them who starts, who has some years and who trains a lot begin with. In rhythmic, nothing hangs with weight. */
const FIRST = [0, 1, 3] as const;

const SHAPES: Drill = { name: "Hueco, y después arco", area: "tronco", hold: [10, 20, 25], for: /./, why: "la línea del cuerpo" };
const LEG_LIFTS = { name: "Elevaciones de piernas en espaldera", easier: "Rodillas al pecho, en espaldera", few: 6, area: "tronco" } as const;
const SPRINTS = { name: "Carreras con salida rápida", area: "piernas", runs: true, fast: true, from: 1, for: /vt-|carrera|batida/, why: "la carrera de salto" } as const;
const STRAIGHT_PULL = { name: "Tirón con los brazos rectos y goma", area: "traccion" } as const;
const ROPE = { name: "Trepa de cuerda", area: "traccion", climbs: true, from: 1 } as const;
const BLOCKING = { name: "Repulsión de hombros en pino, junto a la pared", area: "empuje", fast: true, from: 1 } as const;
const BOX = { name: "Saltos al cajón con recepción", area: "piernas", fast: true, jump: true } as const;
const HANDSTAND = { name: "Pino contra la pared", area: "empuje", hold: [15, 25, 40] } as const;
const PRESS = { name: "Subida a pino con fuerza, piernas abiertas", area: "empuje", from: 2, most: 5 } as const;

/** What each thing that is being worked needs. OURS, with the exercises that the FIG batteries measure among them. */
const SPECIAL: Record<Discipline, readonly Drill[]> = {
  gaf: [
    { ...HANDSTAND, for: /pino|vert|quinta|vt-|entrada/, why: "las verticales" },
    { ...LEG_LIFTS, for: /kippe|vuelo|escuadra|banda|cambio/, why: "los vuelos y el kippe" },
    { name: "Impulsos desde el apoyo", area: "empuje", for: /imp-|vuelta-apoyo|poltron|quinta|molino|subir/, why: "los impulsos en paralelas" },
    { ...STRAIGHT_PULL, for: /kippe|vuelo|subir|banda|cambio/, why: "el kippe y las subidas" },
    { ...BOX, for: /batida|rondada|mortal|vt-|paloma|medio|salida/, why: "la batida y las recepciones" },
    { ...BLOCKING, for: /vt-|flic|paloma|rondada|medio/, why: "la repulsión en salto y en suelo" },
    { name: "Relevés a una pierna", area: "piernas", sides: true, for: /giro|passe|relev/, why: "los giros y los equilibrios" },
    { name: "Pierna arriba sin ayuda", area: "control", hold: [5, 8, 10], sides: true, for: /serie|pasaje|zancada|lanz|mant|galope/, why: "la danza" },
    { ...ROPE, for: /kippe|subir|vuelo|imp-/, why: "la tracción" },
    { ...PRESS, for: /quinta|vert|molino|acro/, why: "las verticales con control" },
    SPRINTS,
    SHAPES,
  ],
  gam: [
    { name: "Molinos con los pies en el cubo", area: "empuje", until: 1, for: /mph-|molino/, why: "los molinos" },
    { name: "Molinos en la seta, series largas", area: "empuje", from: 2, for: /mph-|molino/, why: "los molinos" },
    { ...HANDSTAND, until: 0, for: /pino|vertical|quinta|mvt-|cambio/, why: "las verticales" },
    { ...HANDSTAND, name: "Pino en paralelas bajas", from: 1, for: /pino|vertical|quinta|mvt-|cambio/, why: "las verticales" },
    { name: "Apoyo en anillas, con los brazos extendidos", area: "empuje", hold: [5, 10, 15], for: /msr-(apoyo|angulo|subida|pollo|pino|libre|dominacion|olimpico)/, why: "el apoyo en anillas" },
    { name: "Ángulo en paralelas", area: "tronco", hold: [5, 8, 12], for: /angulo|-v$|-90|olimpico|sentado/, why: "los ángulos" },
    { ...LEG_LIFTS, for: /kippe|vela|-90|vuelo|canaria|-v$/, why: "la vela y el kippe" },
    { name: "Fondos en paralelas", easier: "Fondos en paralelas, con goma", few: 6, area: "empuje", for: /mpb-|msr-(subida|apoyo)/, why: "el apoyo en paralelas" },
    { ...STRAIGHT_PULL, for: /kippe|libre|disl|moy|molino|salon/, why: "el kippe, el libre y las dislocaciones" },
    { ...ROPE, name: "Trepa de cuerda, sin piernas", for: /subida|kippe|canaria|msr-|mhb-/, why: "la tracción" },
    { ...BOX, for: /batida|rondada|mortal|mvt-|paloma|salida|doble|pirueta/, why: "la batida y las recepciones" },
    { ...BLOCKING, for: /mvt-|flic|paloma|rondada/, why: "la repulsión en salto y en suelo" },
    { ...PRESS, from: 1, for: /olimpico|subir-pino|quinta/, why: "el Olímpico" },
    { name: "Subida a fuerza con goma", area: "traccion", from: 1, most: 5, for: /subida|dominacion/, why: "la subida a fuerza" },
    { name: "Plancha agrupada en paralelas bajas", area: "empuje", hold: [5, 5, 8], from: 2, for: /dominacion|olimpico|pollo/, why: "la fuerza en anillas" },
    SPRINTS,
    SHAPES,
  ],
  gr: [
    { name: "Pierna arriba sin ayuda, delante, al lado y atrás", area: "control", hold: [5, 8, 10], sides: true, for: /gb-|gr-/, why: "los equilibrios y las rotaciones" },
    { name: "Saltos pequeños seguidos, solo con los tobillos", area: "piernas", reps: 15, for: /gj-/, why: "los saltos" },
    { name: "Relevés a una pierna", area: "piernas", sides: true, for: /g[bjr]-/, why: "los pies" },
    { name: "Zancadas seguidas, con impulso", area: "piernas", fast: true, jump: true, from: 1, for: /gj-/, why: "los saltos" },
    { name: "Elevaciones de tronco, boca abajo", area: "tronco", for: /gb-|gj-|gr-|gw-/, why: "las flexiones de tronco" },
    { name: "Abdominales en V", easier: "Rodillas al pecho, desde el suelo", few: 8, area: "tronco", for: /gj-|gk-/, why: "los saltos y las rotaciones de los riesgos" },
    { name: "Equilibrio en relevé, con los ojos cerrados", area: "control", hold: [5, 8, 12], sides: true, for: /gb-|gr-/, why: "los equilibrios" },
    { name: "Lanzamientos de balón ligero, desde el suelo", area: "empuje", fast: true, for: /ga-|gk-|gc-/, why: "los lanzamientos" },
    { name: "Pino contra la pared", area: "empuje", hold: [5, 8, 10], for: /gk-/, why: "los elementos preacrobáticos" },
    { name: "Hueco", area: "tronco", hold: [10, 20, 30], for: /./, why: "la postura" },
  ],
};

/** The FIG measures all of them, in the three disciplines. OURS which ones each day. */
const STRETCH: Record<Discipline, readonly string[]> = {
  gaf: ["Spagat derecho, izquierdo y frontal", "Puente con los hombros abiertos", "Flexión de tronco, piernas juntas", "Hombros, con las manos en la espaldera"],
  gam: ["Hombros atrás, con la pica", "Spagat derecho, izquierdo y frontal", "Flexión de tronco, piernas juntas y abiertas", "Puente con los hombros abiertos"],
  gr: ["Spagat derecho, izquierdo y frontal", "Puente, abriendo los hombros", "Cadera de delante, a los dos lados", "Flexión de tronco, piernas juntas"],
};
const ACTIVE = "Pierna arriba sin ayuda, justo después de estirar";
type Lines = ReadonlyArray<readonly [name: string, dose: string]>;
/**
 * What looks after the joints, in the warm-up of every class. SOURCED: wrists, shoulders and ankles every day (Gymnastics BC, 2020). OURS: the
 * exercises, which ones each day, and in rhythmic the feet, the hips and the trunk.
 */
const CARE: Record<Discipline, Lines> = {
  gaf: [["Muñecas: apoyo suave y goma", "2 × 12"], ["Tobillos: equilibrio a una pierna", "2 × 20 s, cada uno"], ["Hombros con goma, girando hacia fuera", "2 × 12"], ["Relevés, con la pierna recta y doblada", "2 × 12"]],
  gam: [["Muñecas: apoyo suave y goma", "2 × 12"], ["Hombros con goma, girando hacia fuera", "2 × 12"], ["Escápulas: subir y bajar los hombros en el apoyo", "2 × 10"], ["Tobillos: equilibrio a una pierna", "2 × 20 s, cada uno"]],
  gr: [["Pies con goma, empujando y hacia fuera", "2 × 12, cada uno"], ["Relevés, con la pierna recta y doblada", "2 × 12"], ["Cadera con goma, a los dos lados", "2 × 12, cada uno"], ["Tronco: boca arriba, alejando brazo y pierna contrarios", "2 × 8, cada lado"]],
};
/** Three in each class, by turns; the last one before competing, only two. */
export const careOf = (sport: Discipline, i: number, eve: boolean): Exercise[] =>
  Array.from({ length: eve ? 2 : 3 }, (_, k) => CARE[sport][k ? 1 + ((k - 1 + i) % (CARE[sport].length - 1)) : 0]!).map(([name, dose]) => ({ side: "prevencion", name, dose }));
/** In the place of strength, when a competition is near: awake, and nothing tired. */
const AWAKE: Record<Discipline, Lines> = {
  gaf: [["Hueco, corto y bien hecho", "2 × 10 s"], ["Plancha lateral", "2 × 15 s, cada lado"], ["Saltos pequeños con los tobillos", "2 × 10"]],
  gam: [["Hueco, corto y bien hecho", "2 × 10 s"], ["Plancha lateral", "2 × 15 s, cada lado"], ["Apoyo en paralelas, hombros abajo", "2 × 10 s"]],
  gr: [["Hueco, corto y bien hecho", "2 × 10 s"], ["Plancha lateral", "2 × 15 s, cada lado"], ["Pierna arriba sin ayuda, sin llegar a cansar", "2 × 5 s, cada una"]],
};
const MEASURED: Record<Discipline, readonly string[]> = {
  gaf: ["Salto de longitud sin carrera", "Carrera de 20 m", "Elevaciones de piernas en suspensión", "Abdominales, 60 s"],
  gam: ["Salto de longitud sin carrera", "Carrera de 20 m", "Elevaciones de piernas en suspensión", "Molinos seguidos"],
  gr: ["Salto de longitud sin carrera", "Equilibrio en relevé", "Abdominales, 60 s", "Comba, 30 s"],
};
/** They compete in three days or less. */
export const closeTo = (meets: ReadonlyArray<{ date: string }>, date: string) => meets.some((meet) => meet.date > date && daysBetween(date, meet.date) <= 3);

/** SOURCED (NSCA, 2009, tables 2 and 3): sets, repetitions and rest of who starts, of who has been at it for some time and of who trains a lot. */
const TABLE = [
  { sets: [1, 2], reps: [10, 15], rest: "1 minuto, o en circuito como un juego" },
  { sets: [2, 3], reps: [8, 12], rest: "1 a 2 minutos" },
  { sets: [3, 4], reps: [6, 10], rest: "2 a 3 minutos" },
] as const;
/** OURS: which line of the table is theirs. By the years they must have been training, and never the last one before 13. */
export const gradeOf = ({ stage, youngest, sport }: { stage: number; youngest: number; sport?: Discipline }): 0 | 1 | 2 =>
  // In rhythmic nobody trains strength with few repetitions and long rests: it stays in the second line, with harder exercises.
  stage < 2 || youngest < 9 ? 0 : stage < 5 || youngest < 13 || sport === "gr" ? 1 : 2;

export interface Moment {
  sport: Discipline;
  stage: number;
  youngest: number;
  period: Period;
  micro: MicroType;
  /** The mesocycle: its place in the year and its name, and which of its weeks this is. */
  meso: number;
  name: string;
  week: number;
  weeks: number;
}

/**
 * How much of the strength is special. SOURCED by period (Tilley): half and half out of season, 70 % once it begins and 80 % when they
 * compete; and by age (Russian standard, order 1136, 2025): more general the less they have been training. OURS: the two together.
 */
export function specialShare({ stage, period, name }: Pick<Moment, "stage" | "period" | "name">): number {
  const base = name === "Introductorio" ? 30 : { general: 50, especial: 70, competitivo: 80, transitorio: 20 }[period];
  const age = stage < 1 ? -15 : stage < 3 ? -5 : stage >= 6 ? 5 : 0;
  return Math.min(85, Math.max(15, base + age));
}

/** Which exercise of each part they begin with. OURS. */
function hardOf(at: Moment, area: Area): number {
  const grade = gradeOf(at);
  // Coming back, everybody does the easy ones; and nobody hangs without help in rhythmic, nor before thirteen.
  if (at.name === "Introductorio" || (at.sport === "gr" && area === "traccion")) return Math.min(1, FIRST[grade]);
  if (grade === 1 && area !== "traccion" && (at.sport === "gr" ? at.stage >= 5 : at.sport === "gam" && area === "empuje")) return 2;
  return FIRST[grade];
}

const between = ([least, most]: readonly [number, number], along: number) => Math.round(least + (most - least) * along);
/** Sets and repetitions of that week. SOURCED: fewer sets in an easy week and near the day, with the same exercises (Gymnastics BC). OURS: up by one or two each week. */
export function doseOf(at: Moment): { general: [number, number]; special: [number, number]; fast: [number, number]; rest: string } {
  const grade = gradeOf(at);
  const { sets, reps, rest } = TABLE[grade];
  const along = at.weeks > 1 ? at.week / (at.weeks - 1) : 1;
  const easy = at.micro === "R" || at.micro === "C" || at.micro === "A";
  const less = (many: number) => Math.max(1, easy ? many - 1 : many);
  if (at.name === "Introductorio") {
    const one: [number, number] = [less(2), between([12, 15], along)];
    return { general: one, special: one, fast: [less(2), 3], rest: TABLE[0].rest };
  }
  const up = between(reps, along);
  return {
    general: {
      general: [less(sets[1]), up] as [number, number],
      especial: [less(Math.max(2, sets[0])), reps[1]] as [number, number],
      competitivo: [sets[0], reps[0]] as [number, number],
      transitorio: [sets[0], reps[1]] as [number, number],
    }[at.period],
    special: {
      general: [less(sets[1]), up] as [number, number],
      especial: [less(sets[1]), between([reps[0], reps[0] + 2], along)] as [number, number],
      competitivo: [less(sets[0] + 1), reps[0]] as [number, number],
      transitorio: [sets[0], reps[1]] as [number, number],
    }[at.period],
    // SOURCED: from one to three sets of three to six, and not until they are tired (NSCA).
    fast: [less(at.period === "transitorio" ? 2 : Math.min(3, sets[1])), at.period === "general" || at.period === "transitorio" ? 3 : 5],
    // SOURCED: when it comes out well, from 5 to 10 % more (NSCA, 2009).
    rest: at.period === "general" && !easy && grade ? `${rest}. Cuando salgan todas bien, algo más difícil o un 5 % más de peso` : rest,
  };
}

/** What is held grows with the year. OURS. */
const HELD = [0.7, 0.85, 1, 1.15] as const;
const textOf = (drill: Drill, [sets, reps]: readonly [number, number], fast: readonly [number, number], grade: 0 | 1 | 2, meso: number) => {
  if (drill.climbs) return sets === 1 ? "1 subida" : `${sets} subidas`;
  if (drill.runs) return `${fast[0]} × 20 m`;
  const [many, one] = drill.fast ? fast : [sets, reps];
  const count = drill.reps ?? Math.min(one, drill.most ?? one, grade ? one : (drill.few ?? one));
  const seconds = drill.hold && Math.max(5, Math.round(drill.hold[grade] * HELD[Math.min(meso, HELD.length - 1)]!));
  return `${many} × ${seconds ? `${seconds} s` : count}${drill.sides ? ", cada lado" : ""}`;
};

/** Minutes that a set takes, with its rest and in pairs: one works while the other rests. OURS. */
const PER_SET = [1.3, 1.45, 1.65] as const;
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** The physical part of one class. */
export function physicalOf(
  at: Moment & {
    /** Which class of the week it is, and how many there are. */
    i: number;
    sessions: number;
    /** They train on two days in a row: what was tired yesterday rests today. */
    split: boolean;
    minutes: number;
    /** What is being worked, from what needs it most to what needs it least. */
    working: readonly string[];
    /** There is room for landings from the box. */
    jumps: boolean;
    /** They compete in three days or less. */
    close: boolean;
    /** That day the tests are done, and not the strength. */
    tests?: boolean;
  }
): { strength: Exercise[]; stretch: Exercise[]; stretching: number; /** Minutes of the physical part, without stretching. */ length: number; jumps: number; rest: string } {
  const { sport, period, minutes, i } = at;
  const grade = gradeOf(at);
  // SOURCED: three times 30 seconds, three days a week (Donti, 2021, gymnasts of 8 to 10), after the class and not just before jumping.
  // SOURCED: in the week of a competition, two short sessions of strength at most (Gymnastics BC). OURS: and none in the three days before. The
  // other days, ten minutes to stay awake and more flexibility, as the same manual asks: that class is shorter.
  const resting = at.micro === "C" && (i > 1 || at.close);
  const stretching = resting ? Math.min(15, Math.max(0, minutes - 10)) : minutes >= 40 ? 15 : minutes >= 25 ? 10 : minutes >= 20 ? 5 : 0;
  const times = stretching >= 15 ? 3 : 2;
  const poses = STRETCH[sport];
  const stretch: Exercise[] = [
    ...Array.from({ length: stretching >= 10 ? 3 : 2 }, (_, k) => poses[k ? 1 + ((k - 1 + i + at.week) % (poses.length - 1)) : 0]!)
      .filter((one, k, all) => all.indexOf(one) === k)
      // A bridge is short and from the shoulders.
      .map((name): Exercise => ({ side: "flexibilidad", name, dose: /^Puente/.test(name) ? `2 × ${grade ? 15 : 10} s` : `${times} × 30 s` })),
    ...(stretching ? [{ side: "flexibilidad" as const, name: ACTIVE, dose: `2 × ${[5, 8, 10][grade]} s` }] : []),
  ];
  const left = minutes - stretching;
  // With a quarter of an hour, three sets of three things are better than four of two.
  const whole = doseOf(at);
  const three = ([sets, reps]: [number, number]): [number, number] => [left < 20 ? Math.min(3, sets) : sets, reps];
  const dose = { ...whole, general: three(whole.general), special: three(whole.special) };

  // OURS which of the FIG's tests: the ones that all of them can do from the first level. The page of the year has the whole list.
  if (at.tests) return { strength: MEASURED[sport].map((name) => ({ side: "tests", name, dose: "lo mejor de 2" })), stretch, stretching, length: minutes - stretching, jumps: 0, rest: "" };

  if (resting) {
    return { strength: AWAKE[sport].map(([name, text]) => ({ side: "prevencion", name, dose: text })), stretch, stretching, length: Math.min(10, minutes - stretching), jumps: 0, rest: "" };
  }

  // SOURCED: first going on without a stop, then 30 seconds with as much rest, and near the day the routines themselves (Gymnastics BC).
  const planned = period === "competitivo" || left < 20 || i > 2 ? 0 : period === "especial" ? (left >= 25 && i < 2 ? 5 : 0) : clamp(Math.round(left / 5), 4, 12);
  const [sets] = dose.special;
  const each = Math.max(sets, dose.general[0]) * PER_SET[grade];
  const many = clamp(Math.round((left - planned) / each), 2, 6 + grade);
  // One exercise for each part of the body is enough of the general: what is over goes to the special.
  const general = clamp(Math.round((many * (100 - specialShare(at))) / 100), 1, Math.min(at.split ? 3 : 4, many - 1));
  const special = many - general;
  const running = planned ? clamp(Math.round(left - many * each), planned, 12) : 0;

  const areas: readonly Area[] = at.split ? (i % 2 ? ["traccion", "tronco", "piernas"] : ["empuje", "piernas", "tronco"]) : ["empuje", "piernas", "traccion", "tronco"];
  // The exercises change with each mesocycle, about every four weeks (SOURCED: Pochini; Gymnastics BC), and not in between.
  const drills = Array.from({ length: general }, (_, k) => {
    const at0 = k + (at.split ? 0 : i * general);
    const area = areas[at0 % areas.length]!;
    return GENERAL[area as keyof typeof GENERAL][hardOf(at, area) + (at.stage < 1 && (area === "empuje" || area === "traccion") ? 0 : (at.meso + Math.floor(k / areas.length)) % 2)]!;
  });
  const able = SPECIAL[sport].filter(({ from = 0, until = 2, jump }) => from <= grade && until >= grade && (!jump || at.jumps));
  const today = able.filter(({ area }) => area === "control" || areas.includes(area));
  // One for each element that is being worked, from the first one down, before a second one for the same.
  const pool: Drill[] = [];
  // Arms, legs and trunk in every class: what the general leaves out goes first.
  for (const part of [["empuje", "traccion"], ["piernas"], ["tronco"]] as ReadonlyArray<readonly Area[]>) {
    if (drills.some(({ area }) => part.includes(area)) || pool.length >= special) continue;
    const mine = able.filter(({ area }) => part.includes(area));
    const own = mine.filter((one) => at.working.some((id) => one.for!.test(id)));
    // By turns: the back is not loaded in every class.
    const helps = own.length ? own[i % own.length] : mine[0];
    if (helps) pool.push(helps);
  }
  const must = pool.length;
  for (const id of at.working) {
    const helps = today.find((one) => one.for!.test(id) && !pool.some(({ why }) => why === one.why));
    if (helps) pool.push(helps);
  }
  for (const one of [...today, ...(today.length < special ? able : [])]) if (!pool.includes(one)) pool.push(one);
  const shift = at.split ? Math.floor(i / 2) : i;
  const others = pool.slice(must);
  const free = Math.min(special, pool.length) - must;
  const chosen = [...pool.slice(0, must), ...Array.from({ length: Math.min(free, others.length) }, (_, k) => others[(k + shift * free) % others.length]!)];

  const strength: Exercise[] = [
    ...drills.map((one): Exercise => ({ side: "general", name: one.name, dose: textOf(one, dose.general, dose.fast, grade, at.meso) })),
    ...chosen.map((one): Exercise => ({ side: "especial", name: (grade ? undefined : one.easier) ?? one.name, dose: textOf(one, dose.special, dose.fast, grade, at.meso), why: one.why })),
    ...(running
      ? [
          {
            side: "resistencia" as const,
            name: period === "especial" ? "Comba o circuito, 30 s de trabajo y 30 s de descanso" : grade ? "Carrera suave o comba, sin parar" : "Juego de correr, sin parar",
            dose: `${running} min`,
          },
        ]
      : []),
  ];
  return { strength, stretch, stretching, length: left, jumps: chosen.some(({ jump }) => jump) ? dose.fast[0] * dose.fast[1] : 0, rest: dose.rest };
}

// ---------- The year of the physical preparation

/** What the physical work is for. In our words, from Cano and Moreira (2014), Pochini and Gymnastics BC (2020). */
const AIMS: Record<"vuelta" | Period, string> = {
  vuelta: "Todo el cuerpo, sin peso y con buena postura",
  general: "Ganar fuerza: la carga sube cada semana, y una de cada cuatro baja",
  especial: "Llevar esa fuerza a los elementos: gestos parecidos, pocos y rápidos",
  competitivo: "Mantener: menos series con la misma dificultad, y llegar descansados",
  transitorio: "Descansar moviéndose: otros deportes, nadar, jugar",
};

export interface PhysicalBlock {
  /** Coming back is a part of the general period with doses of its own. */
  part: "vuelta" | Period;
  /** First and last week. */
  from: number;
  to: number;
  aim: string;
  special: number;
  general: string;
  specific: string;
  fast: string;
  rest: string;
}
const range = (one: number, other: number) => (one === other ? `${one}` : `${Math.min(one, other)} a ${Math.max(one, other)}`);
/** The year in five lines: in each one, the doses of its mesocycles from the first week to the last. */
export function physicalYear(
  who: Pick<Moment, "sport" | "stage" | "youngest">,
  mesos: ReadonlyArray<{ n: number; name: string; period: Period; weeks: readonly number[] }>
): PhysicalBlock[] {
  const out: PhysicalBlock[] = [];
  for (const { n, name, period, weeks } of mesos) {
    const part = name === "Introductorio" ? "vuelta" : period;
    const last = out.at(-1);
    if (last?.part === part) {
      last.to = weeks.at(-1)!;
      continue;
    }
    const at = (week: number): Moment => ({ ...who, period, micro: "O", meso: n, name, week, weeks: Math.max(2, weeks.length) });
    const [first, end] = [doseOf(at(0)), doseOf(at(Math.max(2, weeks.length) - 1))];
    const said = (key: "general" | "special" | "fast") => `${range(first[key][0], end[key][0])} × ${range(first[key][1], end[key][1])}`;
    out.push({ part, from: weeks[0]!, to: weeks.at(-1)!, aim: AIMS[part], special: specialShare({ stage: who.stage, period, name }), general: said("general"), specific: said("special"), fast: said("fast"), rest: first.rest });
  }
  return out;
}
