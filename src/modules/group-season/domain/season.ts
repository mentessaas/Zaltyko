/**
 * The season of a group that does not compete, made by rules (docs/producto/temporada-del-grupo.md). Pure: same request,
 * same season. The one of a group that competes comes from its programme, and it is in `macro/`.
 *
 * It says WHAT is worked on and WHEN, never how many hours: those are the club's. What to learn and in which order comes
 * from the library of exercises (`before`). Numbers that no manual gives are marked OURS, and the page says so. Most of
 * the rules come from two cold readings with a head coach's eye.
 */
import { buildClass, goalsFor, maxGoals, type ClassDraft } from "@/modules/class-builder/domain/build-class";
import { EXERCISES, type Exercise, type ExerciseLevel } from "@/modules/class-builder/domain/exercises";
import { mondayOf, plus, weekday } from "./dates";

export type Who = "peques" | "iniciacion";
export type Place = "suelo" | "barra" | "paralelas" | "salto";
/** How hard the week is: 0 no classes, 1 easy, 2 normal, 3 strong. */
export type Load = 0 | 1 | 2 | 3;
export type StageKind = "jugar" | "aprender" | "mostrar";

export interface SeasonRequest {
  who: Who;
  from: string;
  to: string;
  /** The day the families come. */
  main: string | null;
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
   * and `known` is what there was by then.
   */
  since: string | null;
}

export interface SeasonClass {
  date: string;
  goals: string[];
  /** What each one can show on the day the families come. */
  show?: string[];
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
  rehearsal?: boolean;
  /** Little ones: something of this week, or what they choose. */
  play?: "nuevo" | "volver" | "repetir" | "ensenar";
  /** Little ones, what they can choose from: at most one thing that needs the coach, and the rest alone. */
  choose?: string[];
}

export interface BlockGoal {
  id: string;
  kind: "nuevo" | "sigue" | "repaso";
  /** She wants it. */
  asked: boolean;
}

export interface SeasonBlock {
  n: number;
  from: string;
  to: string;
  stage: StageKind;
  weeks: number[];
  goals: BlockGoal[];
}

export interface Season {
  weeks: SeasonWeek[];
  blocks: SeasonBlock[];
  /** What she wants and there is no time for, with the steps that are still missing. */
  later: Array<{ id: string; steps: string[] }>;
  /** Weeks with class before the day. */
  before: number;
  level: ExerciseLevel;
  hours: number;
  warnings: Array<"horas">;
  /** The week in which each thing was taken as learnt. For `reached`. */
  learntIn: ReadonlyMap<string, number>;
}

export const LEVEL: Record<Who, ExerciseLevel> = { peques: 1, iniciacion: 2 };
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

export { mondayOf, plus, weekday };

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
  const slow = (week: SeasonWeek) => Boolean(week.first || week.back || week.short);

  // ---------- 2. Playing, or learning until the day
  const training = weeks.filter(has).map(({ n }) => n);
  const lead = mainAt >= 0 ? training.filter((n) => n < mainAt) : training;
  weeks.forEach((week) => (week.stage = request.who === "peques" ? "jugar" : "aprender"));
  if (request.who !== "peques" && has(weeks[mainAt])) weeks[mainAt]!.stage = "mostrar";
  if (training.length && !request.since && weeks[training[0]!]!.stage === "aprender") weeks[training[0]!]!.first = true;

  // ---------- 3. What there is to learn, and what each thing opens
  const goalIds = goalsFor(level).flatMap(({ exercises }) => exercises.map(({ id }) => id));
  const isGoal = new Set(goalIds);
  const way = (ids: readonly string[]) => [...withSteps(ids)].filter((id) => isGoal.has(id));
  const needsHer = (id: string) => Object.keys(card(id).hands).length > 0 || Boolean(card(id).near?.includes(level));
  const wish = request.who === "peques" ? [] : request.wish.filter((id) => isGoal.has(id));
  const dream = new Set(way(wish));
  const path = new Map<string, number>();
  const ahead = (id: string): number => {
    if (!path.has(id)) {
      path.set(id, 0);
      path.set(id, units(id) + Math.max(0, ...goalIds.filter((other) => stepsOf(other).includes(id)).map(ahead)));
    }
    return path.get(id)!;
  };
  goalIds.forEach(ahead);
  const important = new Set(wish);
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
  const touch = (id: string, n: number) => {
    // As the step before another one it is done too, but less: it counts as if it had been two weeks ago.
    stepsOf(id).forEach((one) => touched.set(one, Math.max(n - 2, touched.get(one) ?? -1)));
    touched.set(id, n);
  };
  const since = (id: string) => touched.get(id) ?? -1;
  const isReady = (id: string) => stepsOf(id).every((step) => done.has(step) || !isGoal.has(step));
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
    const block: SeasonBlock = { n: blocks.length, from: weeks[of[0]!]!.monday, to: weeks[of.at(-1)!]!.sunday, stage, weeks: of, goals: [] };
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
  function learn(when: (n: number) => boolean) {
    pieces("aprender", when, 4, 2).forEach((piece) => {
      const block = open("aprender", piece);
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

      const work = list.filter((week) => !slow(week));
      const slots = work.reduce((sum, week) => sum + week.classes.length * most(week), 0);
      const room = Math.min(MOST, slots > 0 ? Math.max(1, Math.floor(slots / LEAST_TIMES)) : 0);
      const chosen: BlockGoal[] = [];
      const count = (place: Place) => chosen.filter(({ id }) => placeOf(id) === place).length;
      const cap = (place: Place) => (place === "suelo" ? Math.ceil(room / 2) : Math.max(1, Math.ceil(room / 3)));
      const put = (id: string, kind: BlockGoal["kind"]) => chosen.push({ id, kind, asked: important.has(id) });
      const learning = () => chosen.filter(({ kind }) => kind !== "repaso").length;
      // Room for what already comes out: without it, it is lost.
      const keep = room >= 6 ? 2 : room >= 4 ? 1 : 0;
      const canStart = (id: string) =>
        learning() < room - keep && (light(id) || chosen.filter((one) => one.kind === "nuevo" && !light(one.id)).length < MOST_NEW) &&
        count(placeOf(id)) < cap(placeOf(id)) &&
        !(upsideDown(id) && chosen.some((one) => one.kind !== "repaso" && one.kind !== "sigue" && upsideDown(one.id)));
      for (const id of [...left.keys()]) if (chosen.length < room) put(id, "sigue");
      const waiting = (from: readonly string[]) =>
        from.filter((id) => !done.has(id) && !left.has(id) && !chosen.some((one) => one.id === id) && isReady(id) && isNext(id, from))
          .sort((one, other) => (familyAt.get(card(one).way) ?? -1) - (familyAt.get(card(other).way) ?? -1) || goalIds.indexOf(one) - goalIds.indexOf(other));
      const old = (place?: Place) =>
        goalIds.filter((id) => done.has(id) && (!place || placeOf(id) === place) && !chosen.some((one) => one.id === id))
          .sort((one, other) => since(one) - since(other) || goalIds.indexOf(other) - goalIds.indexOf(one));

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
        const next = waiting(goalIds).find((id) => placeOf(id) === place && canStart(id));
        if (next) put(next, "nuevo");
        else if (old(place).length && (placeAt.get(place) ?? -1) < block.n - 1) put(old(place)[0]!, "repaso");
      }
      for (const id of waiting(goalIds)) {
        if (chosen.length >= room - Math.max(0, keep - chosen.filter(({ kind }) => kind === "repaso").length) || !canStart(id)) continue;
        if (chosen.some((one) => card(one.id).way === card(id).way)) continue;
        put(id, "nuevo");
      }
      for (const id of old()) if (chosen.length < room && count(placeOf(id)) < cap(placeOf(id))) put(id, "repaso");
      for (const id of old()) if (chosen.length < room) put(id, "repaso");

      const { seen, again } = share(list, chosen, comesOut());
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
  function share(list: SeasonWeek[], chosen: readonly BlockGoal[], quiet: readonly string[]) {
    const seen = new Map(chosen.map(({ id }) => [id, 0]));
    const again = new Set<string>();
    // What is only a step of something that already comes out is not repeated: the good version is.
    const inside = new Set(goalIds.filter((id) => done.has(id)).flatMap((id) => [...withSteps([id])].filter((step) => step !== id)));
    const know = goalIds.filter((id) => done.has(id) && !inside.has(id));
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
      // The first week, and the one after a long holiday: nothing new, only what they already knew.
      const calm = (week.first || week.back) && quiet.length > 0;
      week.classes.forEach((one) => {
        const goals: string[] = [];
        const room = Math.max(1, most(week));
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
        if (!goals.length) goals.push(...quiet.filter((id) => fits([id], week.load)).slice(0, 1));
        if (calm) goals.forEach((id) => again.add(id));
        goals.forEach((id) => touch(id, week.n));
        one.goals = goals;
        before = goals;
      });
    }
    return { seen, again: [...again] };
  }

  // ---------- 5. Fill the year in order
  let later: Season["later"] = [];
  const missingNow = () =>
    [...important].filter((id) => !done.has(id)).map((id) => ({ id, steps: way([id]).filter((step) => step !== id && !done.has(step)) }));

  if (request.who === "peques") playing();
  else {
    learn((n) => mainAt < 0 || n < mainAt);
    if (has(weeks[mainAt]) && !weeks[mainAt]!.over) {
      later = missingNow();
      const day = weeks[mainAt]!;
      const block = open("mostrar", [mainAt]);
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
    learn((n) => mainAt >= 0 && n > mainAt);
    if (!has(weeks[mainAt])) later = missingNow();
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
    learntIn,
    before: lead.filter((n) => !weeks[n]!.over).length,
    level,
    hours,
    warnings: [
      ...(hours > request.youngest ? (["horas"] as const) : []),
    ],
  };
}

/** The class of one day, with the same builder as «Prepárame la clase». What an easy week leaves out is free time. */
export function classOf(request: SeasonRequest, goals: readonly string[], load: Load): ClassDraft {
  const minutes = minutesOf(request.minutes, load);
  const draft = buildClass({ level: LEVEL[request.who], minutes, girls: request.girls, goals });
  return { ...draft, free: draft.free + request.minutes - minutes };
}

/** What comes out by a day: what the year goes on from when the answers change. */
export function reached(request: SeasonRequest, season: Season, day: string): string[] {
  const now = season.weeks.findIndex(({ sunday }) => sunday >= day);
  const before = (when: number) => now < 0 || when < now;
  const known = withSteps([...request.known, ...Object.keys(request.out), ...[...season.learntIn].filter(([, n]) => before(n)).map(([id]) => id)]);
  return EXERCISES.map(({ id }) => id).filter((id) => known.has(id));
}

/** What the season has for one day, or null when that day is not one of its classes or is already behind the last change. */
export function dayOf(season: Season, date: string): { week: SeasonWeek; one: SeasonClass } | null {
  const week = season.weeks.find(({ monday, sunday, over }) => !over && date >= monday && date <= sunday);
  const one = week?.classes.find((each) => each.date === date);
  return week && one ? { week, one } : null;
}
