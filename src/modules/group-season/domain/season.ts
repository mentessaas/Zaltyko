/**
 * The season of one group, made by rules (docs/producto/temporada-del-grupo.md). Pure: same request, same season.
 *
 * It says WHAT is worked on and WHEN, never how many hours: those are the club's. What to learn and in which order comes
 * from the library of exercises (`before`) and from what the federation asks for at each level. Numbers that no manual
 * gives are marked OURS, and the page says so. Most of the rules come from two cold readings with a head coach's eye.
 */
import { buildClass, buildClassWith, goalsFor, maxGoals, type ClassDraft } from "@/modules/class-builder/domain/build-class";
import { EXERCISES, type Exercise, type ExerciseLevel } from "@/modules/class-builder/domain/exercises";
import { ASKED, NO_CARD, ROUTINE, type Own, type Series } from "./levels";

export type Who = "peques" | "iniciacion" | "base1" | "base2" | "base3";
export type Place = "suelo" | "barra" | "paralelas" | "salto";
/** How hard the week is: 0 no classes, 1 easy, 2 normal, 3 strong. */
export type Load = 0 | 1 | 2 | 3;
export type StageKind = "jugar" | "aprender" | "partes" | "entero" | "competir" | "descanso" | "seguir";

export interface SeasonRequest {
  who: Who;
  from: string;
  to: string;
  /** The competition, or the day the families come. */
  main: string | null;
  trials: readonly string[];
  off: ReadonlyArray<{ from: string; to: string; name: string }>;
  /** 1 Monday … 7 Sunday. */
  days: readonly number[];
  minutes: number;
  girls: number;
  youngest: number;
  /** What already comes out when the season starts. */
  known: readonly string[];
  /** What she would like to come out this season, when nobody asks for anything. */
  wish: readonly string[];
  /** «Ya sale», and the day she said it: it changes what comes after, and never the weeks behind. */
  out: Readonly<Record<string, string>>;
  /** «Todavía no»: one more block with it, each time. */
  more: Readonly<Record<string, number>>;
  /**
   * The answers changed on this day, with the year already going: what comes before is over and is not planned again,
   * and `known` and `started` are what there was by then.
   */
  since: string | null;
  /** Things without a card that had already been started. */
  started: readonly string[];
}

export interface SeasonClass {
  date: string;
  goals: string[];
  /** Something the level asks for and has no card: she puts it. */
  own?: Own;
  /** What each one can show on the day the families come. */
  show?: string[];
  /** Four apparatus, as on the day: with greetings, turns and people watching. */
  rehearsal?: boolean;
  /** Apparatus of the routine that day, and what is joined in each one. */
  routine?: Array<{ place: Place; join: string[] }>;
}

export interface SeasonWeek {
  n: number;
  monday: string;
  sunday: string;
  load: Load;
  stage: StageKind;
  block: number | null;
  classes: SeasonClass[];
  /** Name of the holiday when there is no class. */
  off?: string;
  /** Before the answers changed: it is over, and what was done then is in the plans of its classes. */
  over?: boolean;
  short?: boolean;
  back?: boolean;
  review?: boolean;
  first?: boolean;
  main?: boolean;
  trial?: string;
  rehearsal?: boolean;
  /** From here on, at the height they compete at. */
  height?: boolean;
  /** Who competes, and with what help. */
  decide?: boolean;
  /** Little ones: something of this week, or what they choose. */
  play?: "nuevo" | "volver" | "repetir" | "ensenar";
  /** Little ones, what they can choose from: at most one thing that needs the coach, and the rest alone. */
  choose?: string[];
}

export interface BlockGoal {
  id: string;
  kind: "nuevo" | "sigue" | "repaso" | "siguiente";
  /** It is asked for in the competition, or she wants it. */
  asked: boolean;
}

export interface SeasonBlock {
  n: number;
  from: string;
  to: string;
  stage: StageKind;
  weeks: number[];
  goals: BlockGoal[];
  /** Started in this block. */
  own: Own[];
}

export interface Season {
  weeks: SeasonWeek[];
  blocks: SeasonBlock[];
  /** What is asked for, or she wants, and there is no time for, with the steps that are still missing. */
  later: Array<{ id: string; steps: string[] }>;
  /** Of what has no card, what there is no time to start. */
  ownLater: Own[];
  /** What has to wait more than two months for its turn: too many things for so few days. */
  waits: string[];
  /** Weeks with class before the day. */
  before: number;
  level: ExerciseLevel;
  hours: number;
  warnings: Array<"horas" | "pocas" | "ensayo" | "nivel">;
  /** The week in which each thing was taken as learnt, and each one without a card as started. For `reached`. */
  learntIn: ReadonlyMap<string, number>;
  startedIn: ReadonlyMap<string, number>;
}

export { ASKED } from "./levels";
export const LEVEL: Record<Who, ExerciseLevel> = { peques: 1, iniciacion: 2, base1: 3, base2: 3, base3: 3 };
const NEXT: Partial<Record<Who, Who>> = { base1: "base2", base2: "base3" };
/** In the order they compete. */
const PLACES = ["salto", "paralelas", "barra", "suelo"] as const;

const by = new Map(EXERCISES.map((one) => [one.id, one]));
export const card = (id: string): Exercise => by.get(id)!;
export const placeOf = (id: string): Place => {
  const { way } = card(id);
  return way === "barra" || way === "paralelas" || way === "salto" ? way : "suelo";
};

/** OURS. Rolling is the way out of a handstand that goes over: it comes first. */
const ALSO: Record<string, readonly string[]> = { "pin-pared": ["rod-adelante"], "rue-lateral": ["rod-adelante"] };
export const stepsOf = (id: string): readonly string[] => [...card(id).before, ...(ALSO[id] ?? [])];
/** OURS. The ones that take twice as long: they need her hands, and somebody turns upside down or goes round. */
const LONG = new Set(["pin-pared", "pin-suelo", "pin-voltereta", "rue-lateral", "rue-rondada", "rod-atras", "par-subida", "par-vuelta-atras", "bar-vertical", "bar-rondada"]);
const units = (id: string) => (LONG.has(id) ? 2 : 1);
const upsideDown = (id: string) => (["pino", "rueda"].includes(card(id).way) && id !== "rue-antesalto") || ["stl-pino-caer", "bar-vertical", "bar-rondada"].includes(id);

/** OURS. Nobody is held, nobody hangs and nobody turns upside down: it is learnt alongside the rest. */
const light = (id: string) => !upsideDown(id) && !Object.keys(card(id).hands).length && !card(id).near?.length;

/** OURS. Six things at once at most; three of them new, one of those upside down; each one three times or more. */
const MOST = 6;
const MOST_NEW = 3;
const LEAST_TIMES = 3;

/** OURS. An easy week is two thirds of the class, and one with new things five sixths: the rest is for play. */
export const minutesOf = (minutes: number, load: Load): number =>
  load === 3 || load === 0 ? minutes : Math.max(30, Math.round((minutes * (load === 1 ? 2 / 3 : 5 / 6)) / 5) * 5);

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
export const plus = (date: string, days: number) => iso(at(date) + days * DAY);
export const weekday = (date: string) => ((new Date(at(date)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (date: string) => plus(date, 1 - weekday(date));

/** Everything that has to come out before, itself included. */
export function withSteps(ids: Iterable<string>): Set<string> {
  const all = new Set<string>();
  const put = (id: string) => {
    if (all.has(id) || !by.has(id)) return;
    stepsOf(id).forEach(put);
    all.add(id);
  };
  for (const id of ids) put(id);
  return all;
}

/** Cuts a run of weeks in pieces of about `size`. */
function cut(run: number[], size: number, least: number): number[][] {
  const pieces = Math.max(1, Math.min(Math.round(run.length / size), Math.floor(run.length / least) || 1));
  return Array.from({ length: pieces }, (_, i) =>
    run.slice(Math.round((i * run.length) / pieces), Math.round(((i + 1) * run.length) / pieces)));
}

/** A class is always the same for the same question: it is not built twice. */
const memo = new Map<string, boolean>();

export function buildSeason(request: SeasonRequest): Season {
  const level = LEVEL[request.who];
  const competes = Boolean(ASKED[request.who]);
  const isOff = (date: string) => request.off.find((one) => date >= one.from && date <= one.to);
  const days = [...request.days].sort((a, b) => a - b);

  // ---------- 1. The weeks there are
  const weeks: SeasonWeek[] = [];
  for (let monday = mondayOf(request.from); monday <= request.to; monday = plus(monday, 7)) {
    const all = days.map((day) => plus(monday, day - 1)).filter((date) => date >= request.from && date <= request.to);
    const open = all.filter((date) => !isOff(date));
    weeks.push({
      n: weeks.length,
      monday,
      sunday: plus(monday, 6),
      load: open.length ? 2 : 0,
      stage: "aprender",
      block: null,
      classes: open.map((date) => ({ date, goals: [] })),
      ...(open.length ? {} : { off: all.map(isOff).find(Boolean)?.name ?? "Sin clase" }),
      ...(open.length && open.length * 2 < days.length ? { short: true } : {}),
    });
  }
  const has = (week: SeasonWeek | undefined) => Boolean(week?.classes.length);
  /** The first week that is planned. */
  const sinceAt = request.since ? Math.max(0, weeks.findIndex(({ sunday }) => sunday >= request.since!)) : 0;
  weeks.slice(0, sinceAt).forEach((week) => (week.over = true));
  weeks.forEach((week, i) => {
    if (!has(week)) return;
    let gap = 0;
    for (let j = i - 1; j >= 0 && !has(weeks[j]); j -= 1) gap += 1;
    // Two weeks or more without a normal one is a long holiday.
    if (gap >= 2 || (gap >= 1 && weeks[i - gap - 1]?.short)) week.back = true;
  });
  const indexOf = (date: string | null) => (date ? weeks.findIndex(({ monday, sunday }) => date >= monday && date <= sunday) : -1);
  const mainAt = indexOf(request.main);
  if (mainAt >= 0) weeks[mainAt]!.main = true;
  for (const trial of request.trials) {
    const i = indexOf(trial);
    if (i >= 0) weeks[i]!.trial = trial;
  }
  const slow = (week: SeasonWeek) => Boolean(week.first || week.back || week.short);

  // ---------- 2. Backwards from the day: whole routines, joining, and before that learning
  const training = weeks.filter(has).map(({ n }) => n);
  const lead = mainAt >= 0 ? training.filter((n) => n < mainAt) : training;
  const stageOf = new Map<number, StageKind>();
  if (request.who === "peques") weeks.forEach(({ n }) => stageOf.set(n, "jugar"));
  else if (competes && mainAt >= 0) {
    // OURS for a short season: the routine never takes more than 55 % of it. With time, it is set 11 weeks before (weak source).
    const routine = lead.length < 7 ? lead.length : Math.min(11, Math.round(lead.length * 0.55));
    const parts = lead.length - routine;
    let whole = lead.length - Math.max(1, Math.round((routine * 5) / 11));
    // The first time they compete, they have done whole routines for two weeks.
    const trial = lead.findIndex((n) => weeks[n]!.trial);
    if (trial >= parts + 2) whole = Math.min(whole, Math.max(parts + 1, trial - 2));
    lead.forEach((n, i) => stageOf.set(n, i >= whole ? "entero" : i >= parts ? "partes" : "aprender"));
    stageOf.set(mainAt, "competir");
    training.filter((n) => n > mainAt).forEach((n, i) => stageOf.set(n, i < 2 ? "descanso" : "seguir"));
  }
  let last: StageKind = stageOf.get(training[0] ?? 0) ?? "aprender";
  weeks.forEach((week) => (week.stage = last = stageOf.get(week.n) ?? last));
  if (!competes && request.who !== "peques" && has(weeks[mainAt])) weeks[mainAt]!.stage = "competir";
  if (training.length && !request.since && weeks[training[0]!]!.stage === "aprender") weeks[training[0]!]!.first = true;

  // ---------- 3. What there is to learn, and what each thing opens
  const goalIds = goalsFor(level).flatMap(({ exercises }) => exercises.map(({ id }) => id));
  const isGoal = new Set(goalIds);
  const way = (ids: readonly string[]) => [...withSteps(ids)].filter((id) => isGoal.has(id));
  const asked = ASKED[request.who] ?? [];
  const needsHer = (id: string) => Object.keys(card(id).hands).length > 0 || Boolean(card(id).near?.includes(level));
  const wish = competes || request.who === "peques" ? [] : request.wish.filter((id) => isGoal.has(id));
  const dream = new Set(way(wish));
  const wanted = competes ? way(asked) : goalIds;
  const after = NEXT[request.who] ? way(ASKED[NEXT[request.who]!]!).filter((id) => !wanted.includes(id)) : [];
  const all = [...wanted, ...after];
  const path = new Map<string, number>();
  const ahead = (id: string): number => {
    if (!path.has(id)) {
      path.set(id, 0);
      path.set(id, units(id) + Math.max(0, ...all.filter((other) => stepsOf(other).includes(id)).map(ahead)));
    }
    return path.get(id)!;
  };
  all.forEach(ahead);
  const important = new Set([...asked, ...wish]);
  const done = withSteps(request.known);
  const learntIn = new Map<string, number>();
  const learnt = (id: string, n: number) => {
    done.add(id);
    if (!learntIn.has(id)) learntIn.set(id, n);
  };
  const marked = new Map<string, string>();
  for (const [id, date] of Object.entries(request.out)) {
    for (const one of withSteps([id])) if (!marked.has(one) || date < marked.get(one)!) marked.set(one, date);
  }
  /** She had already said by the end of that week that it comes out. */
  const isMarked = (id: string, n: number) => marked.has(id) && marked.get(id)! <= weeks[n]!.sunday;
  const left = new Map<string, number>();
  const need = (id: string) => Math.max(1, units(id) + (request.more[id] ?? 0));
  /** Week in which each thing was last done, as a goal, as the step before one or inside the routine. */
  const touched = new Map<string, number>();
  const waits = new Set<string>();
  const touch = (id: string, n: number) => {
    // Two months without a turn is said, not hidden.
    if (asked.includes(id) && done.has(id) && n <= mainAt && n - (touched.get(id) ?? 0) > 9) waits.add(id);
    // As the step before another one it is done too, but less: it counts as if it had been two weeks ago.
    stepsOf(id).forEach((one) => touched.set(one, Math.max(n - 2, touched.get(one) ?? -1)));
    touched.set(id, n);
  };
  const since = (id: string) => touched.get(id) ?? -1;
  const isReady = (id: string) => stepsOf(id).every((step) => done.has(step) || !isGoal.has(step) || !all.includes(step));
  /** The library goes from easy to hard inside each family: at most the next two of each one are open. */
  const isNext = (id: string, from: readonly string[]) =>
    goalIds.filter((one) => from.includes(one) && card(one).way === card(id).way && !done.has(one)).indexOf(id) < 2;
  const familyAt = new Map<string, number>();
  const placeAt = new Map<Place, number>();

  function fits(goals: readonly string[], load: Load): boolean {
    const minutes = minutesOf(request.minutes, load);
    const key = [level, minutes, request.girls, ...goals].join();
    if (memo.size > 20_000) memo.clear();
    if (!memo.has(key)) memo.set(key, !buildClass({ level, minutes, girls: request.girls, goals }).later.length);
    return memo.get(key)!;
  }
  const most = (week: SeasonWeek) => maxGoals(minutesOf(request.minutes, week.load), level);

  const blocks: SeasonBlock[] = [];
  const open = (stage: StageKind, of: number[]): SeasonBlock => {
    const block: SeasonBlock = { n: blocks.length, from: weeks[of[0]!]!.monday, to: weeks[of.at(-1)!]!.sunday, stage, weeks: of, goals: [], own: [] };
    blocks.push(block);
    of.forEach((n) => (weeks[n]!.block = block.n));
    return block;
  };
  /** Weeks of one stage, cut in blocks and where there is a long holiday. */
  const pieces = (stage: StageKind, when: (n: number) => boolean, size: number, least: number): number[][] => {
    const runs: number[][] = [];
    for (const n of training) {
      if (weeks[n]!.stage !== stage || weeks[n]!.over || !when(n)) continue;
      const run = runs.at(-1);
      if (run && !weeks[n]!.back) run.push(n);
      else runs.push([n]);
    }
    return runs.flatMap((run) => cut(run, size, least));
  };

  /** What already comes out, the longest without doing it first, one of each apparatus in turn. */
  function comesOut(): string[] {
    const line = goalIds.filter((id) => done.has(id)).sort((one, other) =>
      Number(important.has(other)) - Number(important.has(one)) || since(one) - since(other) || goalIds.indexOf(other) - goalIds.indexOf(one));
    const out: string[] = [];
    for (let i = 0; out.length < line.length; i += 1) {
      for (const place of PLACES) {
        const id = line.filter((one) => placeOf(one) === place)[i];
        if (id) out.push(id);
      }
    }
    return out;
  }

  // ---------- 4. Learning
  const own = [...(NO_CARD[request.who] ?? [])];
  /** Started already, and the last week of each one. They take turns like everything else. */
  const ownAt = new Map<Own, number>();
  const ownTimes = new Map<Own, number>();
  const startedIn = new Map<string, number>();
  for (const one of own.filter(({ id }) => request.started.includes(id))) {
    own.splice(own.indexOf(one), 1);
    ownAt.set(one, sinceAt - 2);
    ownTimes.set(one, LEAST_TIMES);
  }
  const didOwn = (one: Own, n: number) => {
    ownAt.set(one, n);
    ownTimes.set(one, (ownTimes.get(one) ?? 0) + 1);
    if (!startedIn.has(one.id)) startedIn.set(one.id, n);
  };
  /** The next ones whose step before already comes out. */
  const start = (many: number): Own[] => {
    const next = own.filter(({ needs }) => (needs ?? []).every((id) => done.has(id))).slice(0, many);
    next.forEach((one) => own.splice(own.indexOf(one), 1));
    return next;
  };
  const ownOld = (n: number, except: readonly Own[] = []) =>
    [...ownAt.keys()].filter((one) => !except.includes(one) && ownAt.get(one)! < n - 1).sort((a, b) => ownAt.get(a)! - ownAt.get(b)!)[0];
  /** In one week: what is new, once each, and one of the old ones in another class. */
  const ownIn = (week: SeasonWeek, fresh: readonly Own[]) =>
    slow(week) ? Math.min(1, ownAt.size) : Math.min(week.classes.length, fresh.length + (ownAt.size > 0 ? 1 : 0));
  function learn(stage: "aprender" | "seguir", when: (n: number) => boolean = () => true) {
    const parts = pieces(stage, when, 4, 2);
    parts.forEach((piece, index) => {
      const block = open(stage, piece);
      const list = piece.map((n) => weeks[n]!);
      // Easy, the last week of each block, to see what comes out, and the first one after a holiday. Never three strong in a row.
      let row = 0;
      list.forEach((week, i) => {
        const end = i === list.length - 1 && list.length > 1;
        if (!has(weeks[week.n - 1])) row = 0;
        week.load = slow(week) || end ? 1 : row % 3 === 0 ? 2 : 3;
        row = week.load === 1 ? 0 : row + 1;
        if (end) week.review = true;
      });
      const before = weeks[piece.at(-1)!]!.n + 1 === mainAt || training.find((n) => n > piece.at(-1)!) === mainAt;

      // What the level asks for and has no card has a date too.
      if (stage === "aprender") block.own = start(Math.min(2, Math.max(1, days.length - 1), Math.ceil(own.length / Math.max(1, parts.length - index))));
      const work = list.filter((week) => !slow(week));
      const slots = work.reduce((sum, week) => sum + week.classes.length * most(week) - ownIn(week, block.own), 0);
      const room = Math.min(MOST, slots > 0 ? Math.max(1, Math.floor(slots / LEAST_TIMES)) : 0);
      const chosen: BlockGoal[] = [];
      const count = (place: Place) => chosen.filter(({ id }) => placeOf(id) === place).length;
      const cap = (place: Place) => (place === "suelo" ? Math.ceil(room / 2) : Math.max(1, Math.ceil(room / 3)));
      const put = (id: string, kind: BlockGoal["kind"]) => chosen.push({ id, kind, asked: important.has(id) });
      const learning = () => chosen.filter(({ kind }) => kind !== "repaso").length;
      // Room for what already comes out: without it, it is lost.
      const keep = room >= 6 ? 2 : room >= 4 ? 1 : 0;
      const last = stage === "aprender" && competes && mainAt >= 0 && index === parts.length - 1 && parts.length > 1;
      const canStart = (id: string) =>
        !(last && !left.has(id) && chosen.some((one) => one.kind === "nuevo")) && learning() < room - keep && (light(id) || chosen.filter((one) => (one.kind === "nuevo" || one.kind === "siguiente") && !light(one.id)).length < MOST_NEW) &&
        count(placeOf(id)) < cap(placeOf(id)) &&
        !(upsideDown(id) && chosen.some((one) => one.kind !== "repaso" && one.kind !== "sigue" && upsideDown(one.id)));
      for (const id of [...left.keys()]) if (chosen.length < room) put(id, "sigue");
      const waiting = (from: readonly string[]) =>
        from.filter((id) => !done.has(id) && !left.has(id) && !chosen.some((one) => one.id === id) && isReady(id) && isNext(id, from))
          .sort((one, other) =>
            competes
              ? Number(light(other) && asked.includes(other)) - Number(light(one) && asked.includes(one)) || ahead(other) - ahead(one) || goalIds.indexOf(one) - goalIds.indexOf(other)
              : (familyAt.get(card(one).way) ?? -1) - (familyAt.get(card(other).way) ?? -1) || goalIds.indexOf(one) - goalIds.indexOf(other));
      const old = (place?: Place) =>
        goalIds.filter((id) => done.has(id) && (!competes || asked.includes(id)) && (!place || placeOf(id) === place) && !chosen.some((one) => one.id === id))
          .sort((one, other) => since(one) - since(other) || goalIds.indexOf(other) - goalIds.indexOf(one));

      // The next level: once they have competed, or when all of this one already comes out and there are classes to spare.
      const further = () => stage === "seguir" || (wanted.every((id) => done.has(id)) && room === MOST && days.length > 2 && learning() < 2);
      // What she wants, once it comes out, does not leave: at least every other block, and all of it just before the day.
      for (const id of wish) {
        if (done.has(id) && !chosen.some((one) => one.id === id) && chosen.length < room && (before || !blocks[block.n - 1]?.goals.some((one) => one.id === id))) put(id, "repaso");
      }
      // The way to it has half of the places.
      for (const id of waiting([...dream]).sort((one, other) => ahead(other) - ahead(one))) {
        if (learning() < Math.ceil(room / 2) && canStart(id)) put(id, "nuevo");
      }
      // One of each apparatus, the one longest without it first: something new, or what they knew.
      for (const place of [...PLACES].sort((one, other) => (placeAt.get(one) ?? -1) - (placeAt.get(other) ?? -1))) {
        if (chosen.length >= room || count(place)) continue;
        const next = waiting(wanted).find((id) => placeOf(id) === place && canStart(id));
        const beyond = further() ? waiting(after).find((id) => placeOf(id) === place && canStart(id)) : undefined;
        if (next) put(next, "nuevo");
        else if (beyond) put(beyond, "siguiente");
        else if (old(place).length && ((competes && room >= 5) || (placeAt.get(place) ?? -1) < block.n - 1)) put(old(place)[0]!, "repaso");
      }
      for (const id of waiting(wanted)) {
        if (chosen.length >= room - Math.max(0, keep - chosen.filter(({ kind }) => kind === "repaso").length) || !canStart(id)) continue;
        if (!competes && chosen.some((one) => card(one.id).way === card(id).way)) continue;
        put(id, "nuevo");
      }
      for (const id of waiting(after)) if (further() && chosen.length < room - keep && canStart(id)) put(id, "siguiente");
      for (const id of old()) if (chosen.length < room && count(placeOf(id)) < cap(placeOf(id))) put(id, "repaso");
      for (const id of old()) if (chosen.length < room) put(id, "repaso");

      const { seen, again } = share(list, chosen, block.own, comesOut());
      block.goals = [...chosen.filter(({ kind }) => kind !== "repaso"), ...again.map((id) => ({ id, kind: "repaso" as const, asked: important.has(id) }))];
      block.goals.forEach(({ id }) => placeAt.set(placeOf(id), block.n));
      for (const { id, kind } of chosen) {
        if (kind === "repaso") continue;
        familyAt.set(card(id).way, block.n);
        // Seen once or never does not count as worked on.
        const rest = (left.get(id) ?? need(id)) - (seen.get(id)! < 2 ? 0 : 1);
        if (rest <= 0 || isMarked(id, piece.at(-1)!)) {
          left.delete(id);
          learnt(id, piece.at(-1)!);
        } else left.set(id, rest);
      }
    });
  }

  /**
   * Which day each thing goes: never twice the same day, new things twice as often, and apparatus mixed. What is repeated
   * is not always the same: each time, of that apparatus, what has been longest without a turn.
   */
  function share(list: SeasonWeek[], chosen: readonly BlockGoal[], extra: readonly Own[], quiet: readonly string[]) {
    const seen = new Map(chosen.map(({ id }) => [id, 0]));
    const again = new Set<string>();
    // What is only a step of something that already comes out is not repeated: the good version is.
    const inside = new Set(goalIds.filter((id) => done.has(id)).flatMap((id) => [...withSteps([id])].filter((step) => step !== id)));
    const know = goalIds.filter((id) => done.has(id) && (competes ? asked.includes(id) : !inside.has(id)));
    const turnOf = ({ id, kind }: BlockGoal, goals: readonly string[], load: Load): string | undefined =>
      kind !== "repaso" || wish.includes(id)
        ? [id].find(() => !goals.includes(id) && fits([...goals, id], load))
        : know.filter((one) => !goals.includes(one) && !chosen.some((other) => other.kind !== "repaso" && other.id === one))
            .sort((a, b) => waited(a, goals) - waited(b, goals) || goalIds.indexOf(b) - goalIds.indexOf(a)).find((one) => fits([...goals, one], load));
    // The oldest first, as if it were three weeks younger when that apparatus is already in the class, and before
    // everything when the apparatus has been out for three weeks.
    const waited = (id: string, goals: readonly string[]) => {
      const place = placeOf(id);
      const out = Math.max(...goalIds.filter((one) => placeOf(one) === place).map(since)) < now - 3;
      // What is upside down gets cold sooner: it goes first.
      return since(id) - (upsideDown(id) ? 2 : 0) + (goals.some((one) => placeOf(one) === place) ? 3 : 0) - (out ? 40 : 0);
    };
    let now = 0;
    let before: readonly string[] = [];
    let turn = 0;
    for (const week of list) {
      now = week.n;
      const calmly = Boolean(week.first || week.back);
      const queue = calmly || week.short ? [] : [...extra];
      // One of the old ones each week; two when they have been waiting for a month.
      for (let k = 0; k < (calmly || week.short ? 1 : 2) && queue.length < week.classes.length; k += 1) {
        const old = ownOld(week.n, [...extra, ...queue]);
        if (old && (k === 0 || week.n - ownAt.get(old)! >= 4)) queue.push(old);
      }
      // The first week, and the one after a long holiday: nothing new, only what they already knew.
      const calm = (week.first || week.back) && quiet.length > 0;
      week.classes.forEach((one, i) => {
        const goals: string[] = [];
        if (queue[i]) {
          one.own = queue[i];
          didOwn(queue[i]!, week.n);
        }
        const room = Math.max(one.own ? 0 : 1, most(week) - (one.own ? 1 : 0));
        if (calm) {
          for (let k = 0; k < quiet.length && goals.length < room; k += 1) {
            const id = quiet[turn++ % quiet.length]!;
            if (!goals.includes(id) && fits([...goals, id], week.load)) goals.push(id);
          }
        } else {
          const cost = ({ id, kind }: BlockGoal) =>
            seen.get(id)! * (kind === "repaso" ? 2 : 1) + (goals.some((other) => placeOf(other) === placeOf(id)) ? 1.2 : 0) + (before.includes(id) ? 0.5 : 0) + (kind === "repaso" ? 0.1 : 0);
          const used = new Set<string>();
          while (goals.length < room) {
            const next = chosen.filter(({ id }) => !used.has(id)).sort((x, y) => cost(x) - cost(y))
              .map((slot) => ({ slot, id: turnOf(slot, goals, week.load) })).find(({ id }) => id);
            if (!next) break;
            used.add(next.slot.id);
            seen.set(next.slot.id, seen.get(next.slot.id)! + 1);
            if (next.slot.kind === "repaso") again.add(next.id!);
            goals.push(next.id!);
          }
        }
        if (!goals.length && !one.own) goals.push(...quiet.filter((id) => fits([id], week.load)).slice(0, 1));
        if (calm) goals.forEach((id) => again.add(id));
        goals.forEach((id) => touch(id, week.n));
        one.goals = goals;
        before = goals;
      });
    }
    return { seen, again: [...again] };
  }

  // ---------- 5. The routine: joining, and whole
  const series = ROUTINE[request.who] ?? [];
  const joinedAt = new Map<Series, number>();
  let joins = 0;
  let pointer = 0;
  let gone = 0;
  function routine(of: readonly number[], missing: readonly string[]): Map<string, number> {
    const seen = new Map<string, number>();
    const whole = !of.length || weeks[of[0]!]!.stage !== "partes";
    for (const n of of) {
      const week = weeks[n]!;
      for (const one of week.classes) {
        // Every week the four apparatus, two in each class. All of them on the last day before competing, on the day that is
        // done as if it were the real one, and with only one class a week.
        const last = one === week.classes.at(-1);
        one.rehearsal = last && week.rehearsal;
        const four = whole && last && (week.main || week.rehearsal || week.classes.length === 1);
        const places = four ? [...PLACES] : [PLACES[pointer++ % 4]!, PLACES[pointer++ % 4]!];
        const order = [...places].sort((a, b) => PLACES.indexOf(a) - PLACES.indexOf(b));
        one.routine = order.map((place) => {
          const line = series.filter((item) => item.place === place);
          const began = (item: Series) => (item.own ?? []).every((id) => [...ownTimes].some(([one, times]) => one.id === id && times >= LEAST_TIMES));
          const did = (item: Series) => {
            item.ids.filter((id) => done.has(id)).forEach((id) => touch(id, n));
            [...ownAt.keys()].filter((one) => item.own?.includes(one.id)).forEach((one) => ownAt.set(one, n));
          };
          if (whole) {
            line.forEach(did);
            return { place, join: [] };
          }
          // Nothing is joined that has not come out alone.
          const good = line.filter((item) => item.ids.every((id) => done.has(id)) && began(item));
          // The two that have been longest without being joined.
          const two: Series[] = good.sort((x, y) => (joinedAt.get(x) ?? -1) - (joinedAt.get(y) ?? -1) || line.indexOf(x) - line.indexOf(y)).slice(0, 2);
          two.sort((x, y) => line.indexOf(x) - line.indexOf(y)).forEach((item) => joinedAt.set(item, (joins += 1)));
          two.forEach(did);
          return { place, join: two.map(({ text }) => text) };
        });
        // One thing apart: what is still missing every other class, or what has been longest without a turn of its own.
        const apart = missing.length && !slow(week) && gone++ % 2 === 0
          ? [missing[(gone >> 1) % missing.length]!]
          : [];
        // What has no card and no joining has reached, by itself and in place of the exercise apart.
        const young = [...ownAt.keys()].find((one) => ownTimes.get(one) !== undefined ? ownTimes.get(one)! < LEAST_TIMES : true);
        const alone1 = !whole && !apart.length ? young ?? ownOld(n) : undefined;
        if (alone1 && (alone1 === young || ownAt.get(alone1)! < n - 2)) {
          one.own = alone1;
          didOwn(alone1, n);
          one.goals = [];
          continue;
        }
        const ready = comesOut().filter((id) => (!asked.some((item) => done.has(item)) || asked.includes(id)) && places.includes(placeOf(id)));
        const alone = [...(ready.length ? ready : comesOut())].sort((a, b) => since(a) - since(b) || (aloneAt.get(a) ?? -1) - (aloneAt.get(b) ?? -1));
        one.goals = four ? [] : [...apart, ...alone].filter((id) => fits([id], week.load)).slice(0, 1);
        one.goals.forEach((id) => {
          aloneAt.set(id, n);
          seen.set(id, (seen.get(id) ?? 0) + 1);
          touch(id, n);
          if (missing.includes(id) && seen.get(id)! >= LEAST_TIMES * (left.get(id) ?? need(id))) learnt(id, n);
        });
      }
    }
    return seen;
  }
  const aloneAt = new Map<string, number>();

  // ---------- 6. Fill the year in order
  let later: Season["later"] = [];
  let ownLeft: Own[] = [];
  const missingNow = () =>
    [...important].filter((id) => !done.has(id)).map((id) => ({ id, steps: way([id]).filter((step) => step !== id && !done.has(step)) }));

  if (request.who === "peques") playing();
  else if (!competes) {
    learn("aprender", (n) => mainAt < 0 || n < mainAt);
    if (has(weeks[mainAt]) && !weeks[mainAt]!.over) {
      later = missingNow();
      const day = weeks[mainAt]!;
      const block = open("competir", [mainAt]);
      day.load = 1;
      // What she wanted first, and then what came out last. Before the day, once more; on the day, only showing it.
      const show = [...wish.filter((id) => done.has(id)), ...[...done].filter((id) => isGoal.has(id)).reverse()].filter((id, i, line) => line.indexOf(id) === i).slice(0, 5);
      let k = 0;
      for (const one of day.classes) {
        if (one.date === request.main || (one === day.classes.at(-1) && !day.classes.some(({ date }) => date === request.main))) {
          one.show = show;
          show.forEach((id) => touch(id, mainAt));
          continue;
        }
        for (let tries = 0; one.goals.length < most(day) && tries < show.length; tries += 1) {
          const id = show[k++ % show.length]!;
          if (!one.goals.includes(id) && fits([...one.goals, id], 1)) one.goals.push(id);
        }
        one.goals.forEach((id) => touch(id, mainAt));
      }
      const pass = lead.at(-1);
      if (pass !== undefined && weeks[pass]!.review) weeks[pass]!.rehearsal = true;
      block.goals = show.map((id) => ({ id, kind: "repaso", asked: important.has(id) }));
    }
    learn("aprender", (n) => mainAt >= 0 && n > mainAt);
    if (!has(weeks[mainAt])) later = missingNow();
  } else if (mainAt < 0) learn("aprender");
  else {
    learn("aprender");
    for (const stage of ["partes", "entero"] as const) {
      const of = training.filter((n) => weeks[n]!.stage === stage && !weeks[n]!.over);
      if (stage === "entero") later = missingNow();
      if (!of.length) continue;
      const block = open(stage, of);
      // While they join, what is missing goes on apart. With whole routines, nothing new.
      const missing = stage === "partes"
        ? wanted.filter((id) => !done.has(id) && isReady(id)).sort((one, other) => Number(left.has(other)) - Number(left.has(one)) || ahead(other) - ahead(one)).slice(0, 2)
        : [];
      block.goals = missing.map((id) => ({ id, kind: left.has(id) ? "sigue" : "nuevo", asked: asked.includes(id) }));
      if (stage === "partes") {
        block.own = start(Math.min(2, days.length));
        block.own.forEach((one) => ownAt.set(one, of[0]! - 1));
        ownLeft = own.splice(0);
      }
      loads(of);
      const seen = routine(of, missing);
      for (const id of missing) {
        const rest = (left.get(id) ?? need(id)) - Math.floor((seen.get(id) ?? 0) / LEAST_TIMES);
        if (rest <= 0 || isMarked(id, of.at(-1)!)) {
          left.delete(id);
          learnt(id, of.at(-1)!);
        } else left.set(id, rest);
      }
      if (stage === "partes") ownLeft.push(...[...ownTimes].filter(([one, times]) => times < LEAST_TIMES && !ownLeft.includes(one)).map(([one]) => one));
    }
    if (!training.some((n) => weeks[n]!.stage === "entero")) later = missingNow();
    if (has(weeks[mainAt]) && !weeks[mainAt]!.over) {
      open("competir", [mainAt]);
      weeks[mainAt]!.load = 1;
      routine([mainAt], []);
    }
    const rest = training.filter((n) => weeks[n]!.stage === "descanso" && !weeks[n]!.over);
    if (rest.length) open("descanso", rest);
    rest.forEach((n) => (weeks[n]!.load = 1));
    learn("seguir");
    const height = training.find((n) => weeks[n]!.stage === "partes" && !slow(weeks[n]!));
    if (height !== undefined) weeks[height]!.height = true;
    const decide = training.find((n) => weeks[n]!.stage === "entero");
    if (decide !== undefined) weeks[decide]!.decide = true;
  }

  /** Backwards from the day: normal, two strong and an easy one. A holiday is already the easy one. */
  function loads(of: readonly number[]) {
    const back = lead.filter((n) => weeks[n]!.stage === "partes" || weeks[n]!.stage === "entero").reverse();
    let k = 0;
    for (const n of back) {
      const week = weeks[n]!;
      if (n + 1 < mainAt && !has(weeks[n + 1])) k = 0;
      if (of.includes(n)) {
        week.load = slow(week) ? 1 : ([2, 3, 3, 1] as const)[k % 4]!;
        if ((week.trial || !has(weeks[n - 1])) && week.load === 3) week.load = 2;
        const next = back[back.indexOf(n) - 1];
        // As if it were the day: the week before the first competition, and two of the last ones.
        if (week.stage === "entero" && !week.trial && (weeks[next ?? -1]?.trial || k === 1 || k === 2) && week.load > 1) week.rehearsal = true;
      }
      k += 1;
    }
    const start = weeks[back.at(-1) ?? -1];
    if (start && of.includes(start.n) && start.load === 1 && !slow(start)) start.load = 2;
  }

  /** The little ones: one movement a week, blocks of about eight, and at the end what they liked. */
  function playing() {
    const ways = goalsFor(1).map(({ exercises }) => exercises.map(({ id }) => id));
    const step = ways.map(() => 0);
    let turn = 0;
    const ever: string[] = [];
    for (const piece of pieces("jugar", () => true, 8, 5)) {
      const block = open("jugar", piece);
      const played: string[] = [];
      piece.forEach((n, i) => {
        const week = weeks[n]!;
        // Nobody counts how hard it is: the whole class, every week.
        week.load = 3;
        const from = piece.length - i;
        week.play = piece.length > 3 && from === 1 ? "ensenar" : piece.length > 3 && from === 2 ? "repetir" : week.back && ever.length ? "volver" : "nuevo";
        const two = maxGoals(request.minutes, 1) > 1;
        if (week.play === "nuevo") {
          const line = ways[turn % ways.length]!;
          // OURS: each movement comes back once before the next one of its family.
          const id = line[Math.min(Math.floor(step[turn % ways.length]! / 2), line.length - 1)]!;
          step[turn % ways.length]! += 1;
          turn += 1;
          const old = played.at(-1) ?? ever.at(-1);
          week.classes.forEach((one) => (one.goals = two && old && old !== id && fits([id, old], 3) ? [id, old] : [id]));
          if (!played.includes(id)) block.goals.push({ id, kind: ever.includes(id) ? "sigue" : "nuevo", asked: false });
          played.push(id);
          ever.push(id);
        } else if (week.play === "volver") week.classes.forEach((one) => {
          const both = [...new Set(ever.slice(-3))].slice(two ? -2 : -1);
          one.goals = fits(both, 3) ? both : both.slice(-1);
        });
        // Nobody knows in September what they will like: they choose.
        else {
          const alone = [...new Set([...played, ...ever])].filter((id) => !needsHer(id));
          week.choose = [...alone.slice(0, 4), ...[...new Set(played)].filter(needsHer).slice(-1)];
        }
      });
    }
  }

  const hours = (days.length * request.minutes) / 60;
  return {
    weeks,
    blocks: blocks.sort((one, other) => one.weeks[0]! - other.weeks[0]!).map((block, n) => {
      block.weeks.forEach((w) => (weeks[w]!.block = n));
      return { ...block, n };
    }),
    later,
    ownLater: ownLeft,
    waits: [...waits],
    learntIn,
    startedIn,
    before: lead.filter((n) => !weeks[n]!.over).length,
    level,
    hours,
    warnings: [
      ...(hours > request.youngest ? (["horas"] as const) : []),
      ...(competes && mainAt >= 0 && !request.since && lead.length < 7 ? (["pocas"] as const) : []),
      ...(competes && mainAt >= 0 && later.length * 2 > asked.length ? (["nivel"] as const) : []),
      ...(weeks.some(({ trial, stage }) => trial && stage !== "entero") ? (["ensayo"] as const) : []),
    ],
  };
}

/** The class of one day, with the same builder as «Prepárame la clase». What an easy week leaves out is free time. */
export function classOf(request: SeasonRequest, goals: readonly string[], load: Load, others = 0): ClassDraft {
  const minutes = minutesOf(request.minutes, load);
  const draft = buildClassWith({ level: LEVEL[request.who], minutes, girls: request.girls, goals }, others);
  return { ...draft, free: draft.free + request.minutes - minutes };
}

/** What comes out and what had been started by a day: what the year goes on from when the answers change. */
export function reached(request: SeasonRequest, season: Season, day: string): { known: string[]; started: string[] } {
  const now = season.weeks.findIndex(({ sunday }) => sunday >= day);
  const before = (when: number) => now < 0 || when < now;
  const known = withSteps([...request.known, ...Object.keys(request.out), ...[...season.learntIn].filter(([, n]) => before(n)).map(([id]) => id)]);
  return {
    known: EXERCISES.map(({ id }) => id).filter((id) => known.has(id)),
    started: [...new Set([...request.started, ...[...season.startedIn].filter(([, n]) => before(n)).map(([id]) => id)])],
  };
}

/** What the season has for one day, or null when that day is not one of its classes or is already behind the last change. */
export function dayOf(season: Season, date: string): { week: SeasonWeek; one: SeasonClass } | null {
  const week = season.weeks.find(({ monday, sunday, over }) => !over && date >= monday && date <= sunday);
  const one = week?.classes.find((each) => each.date === date);
  return week && one ? { week, one } : null;
}
