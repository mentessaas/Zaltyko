import {
  BLOCK_CONTENT_MAX,
  BLOCKS_MAX,
  PLAN_FOCUS_MAX,
  type BlockKind,
  type PlanApparatus,
} from "@/modules/session-plans/domain/session-plan";

import { buildMacroSeason, type MacroAnswers, type SeasonWeek } from "./answers";
import type { Period } from "./macro";
import { sessionsOf, type Block, type Session } from "./micro";
import type { App } from "./programme";
import { artText, doseOf, MICRO_WORDS, namesText, PERIOD_WORDS, PHASE_WORDS, routineText } from "./words";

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
    blocks: Array<{ kind: BlockKind; discipline: "gaf" | null; apparatus: PlanApparatus | null; content: string; durationMinutes: number }>;
  };
}

const APPARATUS: Record<App, PlanApparatus> = { VT: "vault", UB: "uneven_bars", BB: "beam", FX: "floor" };

export function macroDay(answers: MacroAnswers, date: string, classMinutes: number): MacroDay | null {
  const { weeks } = buildMacroSeason(answers);
  const week = weeks.find(({ dates }) => dates.includes(date));
  const session = week && sessionsOf(week.plan, week.n).find((one) => one.date === date);
  if (!week || !session) return null;
  const minutes = lengthOf(session);
  const level = week.plan.input.level;
  return {
    kind: "macro",
    title: `Microciclo ${week.n + 1}, ${MICRO_WORDS[week.micro!].toLowerCase()}`,
    text: `Período ${PERIOD_WORDS[week.period!].toLowerCase()}, mesociclo ${week.plan.mesos[week.meso!]!.name.toLowerCase()}.${session.eve ? " Última clase antes de competir: activación y sin cansar." : session.rehearsal ? " Ensayo: los cuatro aparatos, seguidos y con alguien que puntúe." : ""}`,
    level: level.name,
    period: week.period!,
    session,
    other: minutes === classMinutes ? null : minutes,
    plan: planOf(session, week, level.name),
  };
}

export const lengthOf = ({ warm, physical, art, calm, blocks }: Session) =>
  warm + physical + art + calm + blocks.reduce((sum, { minutes }) => sum + minutes, 0);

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

function blockLines({ app, work, half, full, without, unseen, pending }: Block): string[] {
  return [
    ...(half || full ? [`· ${routineText({ half, full })}${without.length ? `, todavía sin ${namesText(without)}` : ""}`] : []),
    ...(unseen.length ? [`· Solo con un 3 marcado: ${namesText(unseen)}`] : []),
    ...(pending.length ? ["· Requisitos de composición: elige tú los elementos"] : []),
    ...work.map((one) => `· ${one.code ? `${one.code}: ` : ""}${one.names.join(" + ")}, ${doseOf(app, one)}. ${PHASE_WORDS[one.phase]}${one.how ? `, ${one.how}` : ""}`),
  ];
}

/** The session, part by part, as she would write it. */
function planOf(session: Session, week: SeasonWeek, level: string): MacroDay["plan"] {
  const plain = { discipline: null, apparatus: null };
  const blocks = [
    ...packed({ ...plain, kind: "warmup", durationMinutes: session.warm }, [session.eve ? `Activación, sin cansar. ${session.basics}` : session.basics]),
    ...session.blocks.flatMap((block) =>
      packed({ kind: "technique", discipline: "gaf", apparatus: APPARATUS[block.app], durationMinutes: block.minutes }, blockLines(block))
    ),
    ...(session.art ? packed({ ...plain, kind: "choreography", durationMinutes: session.art }, [artText(week.period)]) : []),
    ...(session.physical
      ? packed({ ...plain, kind: "conditioning", durationMinutes: session.physical }, session.strength.map(({ name, dose }) => `· ${name}, ${dose}`))
      : []),
    ...packed({ ...plain, kind: "cooldown", durationMinutes: session.calm }, ["Vuelta a la calma"]),
  ];
  const kind = `Microciclo ${week.n + 1}, ${MICRO_WORDS[week.micro!].toLowerCase()}`;
  return { title: `${level}, ${kind.toLowerCase()}`, focus: `Macrociclo. ${kind}. ${PERIOD_WORDS[week.period!]}`.slice(0, PLAN_FOCUS_MAX), blocks: blocks.slice(0, BLOCKS_MAX) };
}
