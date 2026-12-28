import { choicesFor } from "../macro/code";
import { RFEG_BASE, SKILL, specOf, type Level } from "../macro/programme";
import { EL, VAULTS, type Cls, type Free, type Value } from "./elements";
import { broken } from "./follow";
import { isFree, type Step } from "./rules";

/** What the routines need of the season of the group: its level, and the elements that she chose where the programme leaves it open. */
export interface LevelAnswers {
  who: string;
  picks: Readonly<Record<string, string>>;
}
/** «base6» in the answers is B6 in the programme. */
export const levelOf = ({ who }: Pick<LevelAnswers, "who">): Level => RFEG_BASE.find(({ id }) => id === `B${who.slice(4)}`)!;

export interface Line extends Step {
  /** How she does it, from 0 to 4. Missing when it is the one of the season, or when nobody has said it. */
  mark?: number;
}
/** A space is a stop and `+` goes on without one; `=2` is the mark. */
export const readLines = (app: Free, text: string): Line[] =>
  text
    .split(" ")
    .flatMap((run) => run.split("+").map((one, k, all) => ({ one, link: k < all.length - 1 })))
    .flatMap(({ one, link }) => {
      const [id = "", mark] = one.split("=");
      // An element that is no longer in the list is dropped, and does not close the routine.
      if (!Object.hasOwn(EL[app], id)) return [];
      return [{ id, ...(link ? { link } : {}), ...(mark && /^[0-4]$/.test(mark) ? { mark: Number(mark) } : {}) }];
    })
    .map((line, n, all) => (n === all.length - 1 && line.link ? { id: line.id, ...("mark" in line ? { mark: line.mark } : {}) } : line));
export const writeLines = (lines: readonly Line[]) =>
  lines.map(({ id, mark, link }, n) => `${id}${mark === undefined ? "" : `=${mark}`}${n === lines.length - 1 ? "" : link ? "+" : " "}`).join("");

/** OURS, for a coach to correct: a whole routine that meets the level with what is usually learnt first. */
const START: Record<string, Record<Free, string>> = {
  B6: {
    UB: "1.101+p-45+2.105+p-45+p-pisar+1.104+p-45+6.104",
    BB: "1.201 2.101+2.202+2.112 4.107 3.101 4.109 5.208+6.104",
    // What goes forwards, before the last line with a salto: after it nothing acrobatic counts.
    FX: "1.101+1.205+1.107 3.105+3.105b+x-ext+x-rueda p-540 3.106+3.107+5.101",
  },
  B7: {
    UB: "1.101+2.101+p-quinta+2.101+c-5.108+1.104+2.101+p-molino+6.104",
    BB: "1.201 2.101+2.202+2.112 4.107 3.101 5.204 5.208+6.104",
    FX: "1.101+1.205+1.107 3.106+3.107+5.101 2.207 3.105+4.101",
  },
  B8: {
    UB: "1.101+2.201+p-quinta+5.207+1.104+2.201+3.201+6.104",
    BB: "1.201 2.101+2.202+2.107 4.107+4.109 3.101 5.204 5.208+6.104",
    FX: "1.101+1.205+1.307 3.106+3.107+5.201 2.201 3.105+4.101",
  },
  B9: {
    UB: "1.101+2.201+2.305+5.207+1.104+2.201+3.301+3.201t+3.206t+3.201+6.204",
    BB: "1.201 2.305+2.202+2.207 4.109+5.204 3.101 4.107 5.208+6.104",
    FX: "1.101+1.205+1.307 3.106+3.107+5.201b 2.201 3.105+4.101",
  },
  B10: {
    UB: "1.101+2.201+2.305+5.308+5.207+1.104+2.201+3.301+3.201t+3.206t+3.201+6.204",
    BB: "1.201 2.305+2.202+2.207 4.108 3.201 4.109+5.204 5.208+6.204",
    FX: "1.101+1.205+1.307 3.106+3.107+5.201b 2.201 3.105+4.202",
  },
};
/** Where she starts, with the elements that she chose in the season when they fit in the same place. */
export function startOf(answers: LevelAnswers, app: Free): Line[] {
  const level = levelOf(answers);
  let lines = readLines(app, START[level.id]![app]);
  for (const [skill, fig] of Object.entries(answers.picks)) {
    const usual = level.propose?.[skill] ?? SKILL[skill]?.fig;
    const n = lines.findIndex(({ id }) => id === usual);
    const [old, hers] = [EL[app][usual ?? ""], EL[app][fig]];
    if (n < 0 || !old || !hers || hers.cls !== old.cls || lines.some(({ id }) => id === fig)) continue;
    const next = lines.map((line, k) => (k === n ? { ...line, id: fig } : line));
    if (!broken(app, next)) lines = next;
  }
  return lines;
}

// ---------- Base 1 to 5: the content is the one of the programme

/** One element of a requirement, with what the programme lets her choose in it. */
export interface Slot {
  /** An element of the routines, or a skill of the season. */
  from: readonly string[];
  start: string;
}
export interface Part {
  /** The one of the season: it is marked there and here. */
  skill: string;
  slots: readonly Slot[];
}
export interface Block {
  code: string;
  parts: readonly Part[];
  /** What the programme says of it, besides the elements. */
  notes: readonly string[];
  /** Without a stop, it earns 0.30 more. */
  joins?: string;
}
const upTo = (app: Free, value: Value, cls: Cls, test: (id: string) => boolean = () => true) =>
  Object.values(EL[app]).flatMap((el) => (el.cls === cls && !el.only && (!el.value || el.value <= value) && test(el.id) ? [el.id] : []));
const several = (from: readonly string[], ...starts: string[]): Slot[] => starts.map((start) => ({ from, start }));
const coded = (app: Free) => (id: string) => Boolean(EL[app][id]!.fig);
const leap = (id: string) => EL.FX[id]!.tags.has("leap");
/** COP 12.3: neither rolls nor handstands are the acrobatic element of a requirement. */
const acrobatic = (id: string) => !EL.BB[id]!.tags.has("rol") && !EL.BB[id]!.tags.has("pino");
const mount = (value: Value) => several(upTo("BB", value, "entrada"), "x-entrada");
const roundOff = several(["bb-rondada", ...upTo("BB", "B", "salida")], "bb-rondada");

/** RFEG 6 to 9: only where the page of the level leaves something to choose. */
const OPEN: Record<string, Record<string, readonly Slot[]>> = {
  B2: { "bb-entrar": mount("B"), "fx-giro180": several(["fx-giro180", "2.101"], "fx-giro180") },
  B3: {
    "bb-entrar": mount("A"),
    "bb-serie-a": several(upTo("BB", "A", "salto"), "2.110", "x-ext"),
    "fx-pasaje-a": several(upTo("FX", "A", "salto", leap), "1.101", "1.111"),
  },
  B4: {
    subir: several(["subir", "molino-pierna"], "subir"),
    "bb-entrar": mount("B"),
    "bb-serie3": several(upTo("BB", "A", "salto"), "2.101", "2.110", "x-ext"),
    "bb-vert10": several(["bb-vert10", "bb-vert2s"], "bb-vert10"),
    "bb-rondada": roundOff,
    "fx-pasaje-ab": several(upTo("FX", "B", "salto", leap), "1.101", "1.111"),
  },
  B5: {
    "bb-entrar": mount("B"),
    "bb-serie3": several(upTo("BB", "B", "salto", coded("BB")), "2.101", "2.110", "2.112"),
    "bb-acro": several(upTo("BB", "B", "acro", acrobatic), "4.107"),
    "bb-giro-g3": several(upTo("BB", "B", "giro"), "3.101"),
    "bb-rondada": roundOff,
    "fx-pasaje-b": several(upTo("FX", "B", "salto", leap), "1.101", "1.205"),
    "fx-giro360": several(upTo("FX", "B", "giro", (id) => id !== "2.201"), "2.101"),
  },
};
/** RFEG 7 to 9: where going on without a stop earns 0.30. */
const JOINS: Record<string, readonly [code: string, text: string]> = {
  B3: ["R2", "Los vuelos, seguidos de la vuelta al apoyo"],
  B4: ["R1", "Los vuelos, seguidos de la vuelta al apoyo"],
  B5: ["R2", "El kippe, seguido del impulso"],
};
export function blocksOf(level: Level, app: Free): Block[] {
  const joins = app === "UB" ? JOINS[level.id] : undefined;
  return specOf(level, app).reqs.map(({ code, skills, choice, limit }) => ({
    code,
    parts: skills.map((skill) => ({ skill, slots: OPEN[level.id]?.[skill] ?? [{ from: [skill], start: skill }] })),
    notes: [choice, limit].filter((text): text is string => Boolean(text)),
    ...(joins?.[0] === code ? { joins: joins[1] } : {}),
  }));
}
/** The name of the place in what is saved. */
export const slotKey = (code: string, part: number, slot: number) => `${code}.${part}.${slot}`;
export const isAsked = ({ code }: Pick<Block, "code">) => /^R\d/.test(code);

// ---------- The vault

export interface VaultChoice {
  id: string;
  name: string;
  d: number;
  note: string;
}
/** Base 1 and 2 have one; Base 3 to 5, two to choose from (RFEG 7 to 9); after that, the Code. */
export function vaultsOf(answers: LevelAnswers): VaultChoice[] {
  const level = levelOf(answers);
  if (!isFree(level.id)) {
    const { reqs } = specOf(level, "VT");
    const names = reqs.map(({ skills }) => skills.map((id) => SKILL[id]!.name).join(" y "));
    const two = reqs.some(({ code }) => code === "b");
    return two
      ? reqs.map(({ code }, n) => ({ id: code, name: names[n]!, d: code === "b" ? 2.5 : 2, note: `Salto ${code}` }))
      : [{ id: "", name: names.map((name, n) => (n ? name.charAt(0).toLowerCase() + name.slice(1) : name)).join(", "), d: 2, note: "Obligatorio" }];
  }
  const skill = vaultSkill(level)!;
  const now = vaultFig(answers);
  const known = VAULTS.filter(({ group }) => level.id !== "B6" || group === 1);
  // One that she chose in the season and is not of the usual ones.
  const hers = known.some(({ fig }) => fig === now) ? undefined : choicesFor(skill, level).find(({ fig }) => fig === now);
  const others = hers ? [{ fig: hers.fig, group: hers.group, points: Number(hers.value.replace(",", ".")), name: hers.name }] : [];
  return [...known, ...others]
    .sort((a, b) => a.points - b.points)
    .map(({ fig, group, points, name }) => ({ id: fig, name, d: points, note: `Código ${fig}, grupo ${group}` }));
}
/** The next one by its points that begins the same way. To turn over, or to change the entry, is for her coach to decide. */
export function nextVault(vaults: readonly VaultChoice[], now: VaultChoice): VaultChoice | undefined {
  // Of the first group, 1.4 to 1.6 begin with a round-off.
  const entry = ({ id }: VaultChoice) => (/^1\.[4-6]/.test(id) ? "rondada" : /^\d/.test(id) ? id.charAt(0) : "");
  return vaults.find((one) => one.d > now.d && entry(one) === entry(now));
}
/** The vault of a free level is the one that the season prepares. */
export const vaultSkill = (level: Level) => specOf(level, "VT").reqs[0]!.skills.find((id) => SKILL[id]!.pick);
export const vaultFig = (answers: LevelAnswers) => {
  const level = levelOf(answers);
  const skill = vaultSkill(level)!;
  return answers.picks[skill] ?? level.propose?.[skill] ?? SKILL[skill]!.fig!;
};
