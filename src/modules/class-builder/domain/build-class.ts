import { BLOCK_CONTENT_MAX, type BlockKind, type PlanApparatus } from "@/modules/session-plans/domain/session-plan";

import { EXERCISES, EXERCISE_WAYS, type Exercise, type ExerciseLevel, type ExerciseWay } from "./exercises";

/**
 * A class put together from the library of exercises, by rules and without any AI: it costs nothing, it is there at
 * once and it cannot say an exercise that has no card. Product: docs/producto/preparar-la-clase.md.
 *
 * The coach says what has to come out today. The rest hangs from it: a warm-up, the steps before it, the goal with her
 * while the others do a circuit that needs no hands, some strength in a long class, and a calm end. Two things are never
 * bent: what needs hands is only ever with her, and nobody does an exercise before the one that leads to it.
 */

export interface ClassRequest {
  level: ExerciseLevel;
  minutes: number;
  girls: number;
  /** What has to come out, one to three. */
  goals: readonly string[];
  /** What this club does not have or does not want. */
  without?: readonly string[];
}

export interface ClassItem {
  id: string;
  /** Of one gymnast, in each lap; minutes of everybody when the card counts minutes. */
  goes: number;
  /** Where, the easiest first. More than one only for a goal, which moves on as it comes out. */
  places: string[];
}

export interface ClassPart {
  kind: BlockKind;
  apparatus: PlanApparatus | null;
  minutes: number;
  /** They take turns with the coach. One: all of them at once. */
  groups: number;
  /** With the coach. Empty when everybody does the same. */
  coach: ClassItem[];
  /** What the others do meanwhile, or what everybody does. */
  circuit: ClassItem[];
  /** Times that they go round the circuit. */
  laps: number;
}

export interface ClassDraft {
  parts: ClassPart[];
  /** Minutes with nothing in them: said, and never filled with more goes than a card allows. */
  free: number;
  /** The goals that are in it. */
  goals: readonly string[];
  /** The ones that did not fit well with the others: for another day. */
  later: readonly string[];
  /** Not even one fits well: it is done too few times, or without the step before it. */
  tight: boolean;
}

export const CLASS_MINUTES = { min: 30, max: 240 } as const;
/** With one coach. */
export const CLASS_GIRLS = { min: 1, max: 24 } as const;
/** More little ones than this, with her hands busy, need somebody else in the room. */
export const ALONE_WITH_LITTLE_ONES = 12;
export const CLASS_LEVELS: ReadonlyArray<{ id: ExerciseLevel; name: string; hint: string }> = [
  { id: 1, name: "Peques", hint: "5 y 6 años" },
  { id: 2, name: "Iniciación", hint: "7 y 8 años" },
  { id: 3, name: "Primeras competiciones", hint: "Base 1 a 3" },
];

const by = new Map(EXERCISES.map((one) => [one.id, one]));
const get = (id: string): Exercise => by.get(id)!;
export const exerciseLabel = ({ short, name }: Exercise): string => short ?? name;

/** Of these a club has one, with one gymnast on it: there the turns are counted. */
const ONE_AT_A_TIME = new Set(["paralela", "barra baja", "pasillo de salto", "cajón", "banco", "cuña"]);
const APPARATUS: Partial<Record<ExerciseWay, PlanApparatus>> = {
  saltar: "floor",
  rodar: "floor",
  pino: "floor",
  rueda: "floor",
  barra: "beam",
  paralelas: "uneven_bars",
  salto: "vault",
};
/** What gets the body ready for each way, when its own steps are not enough. */
const READY: Partial<Record<ExerciseWay, readonly string[]>> = {
  saltar: ["sal-saltos", "sal-aro"],
  rodar: ["rod-balancin", "for-lapiz", "for-hueco-arco"],
  pino: ["for-plancha", "pin-conejo", "pin-pies-pared", "for-hueco-arco"],
  rueda: ["pin-conejo", "rue-pequena", "pin-pies-pared", "for-plancha"],
  barra: ["bar-passe", "bar-paseos"],
  paralelas: ["for-hueco-arco", "for-plancha"],
  salto: ["sal-saltos", "sal-aro", "for-plancha"],
};
/** Goals of one apparatus that are, underneath, something from the floor. */
const REALLY: Record<string, ExerciseWay> = { "bar-vertical": "pino", "bar-rondada": "rueda", "stl-pino-caer": "pino" };
const LEGS = ["bar-paseos", "bar-passe", "sal-saltos", "bar-medio-giro", "sal-aro", "bar-jirafa", "stl-carrera"];
const ARMS = ["for-hueco-arco", "for-plancha", "pin-conejo", "pin-pies-pared", "for-lapiz", "rod-balancin"];
/** While some load the arms the others work the legs, and the other way round. */
const MEANWHILE: Partial<Record<ExerciseWay, readonly string[]>> = {
  saltar: ARMS,
  salto: ARMS,
  barra: ARMS,
  rodar: LEGS,
  pino: LEGS,
  rueda: LEGS,
  paralelas: LEGS,
};
const STRENGTH: Record<ExerciseLevel, readonly string[]> = {
  1: ["for-hueco-arco", "for-plancha", "pin-conejo", "sal-saltos", "for-lapiz", "rod-balancin"],
  2: ["for-hueco-arco", "for-plancha", "pin-pies-pared", "sal-saltos", "pin-conejo", "for-lapiz"],
  3: ["for-hueco-arco", "for-plancha", "pin-pies-pared", "sal-saltos", "pin-conejo"],
};
/** How many times over what a card says fits in one class: walking on a line is not tiring, a shape is a little. */
const OVER: Partial<Record<ExerciseWay, number>> = { barra: 4, formas: 2 };
const isLight = (id: string) => Boolean(OVER[get(id).way]);
/** The longest that one of them stays at the same thing, by level: alone with her, or the whole class taking turns. */
const TURN: Record<ExerciseLevel, readonly [number, number]> = { 1: [10, 12], 2: [12, 15], 3: [15, 20] };

/** Explaining, taking a place and going from one thing to the next. */
const TOGETHER = 1.6;
/** Of her turn, what is work when there is time to correct, and what is the most that fits. */
const UNHURRIED = 0.7;
const FULL = 0.8;
/** With so few nobody waits: they need rest, and not something else to do. */
const FEW = 3;
const RESTED = 0.35;
const GROUP = 7;
const LAPS = 4;
/** No club has a wall or a floor for all of them side by side: they go in waves. */
const WAVES: Record<string, number> = { "pin-pies-pared": 6, "rue-pequena": 6 };
/** When not everything fits, each turn may last this much more before saying so. */
const STRETCH = 3;
const QUEUE = 0.4;
/** One or two goes fewer than the card says are any full class; fewer than this is not learning it, and it is said. */
const ENOUGH = 0.6;
const REMEMBER = 2;
/** The longest that a class ends with strength. */
const LAST = 12;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const whole = (value: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(value) ? clamp(Math.round(value), min, max) : min;

const steps = new Map<string, ReadonlySet<string>>();
/** Everything that has to come before it, the nearest first. */
function stepsTo(id: string): ReadonlySet<string> {
  const known = steps.get(id);
  if (known) return known;
  const all = new Set<string>();
  const queue = [...get(id).before];
  for (const next of queue) {
    if (all.has(next)) continue;
    all.add(next);
    queue.push(...get(next).before);
  }
  steps.set(id, all);
  return all;
}

/** Nobody works on three things in less than an hour and a half, and the little ones never. */
export const maxGoals = (minutes: number, level: ExerciseLevel): number =>
  minutes < 50 ? 1 : minutes < 90 || level === 1 ? 2 : 3;

const readyFor = (goal: string): readonly string[] => READY[REALLY[goal] ?? get(goal).way] ?? [];

/** What can be the goal of a class of that level. */
export function goalsFor(level: ExerciseLevel): Array<{ id: ExerciseWay; name: string; exercises: Exercise[] }> {
  return EXERCISE_WAYS.filter(({ id }) => APPARATUS[id])
    .map((way) => ({ ...way, exercises: EXERCISES.filter((one) => one.way === way.id && one.goes[level]) }))
    .filter(({ exercises }) => exercises.length);
}

/** What a class with that goal takes for granted. */
export const knownFor = (goal: string, level: ExerciseLevel): Exercise[] =>
  get(goal).before.map(get).filter((one) => one.goes[level]);

/** The hardest while they are fresh, but never before the one that leads to it. */
function inOrder(goals: readonly string[]): string[] {
  const order: string[] = [];
  const put = (goal: string) => {
    if (order.includes(goal)) return;
    goals.filter((other) => stepsTo(goal).has(other)).forEach(put);
    order.push(goal);
  };
  [...goals].sort((one, other) => stepsTo(other).size - stepsTo(one).size).forEach(put);
  return order;
}

/** Strength is good at any moment; a step is not done after the exercise that it leads to. */
const tooLate = (id: string, done: string) => get(id).way !== "formas" && get(done).before.includes(id);
const leadsTo = (id: string, next: string) => get(id).way !== "formas" && stepsTo(next).has(id);

export function buildClass(request: ClassRequest): ClassDraft {
  const draft = assemble(request, false);
  if (!draft.tight) return draft;
  // Before saying that not everything fits: without the strength at the end, and with longer turns.
  const pressed = assemble(request, true);
  if (!pressed.tight || pressed.goals.length < 2) return pressed;
  // A goal in a hurry and without its step is how somebody gets hurt: the last one that she chose waits for another day.
  const last = request.goals.filter((goal) => pressed.goals.includes(goal)).at(-1)!;
  const rest = buildClass({ ...request, goals: request.goals.filter((goal) => goal !== last) });
  return { ...rest, later: [last, ...rest.later] };
}

/** The least that something else takes in a class: a piece of the routine, or an exercise that she puts herself. */
export const OTHER_MINUTES = 10;

/** The class, leaving room for `others` things that are not of the library, as long as its goals still fit well. */
export function buildClassWith(request: ClassRequest, others: number): ClassDraft {
  const whole = buildClass(request);
  const need = others * OTHER_MINUTES;
  if (whole.free >= need || request.minutes - need < CLASS_MINUTES.min) return whole;
  const less = buildClass({ ...request, minutes: request.minutes - need });
  return less.tight || less.later.length > whole.later.length ? whole : { ...less, free: less.free + need };
}

function assemble(request: ClassRequest, pressed: boolean): ClassDraft {
  const { level } = request;
  const minutes = whole(request.minutes, CLASS_MINUTES);
  const girls = whole(request.girls, CLASS_GIRLS);
  const without = new Set(request.without);
  const goals = inOrder(
    [...new Set(request.goals)].filter((id) => by.get(id)?.goes[level] && !without.has(id)).slice(0, maxGoals(minutes, level))
  );
  const known = new Set(goals.flatMap((goal) => [goal, ...stepsTo(goal)]));
  /** Goes that each one has already in the class. */
  const done = new Map<string, number>();
  const range = (id: string) => get(id).goes[level]!;
  const needsHer = (id: string) => Object.keys(get(id).hands).length > 0 || Boolean(get(id).near?.includes(level));

  /** Where they can do it without her, or null when there is no such place. */
  const alone = (id: string): string[] | null => {
    const { at, hands, near } = get(id);
    if (near?.includes(level)) return null;
    if (!at.length) return [];
    const place = at.find((one) => !hands[one]);
    return place ? [place] : null;
  };
  const shared = (id: string) => Boolean(alone(id)?.some((place) => ONE_AT_A_TIME.has(place)));
  /** What is left of it for this class. Shapes and walking on a line can come back; the rest, up to its card. */
  const spare = (id: string) => range(id)[1] * (OVER[get(id).way] ?? 1) - (done.get(id) ?? 0);
  /** They have already done something today that it leads to. */
  const outdone = (id: string) => [...done.keys()].some((other) => tooLate(id, other));
  const fits = (id: string) => {
    const one = get(id);
    if (!one.goes[level] || one.warn || without.has(id) || goals.includes(id) || !alone(id)) return false;
    if (spare(id) < range(id)[0] || (done.has(id) && !isLight(id))) return false;
    // What needs her before it has to be out already, and nothing is done after the step that it leads to.
    if ([...stepsTo(id)].some((step) => get(step).goes[level] && needsHer(step) && !known.has(step))) return false;
    if (goals.some((goal) => !done.has(goal) && stepsTo(id).has(goal))) return false;
    return !outdone(id);
  };
  /** First what they have not done today. */
  const freshFirst = (ids: readonly string[]) => [...ids].sort((one, other) => Number(done.has(one)) - Number(done.has(other)));
  const seconds = (item: ClassItem, gymnasts: number, held = false) => {
    const one = get(item.id);
    const turns = one.unit === "veces" && (held || item.places.some((place) => ONE_AT_A_TIME.has(place)));
    const waves = WAVES[item.id] ? Math.ceil(gymnasts / WAVES[item.id]!) : 1;
    return item.goes * one.secs * (turns ? gymnasts : waves);
  };
  const total = (items: readonly ClassItem[], gymnasts: number) => items.reduce((sum, item) => sum + seconds(item, gymnasts), 0);
  /** One more go for each in turn, up to what its card says, while there is time. */
  const grow = (items: readonly ClassItem[], time: number, spent: () => number) => {
    for (let more = true; more; ) {
      more = false;
      for (const item of items) {
        if (item.goes >= Math.min(range(item.id)[1], spare(item.id))) continue;
        item.goes += 1;
        if (spent() > time) item.goes -= 1;
        else more = true;
      }
    }
  };
  const inMinutes = (secs: number, share: number) => Math.ceil(secs / share / 60);
  const count = (items: readonly ClassItem[], laps = 1) =>
    items.forEach(({ id, goes }) => done.set(id, (done.get(id) ?? 0) + goes * laps));

  /** The first ones that everybody can do at once in that time. */
  const together = (ids: readonly string[], most: number, time: number): ClassItem[] => {
    const items: ClassItem[] = [];
    for (const id of new Set(ids)) {
      if (items.length === most) break;
      if (!fits(id) || shared(id) || items.some((item) => tooLate(id, item.id))) continue;
      const item = { id, goes: range(id)[0], places: alone(id)! };
      if (total([...items, item], girls) * TOGETHER <= time * 60) items.push(item);
    }
    return items;
  };
  /** By the clock and not by goes: the warm-up and the calm end. */
  const timed = (ids: readonly string[], target: number): ClassItem[] => {
    const items = ids.filter((id) => !without.has(id) && get(id).goes[level]).map((id) => ({ id, goes: range(id)[0], places: alone(id)! }));
    grow(items, target * 60, () => total(items, girls));
    return items;
  };
  const part = (kind: BlockKind, items: ClassItem[], length: number): ClassPart => ({
    kind,
    apparatus: null,
    minutes: length,
    groups: 1,
    coach: [],
    circuit: items,
    laps: 1,
  });

  const warmUp = timed(
    level === 1 ? ["cal-animales", "cal-posiciones"] : ["cal-carrera", "cal-andando", ...(minutes >= 75 ? ["cal-posiciones"] : [])],
    clamp(Math.round(minutes * 0.12), 6, 14)
  );
  const calm = timed([...(minutes >= 60 ? ["cam-spagat"] : []), "cam-estirar"], clamp(Math.round(minutes * 0.09), 4, 12));
  count(warmUp);
  count(calm);
  const start = inMinutes(total(warmUp, girls), 1);
  const end = inMinutes(total(calm, girls), 1);
  const strengthTime = minutes >= 75 && level > 1 && !pressed ? clamp(Math.round(minutes * 0.1), 7, 12) : 0;
  let left = minutes - start - end - strengthTime;
  let tight = false;

  /** With her: the goal and, if it needs her, the step before it. */
  const withHer = (id: string, size: number, most: number) => {
    const limit = most * 60 * FULL;
    const item = (one: string, goes: number): ClassItem => ({ id: one, goes, places: [...get(one).at] });
    const held = (items: readonly ClassItem[]) =>
      items.reduce((sum, one) => sum + seconds(one, size, Object.keys(get(one.id).hands).length > 0), 0);
    const { before, way } = get(id);
    const own = before.some((step) => get(step).way === way);
    const step = [...before]
      .reverse()
      .find((one) => needsHer(one) && get(one).goes[level] && !done.has(one) && !without.has(one) && (!own || get(one).way === way) && !outdone(one));
    const goal = item(id, range(id)[0]);
    // Twice is enough to remember it, and without it nobody goes on to the goal: before that, fewer goes of the goal.
    let items = step ? [item(step, REMEMBER), goal] : [goal];
    while (held(items) > limit && goal.goes > REMEMBER) goal.goes -= 1;
    if (step && held(items) > limit) items = [goal];
    while (held(items) > limit && goal.goes > 1) goal.goes -= 1;
    if (goal.goes < range(id)[0] * ENOUGH || (step && items.length === 1)) tight = true;
    const share = girls <= FEW ? RESTED : UNHURRIED;
    grow(items, most * 60 * share, () => held(items));
    return { items, turn: clamp(inMinutes(held(items), share), Math.min(5, most), most) };
  };

  /** Without her, round and round while the others are with her. */
  const meanwhile = (id: string, coach: readonly ClassItem[], turn: number, groups: number) => {
    if (girls <= FEW) return { circuit: [], laps: 1 };
    const waiting = groups === 1 ? girls : girls - Math.floor(girls / groups);
    const time = ((groups === 1 ? turn * (1 - 1 / girls) : turn * (groups - 1)) * 60) / TOGETHER;
    const taken = new Set(coach.flatMap(({ places }) => places).filter((place) => ONE_AT_A_TIME.has(place)));
    // What rests the part of the body that she is loading, even if they have done it before; the rest only if that is not enough.
    const rested = MEANWHILE[REALLY[id] ?? get(id).way] ?? [];
    const others = goals.filter((other) => other !== id).flatMap((other) => [...stepsTo(other), ...readyFor(other)]);
    const resting = freshFirst([...others.filter((other) => rested.includes(other)), ...rested]);
    const wished = [...new Set([...resting, ...freshFirst([...others, ...ARMS, ...LEGS])])];
    const most = groups > 1 && turn >= 10 && (coach.length === 1 || level === 1) ? 4 : 3;
    const circuit: ClassItem[] = [];
    for (const next of wished) {
      if (circuit.length === most) break;
      // They go round it at the same time: nothing in it can lead to something else in it, or to what she is teaching.
      if (!fits(next) || [...circuit, ...coach].some((item) => leadsTo(item.id, next)) || circuit.some((item) => leadsTo(next, item.id))) continue;
      const item = { id: next, goes: range(next)[0], places: alone(next)! };
      if (item.places.some((place) => taken.has(place))) continue;
      // One bench for six takes the whole turn: then it is a queue and not a circuit.
      if (seconds(item, waiting) > time * QUEUE || total([...circuit, item], waiting) > time) continue;
      circuit.push(item);
    }
    // What can come back keeps something for the goals after this one.
    const later = goals.filter((goal) => goal !== id && !done.has(goal)).length + 1;
    const now = (one: string) => (isLight(one) ? Math.max(Math.floor(spare(one) / later), range(one)[0]) : spare(one));
    for (let laps = LAPS; laps > 1; laps -= 1) {
      const lap = circuit.map((item) => ({ ...item, goes: Math.min(range(item.id)[1], Math.floor(now(item.id) / laps)) }));
      const enough = lap.every(({ id: one, goes }) => goes > 1 && goes * laps >= range(one)[0]);
      if (enough && total(lap, waiting) * laps <= time) return { circuit: lap, laps };
    }
    grow(circuit, time, () => total(circuit, waiting));
    return { circuit, laps: 1 };
  };

  /** Nobody has to be held and there is room for all: with her, but without turns. */
  const atOnce = (id: string) => {
    const place = alone(id);
    return !needsHer(id) && place && !shared(id) ? place : null;
  };

  const middle: ClassPart[] = [];
  goals.forEach((id, index) => {
    const share = Math.floor(left / (goals.length - index));
    const apparatus = APPARATUS[get(id).way]!;
    // The steps before it that everybody can do at once, from the first to the last.
    // Never from the warm-up straight to a goal. Later on, only what is new and leads to it.
    const first = index ? [...stepsTo(id), ...readyFor(id)].filter((one) => !done.has(one)) : [...stepsTo(id), ...readyFor(id), ...STRENGTH[level]];
    const ready = share >= 14 ? together(first, share >= 20 ? 2 : 1, Math.min(8, share * 0.3)) : [];
    ready.sort((one, other) => stepsTo(one.id).size - stepsTo(other.id).size);
    count(ready);
    const readyTime = ready.length ? Math.max(inMinutes(total(ready, girls) * TOGETHER, 1), 3) : 0;
    if (ready.length) middle.push({ ...part("technique", ready, readyTime), apparatus });

    const places = atOnce(id);
    if (places) {
      const goal = { id, goes: range(id)[0], places };
      grow([goal], Math.max(share - readyTime, 3) * 60 * UNHURRIED, () => seconds(goal, girls));
      const turn = Math.max(inMinutes(seconds(goal, girls), RESTED), 3);
      count([goal]);
      middle.push({ kind: "technique", apparatus, minutes: turn, groups: 1, coach: [goal], circuit: [], laps: 1 });
      left -= readyTime + turn;
      return;
    }

    const groups = Math.ceil(girls / GROUP);
    const most = Math.min(Math.floor((share - readyTime) / groups), TURN[level][groups > 1 ? 0 : 1] + (pressed ? STRETCH : 0));
    const { items: coach, turn } = withHer(id, Math.ceil(girls / groups), most);
    count(coach);
    const { circuit, laps } = meanwhile(id, coach, turn, groups);
    count(circuit, laps);
    middle.push({ kind: "technique", apparatus, minutes: turn * groups, groups, coach, circuit, laps });
    left -= readyTime + turn * groups;
  });

  // The strength of a long class, and what is left of a short one.
  const rest = left + strengthTime;
  const last = Math.min(rest, LAST);
  const strong = last >= 4 ? together(freshFirst(STRENGTH[level]), 4, last) : [];
  grow(strong, last * 60, () => total(strong, girls) * TOGETHER);
  // One exercise is not a part of a class.
  if (strong.length < 2) strong.length = 0;
  const strongTime = strong.length ? Math.min(Math.max(inMinutes(total(strong, girls) * TOGETHER, 1), 4), last) : 0;
  let free = rest - strongTime;

  const parts = [part("warmup", warmUp, start), ...middle];
  if (strong.length) parts.push(part("conditioning", strong, strongTime));
  parts.push(part("cooldown", calm, end));
  // A minute or two are not worth a word: they go to what everybody does at once.
  for (const one of parts.filter(({ coach, kind }) => !coach.length && kind !== "warmup" && kind !== "cooldown")) {
    const more = Math.min(free, 2);
    one.minutes += more;
    free -= more;
  }
  return { parts, free, goals, later: [], tight };
}

const WHERE: Record<string, string> = {
  línea: "en una línea",
  banco: "en el banco",
  cuña: "en la cuña",
  "barra baja": "en la barra baja",
  "colchonetas dobladas": "en colchonetas dobladas",
  "pared, a media altura": "a media altura",
};
const bare = (place: string) => place.replace("pared, ", "");

/** "Rueda lateral en una línea, 8 veces". A goal says all its places, in the order in which she moves on. */
export function itemText({ id, goes, places }: ClassItem, level: ExerciseLevel): string {
  const one = get(id);
  const label = exerciseLabel(one);
  const hold = one.hold?.[level];
  const amount = one.unit === "min" ? `${goes} min` : hold ? `${goes === 1 ? "" : `${goes} veces de `}${hold} s` : goes === 1 ? "1 vez" : `${goes} veces`;
  if (places.length > 1) return `${label}: ${places.slice(0, -1).map(bare).join(", ")} y, si sale, ${bare(places.at(-1)!)}, ${amount}`;
  // «Voltereta adelante por la cuña» already says where.
  const where = places[0] && !label.includes(places[0]) ? WHERE[places[0]] : undefined;
  return `${label}${where ? ` ${where}` : ""}, ${amount}`;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const list = new Intl.ListFormat("es", { type: "conjunction" });

export const FOCUS_START = "Que salga: ";

/** The class in the words of a plan, which she can change like any other. */
export function toPlan({ parts, goals }: ClassDraft, { level, goals: asked }: ClassRequest) {
  const wanted = list.format(asked.filter((id) => goals.includes(id)).map((id) => lower(exerciseLabel(get(id)))));
  return {
    title: wanted.charAt(0).toUpperCase() + wanted.slice(1),
    focus: wanted && `${FOCUS_START}${wanted}`,
    blocks: parts.map(({ kind, apparatus, minutes, groups, coach, circuit, laps }) => {
      const lines = (items: readonly ClassItem[]) => items.map((item) => `· ${itemText(item, level)}`);
      const text = !coach.length
        ? lines(circuit)
        : [
            groups > 1
              ? `${groups} grupos, cambio cada ${minutes / groups} min. Contigo:`
              : circuit.length
                ? "Contigo, por turnos:"
                : "Contigo:",
            ...lines(coach),
            ...(circuit.length ? [`${groups > 1 ? "Los demás" : "Mientras esperan"}${laps > 1 ? `, ${laps} vueltas` : ""}:`, ...lines(circuit)] : []),
          ];
      // The last of the circuit gives way before a plan that cannot be saved.
      while (text.join("\n").length > BLOCK_CONTENT_MAX) text.pop();
      return {
        kind,
        discipline: apparatus ? ("gaf" as const) : null,
        apparatus,
        content: text.join("\n"),
        durationMinutes: minutes,
      };
    }),
  };
}

const byLength = [...EXERCISES].sort((one, other) => exerciseLabel(other).length - exerciseLabel(one).length);

/** The exercises of the library that a text names, in the order in which it does. */
export function exercisesIn(text: string): Exercise[] {
  const found: Array<[number, Exercise]> = [];
  let rest = text;
  for (const one of byLength) {
    const label = exerciseLabel(one);
    const at = rest.indexOf(label);
    if (at < 0) continue;
    found.push([at, one]);
    // The longest name wins: «Voltereta adelante» is also inside «Voltereta adelante por la cuña».
    rest = rest.replaceAll(label, " ".repeat(label.length));
  }
  return found.sort(([one], [other]) => one - other).map(([, one]) => one);
}
