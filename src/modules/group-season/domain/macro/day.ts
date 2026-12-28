import {
  BLOCK_CONTENT_MAX,
  BLOCKS_MAX,
  PLAN_FOCUS_MAX,
  type BlockKind,
  type PlanApparatus,
} from "@/modules/session-plans/domain/session-plan";

import { buildMacroSeason, type MacroAnswers, type MacroSeason, type SeasonWeek } from "./answers";
import type { Period } from "./macro";
import { lengthOf, sessionsOf, type Block, type Session } from "./micro";
import type { Exercise } from "./physical";
import type { App, Level, Sport } from "./programme";
import { RHYTHMIC_WORDS, type RhythmicApparatus } from "./programme-rhythmic";
import { artText, doseOf, MICRO_WORDS, namesText, PERIOD_WORDS, phaseText, rehearsalText, routineText, SIDE_WORDS } from "./words";

/** What the macrocycle has for one class, ready to be put in its plan. */
export interface MacroDay {
  kind: "macro";
  title: string;
  text: string;
  level: string;
  period: Period;
  session: Session;
  /** What the session of the macrocycle lasts, when the class does not last the same. */
  other: number | null;
  plan: {
    title: string;
    focus: string;
    blocks: Array<{ kind: BlockKind; discipline: Sport | null; apparatus: PlanApparatus | null; content: string; durationMinutes: number }>;
  };
}

const APPARATUS: Partial<Record<App, PlanApparatus>> = {
  VT: "vault",
  UB: "uneven_bars",
  BB: "beam",
  FX: "floor",
  PH: "pommel_horse",
  SR: "rings",
  PB: "parallel_bars",
  HB: "high_bar",
  DB: "freehand",
};
const HELD: Record<RhythmicApparatus, PlanApparatus> = { libres: "freehand", cuerda: "rope", aro: "hoop", pelota: "ball", mazas: "clubs", cinta: "ribbon" };
/** Of rhythmic, the apparatus of that routine, or the first one of the group. */
function apparatusOf({ app, label }: Block, { exercises, handles }: Pick<Level, "exercises" | "handles">): PlanApparatus | null {
  const mine = app === "AP" ? handles : exercises;
  const held = (Object.keys(HELD) as RhythmicApparatus[]).find((one) => (label ? label.endsWith(RHYTHMIC_WORDS[one].toLowerCase()) : mine?.[0] === RHYTHMIC_WORDS[one]));
  return APPARATUS[app] ?? (held ? HELD[held] : null);
}

/** The year of the same answers is made once, however many days are asked of it. */
const years = new WeakMap<MacroAnswers, MacroSeason>();
export function macroDay(answers: MacroAnswers, date: string, classMinutes: number): MacroDay | null {
  if (!years.has(answers)) years.set(answers, buildMacroSeason(answers));
  const { weeks } = years.get(answers)!;
  const week = weeks.find(({ dates }) => dates.includes(date));
  const session = week && sessionsOf(week.plan, week.n).find((one) => one.date === date);
  if (!week || !session) return null;
  const minutes = lengthOf(session);
  const level = week.plan.input.level;
  return {
    kind: "macro",
    title: `Microciclo ${week.n + 1}, ${MICRO_WORDS[week.micro!].toLowerCase()}`,
    text: `Período ${PERIOD_WORDS[week.period!].toLowerCase()}, mesociclo ${week.plan.mesos[week.meso!]!.name.toLowerCase()}.${session.eve ? " Última clase antes de competir: activación y sin cansar." : session.rehearsal ? ` ${rehearsalText(session)}.` : ""}`,
    level: level.name,
    period: week.period!,
    session,
    other: minutes === classMinutes ? null : minutes,
    plan: planOf(session, week, level),
  };
}

export { lengthOf };

type Part = MacroDay["plan"]["blocks"][number];

/** Lines in as few parts as they fit in, with the minutes shared between them. */
function packed(part: Omit<Part, "content">, lines: readonly string[]): Part[] {
  const texts: string[] = [];
  for (const line of lines) {
    const whole = line.slice(0, BLOCK_CONTENT_MAX);
    const joined = texts.length ? `${texts.at(-1)}\n${whole}` : whole;
    if (texts.length && joined.length <= BLOCK_CONTENT_MAX) texts[texts.length - 1] = joined;
    else texts.push(whole);
  }
  const each = Math.floor(part.durationMinutes / texts.length);
  return texts.map((content, i) => ({ ...part, content, durationMinutes: i ? each : part.durationMinutes - each * (texts.length - 1) }));
}

function blockLines(block: Block, sport: Sport): string[] {
  const { app, label, note, parts, work, half, full, without, unseen, pending } = block;
  return [
    ...(note ? [`· ${label ? `${label}. ` : ""}${note}`] : []),
    ...(half || full || parts ? [`· ${routineText(block)}${without.length ? `, sin ${namesText(without)}` : ""}`] : []),
    ...(unseen.length ? [`· Solo con un 3 marcado: ${namesText(unseen)}`] : []),
    ...(pending.length ? ["· Requisitos de composición: elige tú los elementos"] : []),
    ...work.map((one) => `· ${one.code ? `${one.code}: ` : ""}${one.names.join(" + ")}, ${doseOf(app, one)}. ${phaseText(one.phase, sport)}${one.how ? `, ${one.how}` : ""}`),
  ];
}

const doses = (all: readonly Exercise[]) =>
  all.map(({ side, name, dose }, i) => `${side !== all[i - 1]?.side ? `${SIDE_WORDS[side]}\n` : ""}· ${name}, ${dose}`);

/** The special one apart from the rest, each with its minutes. */
function conditioning({ physical, strength }: Session): Part[] {
  if (!physical) return [];
  const special = strength.filter(({ side }) => side === "especial");
  const rest = strength.filter(({ side }) => side !== "especial");
  const own = special.length ? Math.max(1, Math.round((physical * special.length) / strength.length)) : 0;
  const part = { discipline: null, apparatus: null, kind: "conditioning" as const };
  return [
    ...(rest.length ? packed({ ...part, durationMinutes: physical - own }, doses(rest)) : []),
    ...(special.length ? packed({ ...part, durationMinutes: rest.length ? own : physical }, doses(special)) : []),
  ];
}

/** The session, part by part, as she would write it. */
function planOf(session: Session, week: SeasonWeek, level: Level): MacroDay["plan"] {
  const plain = { discipline: null, apparatus: null };
  const { sport } = session;
  const art = session.art ? packed({ ...plain, kind: "choreography", durationMinutes: session.art }, [artText(week.period, sport), ...(session.barre ?? []).map(({ name, dose }) => `· ${name}, ${dose}`)]) : [];
  const blocks = [
    ...packed({ ...plain, kind: "warmup", durationMinutes: session.warm }, [
      ...session.checks,
      session.eve ? `Activación, sin cansar. ${session.basics}` : session.basics,
      ...doses(session.care),
    ]),
    // In rhythmic the barre opens the class (Laffranchi, 2005; Monteiro, 2000).
    ...(sport === "gr" ? art : []),
    ...session.blocks.flatMap((block) =>
      packed({ kind: "technique", discipline: sport, apparatus: apparatusOf(block, level), durationMinutes: block.minutes }, blockLines(block, sport))
    ),
    ...(sport === "gr" ? [] : art),
    ...conditioning(session),
    ...packed({ ...plain, kind: session.stretch.length ? "flexibility" : "cooldown", durationMinutes: session.calm }, [...session.stretch.map(({ name, dose }) => `· ${name}, ${dose}`), "Vuelta a la calma"]),
  ];
  const kind = `Microciclo ${week.n + 1}, ${MICRO_WORDS[week.micro!].toLowerCase()}`;
  return { title: `${level.name}, ${kind.toLowerCase()}`, focus: `Macrociclo. ${kind}. ${PERIOD_WORDS[week.period!]}`.slice(0, PLAN_FOCUS_MAX), blocks: blocks.slice(0, BLOCKS_MAX) };
}
