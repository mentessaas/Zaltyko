/**
 * The physical preparation of one class: the general one (the whole body, whatever the sport), the special one (what the elements of that
 * week ask for) and the flexibility. SOURCED marks what comes from a document that was opened; OURS, what is only a proposal.
 */
import type { MicroType, Period } from "./macro";

export type Discipline = "gaf" | "gam" | "gr";
/** What each exercise is there for. */
export type Side = "general" | "especial" | "resistencia" | "prevencion" | "flexibilidad";
export interface Exercise {
  side: Side;
  name: string;
  dose: string;
  /** Of the special ones: what it prepares. */
  why?: string;
}
type Area = "empuje" | "traccion" | "piernas" | "tronco";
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
  /** Counted in climbs. */
  climbs?: boolean;
  /** From which grade on, and up to which one. */
  from?: 1 | 2;
  until?: 0 | 1;
  /** The elements it helps with. */
  for?: RegExp;
  why?: string;
}

/** OURS: the exercises of each part of the body, from easy to hard. The parts are SOURCED (Gymnastics BC, 2020; NSCA, 2009). */
const GENERAL: Record<Area, readonly Drill[]> = {
  empuje: [
    { name: "Flexiones con las manos en un banco", area: "empuje" },
    { name: "Flexiones con las rodillas apoyadas", area: "empuje" },
    { name: "Flexiones de brazos", area: "empuje" },
    { name: "Flexiones con los pies en alto", area: "empuje" },
  ],
  traccion: [
    { name: "Remo tumbado bajo una barra", area: "traccion" },
    { name: "Dominadas con goma", area: "traccion" },
    { name: "Dominadas con goma, bajando en tres segundos", area: "traccion" },
    { name: "Dominadas", area: "traccion" },
  ],
  piernas: [
    { name: "Sentadillas", area: "piernas" },
    { name: "Subidas al banco a una pierna", area: "piernas", sides: true },
    { name: "Zancadas caminando", area: "piernas", sides: true },
    { name: "Sentadilla a una pierna, con apoyo", area: "piernas", sides: true },
  ],
  tronco: [
    { name: "Plancha frontal", area: "tronco", hold: [15, 30, 40] },
    { name: "Puente de glúteos a una pierna", area: "tronco", sides: true },
    { name: "Plancha lateral", area: "tronco", hold: [10, 20, 30], sides: true },
    { name: "Elevaciones de tronco boca abajo", area: "tronco" },
  ],
};

const SHAPES: Drill = { name: "Hueco y arco", area: "tronco", hold: [15, 25, 35], for: /./, why: "la línea del cuerpo" };
const LEG_LIFTS = { name: "Elevaciones de piernas en espaldera", area: "tronco" } as const;
const STRAIGHT_PULL = { name: "Tirón con los brazos rectos y goma", area: "traccion" } as const;
const ROPE = { name: "Trepa de cuerda", area: "traccion", climbs: true, from: 1 } as const;
const BLOCKING = { name: "Repulsión de hombros en pino, junto a la pared", area: "empuje", fast: true, from: 1 } as const;
const BOX = { name: "Saltos al cajón con recepción", area: "piernas", fast: true, jump: true } as const;
const HANDSTAND = { name: "Pino contra la pared", area: "empuje", hold: [15, 25, 40] } as const;
const PRESS = { name: "Subida a pino con fuerza, piernas abiertas", area: "empuje", from: 2 } as const;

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
    { name: "Pierna arriba sin ayuda", area: "piernas", hold: [5, 8, 10], sides: true, for: /serie|pasaje|zancada|lanz|mant|galope/, why: "la danza" },
    { ...ROPE, for: /kippe|subir|vuelo|imp-/, why: "la tracción" },
    { ...PRESS, for: /quinta|vert|molino|acro/, why: "las verticales con control" },
    SHAPES,
  ],
  gam: [
    { name: "Molinos con los pies en el cubo", area: "empuje", for: /mph-|molino/, why: "los molinos" },
    { ...HANDSTAND, until: 0, for: /pino|vertical|quinta|mvt-|cambio/, why: "las verticales" },
    { ...HANDSTAND, name: "Pino en paralelas bajas", from: 1, for: /pino|vertical|quinta|mvt-|cambio/, why: "las verticales" },
    { name: "Apoyo en anillas, con los brazos extendidos", area: "empuje", hold: [5, 10, 15], for: /msr-(apoyo|angulo|subida|pollo|pino|libre|dominacion|olimpico)/, why: "el apoyo en anillas" },
    { name: "Ángulo en paralelas", area: "tronco", hold: [5, 8, 12], for: /angulo|-v$|-90|olimpico|sentado/, why: "los ángulos" },
    { ...LEG_LIFTS, for: /kippe|vela|-90|vuelo|canaria|-v$/, why: "la vela y el kippe" },
    { name: "Fondos en paralelas", area: "empuje", for: /mpb-|msr-(subida|apoyo)/, why: "el apoyo en paralelas" },
    { ...STRAIGHT_PULL, for: /kippe|libre|disl|moy|molino|salon/, why: "el kippe, el libre y las dislocaciones" },
    { ...ROPE, name: "Trepa de cuerda, sin piernas", for: /subida|kippe|canaria|msr-|mhb-/, why: "la tracción" },
    { ...BOX, for: /batida|rondada|mortal|mvt-|paloma|salida|doble|pirueta/, why: "la batida y las recepciones" },
    { ...BLOCKING, for: /mvt-|flic|paloma|rondada/, why: "la repulsión en salto y en suelo" },
    { ...PRESS, from: 1, for: /olimpico|subir-pino|quinta/, why: "el Olímpico" },
    { name: "Subida a fuerza con goma", area: "traccion", from: 1, for: /subida|dominacion/, why: "la subida a fuerza" },
    { name: "Plancha agrupada en paralelas bajas", area: "empuje", hold: [5, 5, 8], from: 2, for: /dominacion|olimpico|pollo/, why: "la fuerza en anillas" },
    SHAPES,
  ],
  gr: [
    { name: "Pierna arriba sin ayuda, delante, al lado y atrás", area: "piernas", hold: [5, 8, 10], sides: true, for: /gb-|gr-/, why: "los equilibrios y las rotaciones" },
    { name: "Relevés a una pierna", area: "piernas", sides: true, for: /gb-|gr-/, why: "los equilibrios y las rotaciones" },
    { name: "Saltos pequeños seguidos, solo con los tobillos", area: "piernas", for: /gj-/, why: "los saltos" },
    { name: "Zancadas seguidas, con impulso", area: "piernas", fast: true, from: 1, for: /gj-/, why: "los saltos" },
    { name: "Elevaciones de tronco, boca abajo", area: "tronco", for: /gb-|gj-|gr-|gw-/, why: "las flexiones de tronco" },
    { name: "Abdominales en V", area: "tronco", for: /gj-|gk-/, why: "los saltos y las rotaciones de los riesgos" },
    { name: "Equilibrio en relevé, con los ojos cerrados", area: "piernas", hold: [5, 8, 12], sides: true, for: /gb-|gr-/, why: "los equilibrios" },
    { name: "Lanzamientos de balón ligero, sentada", area: "empuje", fast: true, for: /ga-|gk-|gc-/, why: "los lanzamientos" },
    { name: "Pino contra la pared", area: "empuje", hold: [5, 8, 10], for: /gk-/, why: "los elementos preacrobáticos" },
    { ...SHAPES, why: "la postura" },
  ],
};

/** The FIG measures all of them, in the three disciplines. OURS which ones each day. */
const STRETCH: Record<Discipline, readonly string[]> = {
  gaf: ["Spagat derecho, izquierdo y frontal", "Puente con los hombros abiertos", "Flexión de tronco, piernas juntas", "Hombros, con las manos en la espaldera"],
  gam: ["Hombros atrás, con la pica", "Spagat derecho, izquierdo y frontal", "Flexión de tronco, piernas juntas y abiertas", "Puente con los hombros abiertos"],
  gr: ["Spagat derecho, izquierdo y frontal", "Puente, abriendo los hombros", "Cadera de delante, a los dos lados", "Flexión de tronco, piernas juntas"],
};
const ACTIVE = "Pierna arriba sin ayuda, justo después de estirar";
const PREVENT: Record<Discipline, ReadonlyArray<readonly [string, string]>> = {
  gaf: [["Muñecas, apoyo suave y goma", "2 × 12"], ["Hombros con goma, girando hacia fuera", "2 × 12"], ["Tobillos, equilibrio a una pierna", "2 × 20 s"]],
  gam: [["Muñecas, apoyo suave y goma", "2 × 12"], ["Hombros con goma, girando hacia fuera", "2 × 12"], ["Tobillos, equilibrio a una pierna", "2 × 20 s"]],
  gr: [["Tobillos y pies con goma", "2 × 12"], ["Cadera con goma, a los dos lados", "2 × 12"], ["Plancha lateral", "2 × 15 s"]],
};

/** SOURCED (NSCA, 2009, tables 2 and 3): sets, repetitions and rest of who starts, of who has been at it for some time and of who trains a lot. */
const TABLE = [
  { sets: [1, 2], reps: [10, 15], rest: "1 minuto" },
  { sets: [2, 3], reps: [8, 12], rest: "1 a 2 minutos" },
  { sets: [3, 4], reps: [6, 10], rest: "2 a 3 minutos" },
] as const;
/** OURS: which line of the table is theirs. By the years they must have been training, and never the last one before 13. */
export const gradeOf = ({ stage, youngest }: { stage: number; youngest: number }): 0 | 1 | 2 =>
  stage < 2 || youngest < 9 ? 0 : stage < 5 || youngest < 13 ? 1 : 2;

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
    fast: [less(Math.min(3, sets[1])), at.period === "general" ? 3 : 5],
    rest,
  };
}

const textOf = (drill: Drill, [sets, reps]: readonly [number, number], fast: readonly [number, number], grade: 0 | 1 | 2) => {
  if (drill.climbs) return sets === 1 ? "1 subida" : `${sets} subidas`;
  const [many, one] = drill.fast ? fast : [sets, reps];
  return `${many} × ${drill.hold ? `${drill.hold[grade]} s` : one}${drill.sides ? ", cada lado" : ""}`;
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
  }
): { strength: Exercise[]; stretch: Exercise[]; stretching: number; jumps: number; rest: string } {
  const { sport, period, minutes, i } = at;
  const grade = gradeOf(at);
  // SOURCED: three times 30 seconds, three days a week (Donti, 2021, gymnasts of 8 to 10), after the class and not just before jumping.
  const stretching = minutes >= 40 ? 15 : minutes >= 25 ? 10 : minutes >= 20 ? 5 : 0;
  const times = stretching >= 15 ? 3 : 2;
  const poses = STRETCH[sport];
  const stretch: Exercise[] = [
    ...Array.from({ length: stretching >= 10 ? 3 : 2 }, (_, k) => poses[k ? 1 + ((k - 1 + i + at.week) % (poses.length - 1)) : 0]!)
      .filter((one, k, all) => all.indexOf(one) === k)
      .map((name): Exercise => ({ side: "flexibilidad", name, dose: `${times} × 30 s` })),
    ...(stretching ? [{ side: "flexibilidad" as const, name: ACTIVE, dose: `2 × ${[5, 8, 10][grade]} s` }] : []),
  ];
  const left = minutes - stretching;
  // With a quarter of an hour, three sets of three things are better than four of two.
  const whole = doseOf(at);
  const three = ([sets, reps]: [number, number]): [number, number] => [left < 20 ? Math.min(3, sets) : sets, reps];
  const dose = { ...whole, general: three(whole.general), special: three(whole.special) };

  // SOURCED: in the week of a competition, two short sessions of strength at most (Gymnastics BC). The other days, what looks after the joints.
  if (at.micro === "C" && i > 1) {
    return { strength: PREVENT[sport].map(([name, text]) => ({ side: "prevencion", name, dose: text })), stretch, stretching, jumps: 0, rest: "" };
  }

  // SOURCED: first going on without a stop, then 30 seconds with as much rest, and near the day the routines themselves (Gymnastics BC).
  const planned = period === "competitivo" || left < 20 || i > 2 ? 0 : period === "especial" ? (left >= 25 && i < 2 ? 5 : 0) : clamp(Math.round(left / 5), 4, 12);
  const [sets] = dose.special;
  const each = Math.max(sets, dose.general[0]) * PER_SET[grade];
  const many = clamp(Math.round((left - planned) / each), 2, 6 + grade);
  // One exercise for each part of the body is enough of the general: what is over goes to the special.
  const general = clamp(Math.round((many * (100 - specialShare(at))) / 100), 1, Math.min(4, many - 1));
  const special = many - general;
  const running = planned ? clamp(Math.round(left - many * each), planned, 12) : 0;

  const areas: readonly Area[] = at.split ? (i % 2 ? ["traccion", "tronco"] : ["empuje", "piernas"]) : ["empuje", "piernas", "traccion", "tronco"];
  // The exercises change with each mesocycle, about every four weeks (SOURCED: Pochini; Gymnastics BC), and not in between.
  const drills = Array.from({ length: general }, (_, k) => {
    const at0 = k + (at.split ? 0 : i * general);
    return GENERAL[areas[at0 % areas.length]!][grade + ((at.meso + Math.floor(k / areas.length)) % 2)]!;
  });
  const able = SPECIAL[sport].filter(({ from = 0, until = 2, jump }) => from <= grade && until >= grade && (!jump || at.jumps));
  const today = able.filter(({ area }) => areas.includes(area));
  // One for each element that is being worked, from the first one down, before a second one for the same.
  const pool: Drill[] = [];
  for (const id of at.working) {
    const helps = today.find((one) => one.for!.test(id) && !pool.some(({ why }) => why === one.why));
    if (helps) pool.push(helps);
  }
  for (const one of [...today, ...(today.length < special ? able : [])]) if (!pool.includes(one)) pool.push(one);
  const shift = at.split ? Math.floor(i / 2) : i;
  const chosen = Array.from({ length: Math.min(special, pool.length) }, (_, k) => pool[(k + shift * special) % pool.length]!).filter((one, k, all) => all.indexOf(one) === k);

  const strength: Exercise[] = [
    ...drills.map((one): Exercise => ({ side: "general", name: one.name, dose: textOf(one, dose.general, dose.fast, grade) })),
    ...chosen.map((one): Exercise => ({ side: "especial", name: one.name, dose: textOf(one, dose.special, dose.fast, grade), why: one.why })),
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
  return { strength, stretch, stretching, jumps: chosen.some(({ jump }) => jump) ? dose.fast[0] * dose.fast[1] : 0, rest: dose.rest };
}

// ---------- The year of the physical preparation, mesocycle by mesocycle

/** What the physical work is for in each mesocycle. In our words, from Cano and Moreira (2014), Pochini and Gymnastics BC (2020). */
const AIMS: Record<string, string> = {
  Introductorio: "Volver poco a poco: todo el cuerpo, sin peso y con buena postura",
  "Básico desarrollador": "Ganar fuerza: la carga sube cada semana",
  "Básico estabilizador": "Asentar la fuerza: la carga deja de subir y el cuerpo la asimila",
  "Preparatorio de control": "Llevar la fuerza a los elementos: gestos parecidos, pocos y rápidos",
  Precompetitivo: "Mantener: menos series, con la misma dificultad",
  Competitivo: "Llegar con fuerza y descansados: lo justo para no perderla",
  Recuperación: "Descansar moviéndose: otros deportes, nadar, jugar",
};
export const aimOf = (name: string) => AIMS[name] ?? AIMS["Básico desarrollador"]!;

export interface PhysicalBlock {
  n: number;
  name: string;
  period: Period;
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
/** Each mesocycle, with its doses from its first week to its last. */
export function physicalYear(
  who: Pick<Moment, "sport" | "stage" | "youngest">,
  mesos: ReadonlyArray<{ n: number; name: string; period: Period; weeks: readonly number[] }>
): PhysicalBlock[] {
  return mesos.map(({ n, name, period, weeks }) => {
    const at = (week: number): Moment => ({ ...who, period, micro: "O", meso: n, name, week, weeks: weeks.length });
    const [first, last] = [doseOf(at(0)), doseOf(at(weeks.length - 1))];
    const said = (key: "general" | "special" | "fast") => `${range(first[key][0], last[key][0])} × ${range(first[key][1], last[key][1])}`;
    return { n, name, period, from: weeks[0]!, to: weeks.at(-1)!, aim: aimOf(name), special: specialShare({ stage: who.stage, period, name }), general: said("general"), specific: said("special"), fast: said("fast"), rest: first.rest };
  });
}
