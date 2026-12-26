import { describe, expect, it } from "vitest";

import {
  buildClass,
  exercisesIn,
  goalsFor,
  knownFor,
  maxGoals,
  toPlan,
  type ClassDraft,
  type ClassRequest,
} from "@/modules/class-builder/domain/build-class";
import { EXERCISES, EXERCISE_WAYS, MANUALS, type ExerciseLevel } from "@/modules/class-builder/domain/exercises";
import { BLOCK_CONTENT_MAX, BLOCKS_MAX, PLAN_FOCUS_MAX, templateBlockSchema } from "@/modules/session-plans/domain/session-plan";

const by = new Map(EXERCISES.map((one) => [one.id, one]));
const LEVELS: ExerciseLevel[] = [1, 2, 3];
/** Of these there is one, and one gymnast on it. */
const ONE = ["paralela", "barra baja", "pasillo de salto", "cajón", "banco", "cuña"];

function ancestors(id: string, all = new Set<string>()): Set<string> {
  for (const before of by.get(id)!.before) if (!all.has(before)) ancestors(before, all.add(before));
  return all;
}

/** Shapes and walking on a line may come back in the same class. */
const light = (id: string) => ["formas", "barra"].includes(by.get(id)!.way);
const needsHer = (id: string, level: ExerciseLevel) => {
  const { hands, near } = by.get(id)!;
  return Object.keys(hands).length > 0 || Boolean(near?.includes(level));
};

/** Counts the class again from the outside, without using anything of what made it. */
function faults(draft: ClassDraft, { level, minutes, girls, goals: asked, without = [] }: ClassRequest): string[] {
  const bad: string[] = [];
  const { goals } = draft;
  if ([...goals, ...draft.later].sort().join() !== [...asked].sort().join()) bad.push("a goal is neither in it nor for another day");
  const known = new Set(goals.flatMap((goal) => [goal, ...ancestors(goal)]));
  const goes = new Map<string, number>();
  const sum = draft.parts.reduce((total, part) => total + part.minutes, 0) + draft.free;
  if (sum !== minutes) bad.push(`${sum} minutes of ${minutes}`);
  if (draft.free < 0) bad.push("negative minutes");
  if (draft.tight && goals.length > 1) bad.push("in a hurry instead of leaving one for another day");
  if (draft.tight && girls <= 14 && minutes >= 60) bad.push("tight for a class like any other");
  const technique = draft.parts.filter((part) => part.kind === "technique");
  if (minutes >= 45 && technique[0]?.coach.length) bad.push("from the warm-up straight to the goal");

  draft.parts.forEach((part, at) => {
    const together = !part.coach.length;
    const turn = part.minutes / part.groups;
    if (!Number.isInteger(turn)) bad.push(`part ${at}: uneven turns`);
    if (part.coach.length > 2 || part.circuit.length > 4) bad.push(`part ${at}: too much to explain`);
    if (part.kind === "conditioning" && part.circuit.length < 2) bad.push(`part ${at}: one exercise is not a part`);
    if (!part.coach.length && !part.circuit.length) bad.push(`part ${at}: empty`);
    if (!together && turn > (level === 1 ? 15 : level === 2 ? 18 : 23)) bad.push(`part ${at}: too long at the same thing`);
    if (!together && girls <= 3 && part.circuit.length) bad.push(`part ${at}: no rest for so few`);
    // Turns are for what needs her or has one place; for the rest there is room for all.
    const turns = part.coach.some(({ id, places }) => needsHer(id, level) || ONE.includes(places[0]!));
    if (!together && !turns && (part.groups > 1 || part.circuit.length)) bad.push(`part ${at}: turns for nothing`);
    if (turns && girls > 3 && part.circuit.length < (goals.length < 3 ? 2 : 1)) bad.push(`part ${at}: the others have ${part.circuit.length} things to do`);

    const busy = new Set(part.coach.flatMap(({ places }) => places).filter((place) => ONE.includes(place)));
    const waiting = together || part.groups === 1 ? girls : girls - Math.floor(girls / part.groups);
    const load = { coach: 0, circuit: 0 };
    for (const where of ["coach", "circuit"] as const) {
      const here = part[where].map(({ id }) => id);
      if (new Set(here).size !== here.length) bad.push(`part ${at}: the same thing twice`);
      for (const item of part[where]) {
        const { id, places } = item;
        const card = by.get(id);
        if (!card?.goes[level]) {
          bad.push(`${id} is not of this level`);
          continue;
        }
        if (without.includes(id)) bad.push(`${id} was taken out`);
        if (goes.has(id) && !light(id)) bad.push(`${id} twice`);
        goes.set(id, (goes.get(id) ?? 0) + item.goes * (where === "circuit" ? part.laps : 1));
        if (!Number.isInteger(item.goes) || item.goes < 1) bad.push(`${id}: ${item.goes} goes`);
        if (card.at.length ? !places.length || places.some((place) => !card.at.includes(place)) : places.length) {
          bad.push(`${id} is not done at ${places}`);
        }
        if (where === "circuit") {
          if (places.some((place) => card.hands[place])) bad.push(`${id} needs her hands`);
          if (card.near?.includes(level)) bad.push(`${id} needs her near`);
          if (card.warn) bad.push(`${id} has a warning and nobody asked for it`);
          if (places.some((place) => busy.has(place))) bad.push(`${id}: that place is taken`);
          for (const step of ancestors(id)) {
            if (by.get(step)!.goes[level] && needsHer(step, level) && !known.has(step)) bad.push(`${id} before ${step} comes out`);
          }
        }
        const single = where === "coach" ? Object.keys(card.hands).length > 0 || places.some((place) => ONE.includes(place)) : places.some((place) => ONE.includes(place));
        const gymnasts = where === "coach" ? Math.ceil(girls / part.groups) : waiting;
        load[where] += item.goes * card.secs * (card.unit === "veces" && single ? gymnasts : 1);
      }
    }
    // Correcting, moving a mat and changing gymnast take time too.
    if (load.coach > turn * 60 * 0.8 + 1 && !draft.tight) bad.push(`part ${at}: the coach has ${Math.round(load.coach / 60)} minutes of work in ${turn}`);
    const time = (part.groups === 1 ? turn : turn * (part.groups - 1)) * 60;
    if (load.circuit * part.laps > time) bad.push(`part ${at}: ${Math.round((load.circuit * part.laps) / 60)} minutes of circuit in ${time / 60}`);
    // Going from one to the next takes as long as half of the work.
    if (turns && goals.length < 3 && girls > 3 && girls <= 14 && load.circuit * part.laps * 1.6 < time * (part.groups === 1 ? 0.25 : 0.35)) {
      bad.push(`part ${at}: ${Math.round((load.circuit * part.laps) / 60)} minutes of work in ${time / 60} waiting`);
    }
  });

  for (const [id, times] of goes) {
    const [least, most] = by.get(id)!.goes[level]!;
    if (times > most * ({ formas: 2, barra: 4 }[by.get(id)!.way as string] ?? 1)) bad.push(`${id}: ${times} goes, the card says ${most}`);
    // The step before a goal is only remembered; the goal is done fewer times in a full class, and much fewer is said.
    const enough = goals.includes(id) ? (draft.tight ? 1 : least * 0.6) : goals.some((goal) => by.get(goal)!.before.includes(id)) ? 2 : least;
    if (times < enough) bad.push(`${id}: ${times} goes, the card says ${least}`);
  }
  // In a circuit each one starts somewhere else, so nothing in it can lead to anything else that is done then.
  for (const { coach, circuit } of draft.parts.filter((part) => part.coach.length)) {
    for (const { id } of circuit) {
      const lost = [...coach, ...circuit].find((other) => ancestors(id).has(other.id) && by.get(other.id)!.way !== "formas");
      if (lost) bad.push(`${id} at the same time as ${lost.id}`);
    }
  }
  const order = draft.parts.flatMap(({ coach, circuit }) => [...circuit, ...coach].map(({ id }) => id));
  order.forEach((id, index) => {
    const late = order.slice(index + 1).find((next) => by.get(id)!.before.includes(next) && by.get(next)!.way !== "formas");
    if (late) bad.push(`${late} comes after ${id}`);
  });
  for (const goal of goals) {
    if (!draft.parts.some((part) => part.coach.some(({ id }) => id === goal))) bad.push(`${goal} is not with the coach`);
    const own = by.get(goal)!.before.filter((step) => by.get(step)!.way === by.get(goal)!.way);
    const steps = (own.length ? own : by.get(goal)!.before).filter((step) => by.get(step)!.goes[level] && needsHer(step, level) && !without.includes(step));
    const before = order.slice(0, order.indexOf(goal));
    const over = steps.some((step) => before.some((id) => ancestors(id).has(step)));
    if (steps.length && !over && !steps.some((step) => goes.has(step)) && !draft.tight) bad.push(`${goal} without ${steps}`);
  }
  return bad;
}

/** Every goal alone, every two of them and some of every three, for many sizes of class. */
function* requests(): Generator<ClassRequest> {
  for (const level of LEVELS) {
    const ids = goalsFor(level).flatMap(({ exercises }) => exercises.map(({ id }) => id));
    for (const minutes of [30, 45, 60, 90, 120, 240]) {
      for (const goal of ids) for (const girls of [1, 4, 7, 8, 10, 14, 20, 24]) yield { level, minutes, girls, goals: [goal] };
      if (maxGoals(minutes, level) < 2) continue;
      for (const [at, one] of ids.entries()) {
        for (const other of ids.slice(at + 1)) for (const girls of [6, 12]) yield { level, minutes, girls, goals: [one, other] };
      }
      if (maxGoals(minutes, level) < 3) continue;
      for (const at of ids.keys()) yield { level, minutes, girls: 10, goals: [0, 5, 11].map((by) => ids[(at + by) % ids.length]!) };
    }
  }
}
const classes = [...requests()].map((request) => ({ request, draft: buildClass(request) }));

describe("the library of exercises", () => {
  it("cites a page for every exercise and names nothing that is not there", () => {
    expect(EXERCISES).toHaveLength(50);
    expect(by.size).toBe(50);
    const ways = EXERCISE_WAYS.map(({ id }) => id);
    for (const one of EXERCISES) {
      expect(ways, one.id).toContain(one.way);
      expect(one.sources.length, one.id).toBeGreaterThan(0);
      for (const [manual, page] of one.sources) {
        expect(MANUALS[manual], one.id).toBeDefined();
        expect(page, one.id).toBeGreaterThan(0);
      }
      for (const before of one.before) expect(by.has(before), `${one.id} ← ${before}`).toBe(true);
      for (const place of Object.keys(one.hands)) expect(one.at, one.id).toContain(place);
      if (Object.keys(one.hands).length) expect(one.help, one.id).toBeTruthy();
      expect(ancestors(one.id).has(one.id), one.id).toBe(false);
    }
  });

  it("has names that can be told apart inside a text", () => {
    const names = EXERCISES.map(({ short, name }) => short ?? name);
    expect(new Set(names).size).toBe(names.length);
    for (const one of EXERCISES) expect(exercisesIn(`${one.short ?? one.name}, 5 veces`).map(({ id }) => id)).toEqual([one.id]);
  });
});

describe("a class made from the library", () => {
  it("keeps every rule, whatever is asked for", () => {
    const bad = classes.flatMap(({ request, draft }) => {
      const found = faults(draft, request);
      return found.length ? [`${JSON.stringify(request)}: ${found.join("; ")}`] : [];
    });
    expect(classes.length).toBeGreaterThan(3000);
    // One of each kind, so that a red test says how many things are wrong and not only the first.
    const kinds = new Map(bad.map((text) => [text.replace(/^.*\}: /, "").replace(/[\d,]+|[a-z]{3}-[a-z-]+/g, "·"), text]));
    expect({ count: bad.length, some: [...kinds.values()].slice(0, 12) }).toEqual({ count: 0, some: [] });
  });

  it("is a plan that the club can save as it is", () => {
    const plans = classes.map(({ request, draft }) => toPlan(draft, request));
    expect(Math.max(...plans.map(({ focus }) => focus.length))).toBeLessThanOrEqual(PLAN_FOCUS_MAX);
    expect(Math.max(...plans.map(({ blocks }) => blocks.length))).toBeLessThanOrEqual(BLOCKS_MAX);
    const texts = new Map(plans.flatMap(({ blocks }) => blocks.map((block) => [JSON.stringify(block), block] as const)));
    const long = [...texts.values()].filter(({ content }) => content.length > BLOCK_CONTENT_MAX).map(({ content }) => `${content.length}: ${content}`);
    expect({ count: long.length, some: long.slice(0, 2) }).toEqual({ count: 0, some: [] });
    expect([...texts.values()].filter((block) => !templateBlockSchema.safeParse(block).success)).toEqual([]);
  });

  it("says in the text every exercise that it chose, and nothing else", () => {
    const wrong = classes.flatMap(({ request, draft }) => {
      const { blocks } = toPlan(draft, request);
      return draft.parts.flatMap((part, at) => {
        const chosen = [...part.coach, ...part.circuit].map(({ id }) => id).join();
        const said = exercisesIn(blocks[at]!.content).map(({ id }) => id).join();
        return chosen === said ? [] : [`${chosen} ≠ ${said}`];
      });
    });
    expect({ count: wrong.length, some: wrong.slice(0, 3) }).toEqual({ count: 0, some: [] });
  });

  it("is short enough to be a class and not a list", () => {
    const count = (request: ClassRequest) =>
      new Set(buildClass(request).parts.flatMap(({ coach, circuit }) => [...coach, ...circuit].map(({ id }) => id))).size;
    expect(count({ level: 3, minutes: 120, girls: 10, goals: ["par-vuelta-atras", "bar-vertical"] })).toBeLessThanOrEqual(18);
    expect(count({ level: 2, minutes: 60, girls: 12, goals: ["rue-lateral"] })).toBeLessThanOrEqual(15);
    expect(count({ level: 1, minutes: 45, girls: 14, goals: ["rod-cuna"] })).toBeLessThanOrEqual(12);
  });

  it("warms up first and calms down last", () => {
    expect(new Set(classes.map(({ draft: { parts } }) => parts[0]!.kind))).toEqual(new Set(["warmup"]));
    expect(new Set(classes.map(({ draft: { parts } }) => parts.at(-1)!.kind))).toEqual(new Set(["cooldown"]));
  });

  it("leaves a goal for another day before doing it in a hurry", () => {
    const request: ClassRequest = { level: 3, minutes: 90, girls: 14, goals: ["pin-voltereta", "bar-vertical", "stl-pino-caer"] };
    const draft = buildClass(request);
    expect(draft).toMatchObject({ tight: false, later: ["stl-pino-caer"] });
    expect(toPlan(draft, request).focus).toBe("Que salga: pino y voltereta y vertical en la barra");
    // It is not what happens with a usual class.
    const usual = classes.filter(({ request: { girls, minutes, goals } }) => girls <= 12 && minutes >= 60 && goals.length === 2);
    expect(usual.filter(({ draft: { later } }) => later.length).length / usual.length).toBeLessThan(0.05);
  });

  it("leaves out what the club does not have, and what hangs from it", () => {
    const request: ClassRequest = { level: 2, minutes: 60, girls: 12, goals: ["rue-lateral"] };
    const used = (draft: ClassDraft) => draft.parts.flatMap(({ coach, circuit }) => [...coach, ...circuit].map(({ id }) => id));
    const first = used(buildClass(request)).filter((id) => id !== "rue-lateral" && by.get(id)!.way !== "calentar" && by.get(id)!.way !== "calma");
    expect(first.length).toBeGreaterThan(2);
    for (const id of first) {
      const without = { ...request, without: [id] };
      const draft = buildClass(without);
      expect(used(draft)).not.toContain(id);
      expect(faults(draft, without)).toEqual([]);
    }
  });

  it("never leaves a gymnast hanging, upside down or in the air without her", () => {
    const alone = (level: ExerciseLevel) =>
      new Set(classes.flatMap(({ request, draft }) => (request.level === level ? draft.parts.flatMap(({ circuit }) => circuit.map(({ id }) => id)) : [])));
    for (const level of LEVELS) {
      const flying = [...alone(level)].filter((id) => ["paralelas", "salto"].includes(by.get(id)!.way) && id !== "stl-carrera");
      expect(flying).toEqual([]);
    }
    for (const level of [1, 2] as const) expect([...alone(level)]).not.toContain("pin-pies-pared");
  });

  it("says every place of a goal, in its order", () => {
    const request: ClassRequest = { level: 3, minutes: 120, girls: 10, goals: ["bar-vertical"] };
    const text = toPlan(buildClass(request), request).blocks.map(({ content }) => content).join("\n");
    expect(text).toMatch(/Vertical en la barra: línea, colchonetas dobladas y, si sale, barra baja, \d+ veces/);
  });

  it("says what has to come out before", () => {
    expect(knownFor("rue-lateral", 2).map(({ id }) => id)).toEqual(["rue-pequena", "pin-pared"]);
    expect(knownFor("rod-balancin", 1)).toEqual([]);
    // The steps of a younger level are not asked for again.
    expect(knownFor("rue-lateral", 3).map(({ id }) => id)).toEqual(["pin-pared"]);
  });

  it("offers only what has a card for that level", () => {
    for (const level of LEVELS) {
      const ways = goalsFor(level);
      expect(ways.length).toBeGreaterThan(3);
      for (const { exercises } of ways) for (const one of exercises) expect(one.goes[level]).toBeDefined();
    }
    expect(goalsFor(1).map(({ id }) => id)).not.toContain("salto");
  });

  it("gives back a class for numbers that make no sense", () => {
    for (const [minutes, girls] of [[0, 0], [-5, -1], [9999, 9999], [NaN, NaN], [47.5, 9.4]]) {
      const draft = buildClass({ level: 2, minutes: minutes!, girls: girls!, goals: ["rue-lateral"] });
      expect(draft.parts.length).toBeGreaterThan(2);
      for (const part of draft.parts) expect(Number.isInteger(part.minutes) && part.minutes > 0).toBe(true);
    }
  });
});
