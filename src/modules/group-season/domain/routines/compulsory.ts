import { elementOf } from "../macro/code";
import { SKILL } from "../macro/programme";
import { EL, risky, same, type Free, type Value } from "./elements";
import { round, total } from "./score";
import { SURE } from "./today";
import { givenOf, type RoutineAnswers } from "./saved";
import { blocksOf, isAsked, levelOf, slotKey, type Block, type Slot } from "./start";

/** Base 1 to 5 (RFEG 5 to 9): the content is given, and the D is what of it comes out. */
export interface GivenElement {
  /** Where it is saved. */
  key: string;
  id: string;
  name: string;
  fig?: string;
  value?: string;
  kind: "acro" | "danza" | "giro" | "otro";
  /** What she can put in its place; empty when nothing. */
  from: readonly string[];
}
export interface GivenPart {
  skill: string;
  name: string;
  mark: number;
  elements: GivenElement[];
}
export interface GivenBlock {
  block: Block;
  /** Its place in the programme. */
  place: number;
  asked: boolean;
  parts: GivenPart[];
  /** Why what she chose does not meet it. */
  problem: string | null;
  ready: boolean;
  /** With something of it that nobody should try without doing it alone. */
  risk: boolean;
}
export interface GivenRoutine {
  blocks: GivenBlock[];
  joined: boolean;
  rc: number;
  bonus: ReadonlyArray<{ text: string; points: number }>;
  d: number;
  /** With what they already do. */
  now: number;
}

/** What it is called: an element of the routines, one of the Code that she chose in the season, or a skill. */
export function namedElement(app: Free, skill: string, id: string): Pick<GivenElement, "name" | "fig" | "value" | "kind"> {
  const el = EL[app][id];
  if (el) return { name: el.name, fig: el.fig, value: el.value, kind: el.cls === "giro" ? "giro" : el.kind };
  const chosen = SKILL[id] ? undefined : elementOf(skill, id);
  const { name, fig, value, family } = SKILL[id] ?? SKILL[skill]!;
  const kind = /giro/.test(SKILL[id] ? id : skill) ? "giro" : family === "base" ? "otro" : family;
  return chosen ? { name: chosen.name, fig: chosen.fig, value: chosen.value, kind } : { name, fig, value, kind };
}
/** Where the season already lets her choose the element, it is chosen for both. */
export const isOfSeason = (skill: string) => Boolean(SKILL[skill]?.pick);

/** What flies or turns over without hands. A round-off and a poltrón are of the first levels, and they land on their feet. */
const danger = (app: Free, id: string) => {
  const el = EL[app][id];
  if (el) return risky(el);
  const skill = SKILL[id];
  return Boolean(skill?.impact) && skill?.family === "acro" && !/rondada|poltron/.test(id);
};

/** RFEG 7 to 9 and COP 12.3, 13.3. */
function problemOf(level: string, app: Free, series: readonly GivenElement[]): string | null {
  const els = series.flatMap(({ id }) => EL[app][id] ?? []);
  if (els.length < 2) return null;
  if (els.some((el, n) => els.some((other, k) => k !== n && same(el, other)))) return "Los elementos de la serie tienen que ser diferentes";
  if ((level !== "B3" || app === "FX") && !els.some(({ tags }) => tags.has("split"))) return "Falta un elemento con split o en carpa abierta";
  const asked: Value | null = level === "B5" && app === "FX" ? "B" : null;
  return asked && !els.some(({ value }) => value === asked) ? `Falta un elemento de valor ${asked}` : null;
}

/** `markOf`: how each skill of the season is, from 0 to 4. */
export function givenRoutine(answers: RoutineAnswers, app: Free, markOf: (skill: string) => number): GivenRoutine {
  const level = levelOf(answers);
  const given = givenOf(answers, app);
  const all = blocksOf(level, app);
  const element = (skill: string, slot: Slot, key: string): GivenElement => {
    const id = isOfSeason(skill) ? (answers.picks[skill] ?? SKILL[skill]!.fig!) : (given.picks?.[key] ?? slot.start);
    const from = slot.from.length > 1 ? (slot.from.includes(id) ? slot.from : [id, ...slot.from]) : [];
    return { key, id, from, ...namedElement(app, skill, id) };
  };
  const blocks = (given.order ?? all.map((_, n) => n)).map((place): GivenBlock => {
    const block = all[place]!;
    const parts = block.parts.map(({ skill, slots }, p): GivenPart => ({
      skill,
      name: SKILL[skill]!.name,
      mark: markOf(skill),
      elements: slots.map((slot, k) => element(skill, slot, slotKey(block.code, p, k))),
    }));
    return {
      block,
      place,
      asked: isAsked(block),
      parts,
      problem: parts.map(({ elements }) => problemOf(level.id, app, elements)).find(Boolean) ?? null,
      ready: parts.every(({ mark }) => mark >= SURE),
      risk: parts.some(({ mark, elements }) => mark < SURE && elements.some(({ id }) => danger(app, id))),
    };
  });
  const joined = Boolean(given.joins) && blocks.some(({ block }) => block.joins);
  const held = blocks.find(({ parts }) => parts.some(({ elements }) => elements.some(({ id }) => id === "bb-vert2s")));
  const joins = blocks.find(({ block }) => block.joins);
  const bonus = [
    ...(joined ? [{ text: joins!.block.joins!, points: 0.3, block: joins! }] : []),
    ...(held ? [{ text: SKILL["bb-vert2s"]!.name, points: 0.3, block: held }] : []),
  ];
  const met = blocks.filter(({ asked, problem }) => asked && !problem);
  const rc = 0.5 * met.length;
  return {
    blocks,
    joined,
    rc,
    bonus: bonus.map(({ text, points }) => ({ text, points })),
    d: round(rc + total(bonus)),
    now: round(0.5 * met.filter(({ ready }) => ready).length + total(bonus.filter(({ block }) => block.ready))),
  };
}
