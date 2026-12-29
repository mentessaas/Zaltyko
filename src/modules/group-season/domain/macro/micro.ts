/** One week of the macrocycle, day by day: apparatus, elements, doses and strength. The numbers are OURS where nothing else is said. */
import { daysBetween, plus } from "../dates";
import { backAt, bonusOf, isForeseen, isReadyAt, partsOf, phaseOf, rateOf, skillAs, vaultAt, type Macro, type MicroType, type Phase, type Track } from "./macro";
import { elementsOf, inPart, rhythmicWeek } from "./micro-rhythmic";
import { careOf, closeTo, physicalOf, type Exercise } from "./physical";
import { appsOf, SKILL, specOf, sportOf, type App, type Level, type Sport } from "./programme";
import { RUNS } from "./programme-men";

export interface Work {
  ids: readonly string[];
  /** The elements, with the one of the Code where there is one chosen. */
  names: string[];
  /** The requirement it is for: «R1», «Previo», «Salida», «+0,30» or the level it comes from. */
  code: string;
  kind: Track["kind"];
  phase: Phase;
  sets: number;
  reps: number;
  how: string;
}
export interface Block {
  app: App;
  /** Of rhythmic: which routine it is. */
  label?: string;
  minutes: number;
  work: Work[];
  /** Of rhythmic: parts of the routine; how many of the whole ones have to be clean, and with how many mistakes at most; and how it is done. */
  parts?: number;
  clean?: number;
  faults?: number;
  note?: string;
  /** Half and whole routines. */
  half: number;
  full: number;
  /** Requirements of composition that she still has to choose. */
  pending: string[];
  /** What the routine cannot have yet. */
  without: string[];
  /** It counts because the plan foresees it at 3, and she has not marked it: she has to see it first. */
  unseen: string[];
}
export interface Session {
  sport: Sport;
  date: string;
  /** The last class before a competition: the day before, or a few days before. */
  eve: boolean;
  /** All the apparatus in a row and with a judge, a week before. */
  rehearsal: boolean;
  /** Landings from the air of each gymnast, and how many at most. */
  landings: number;
  limit: number;
  basics: string;
  /** What looks after the joints, in the warm-up. */
  care: Exercise[];
  /** What is measured that day. */
  checks: string[];
  warm: number;
  physical: number;
  art: number;
  /** Of rhythmic: what is done at the barre and in the centre. */
  barre?: Exercise[];
  /** The end of the class, flexibility included. */
  calm: number;
  blocks: Block[];
  strength: Exercise[];
  /** The rest between sets. */
  rest: string;
  stretch: Exercise[];
}
/** OURS. On the pommel horse a try lasts a few seconds: more of them fit in the same time. */
const SHORT = 1.6;
type Item = Omit<Work, "sets" | "reps" | "how"> & { weight: number };

/**
 * Landings from the air that a girl does in a day, box jumps and routines included: four for each year of age. In rhythmic, the leaps, to both sides.
 * OURS: no document gives a safe number. Under what has been measured in women's artistic of about 16 years, 105 jumps in a class on average, from
 * 60 to 150 (Zhou and Yang, 2025, https://doi.org/10.3389/fphys.2025.1645514).
 */
export const landingsOf = (age: number) => age * 4;
/** Of the landings of a day, the part that an easier week takes. */
const EASY: Record<MicroType, number> = { O: 1, CH: 1, A: 0.8, C: 0.6, R: 0.6 };
/** What flies or ends in a salto: it waits after a holiday. */
export const FLIES = /^(bb|ub)-salida$|^bb-(serie-)?vuelo$|acro-b$|mortal|flic|linea|doble|pirueta|delchev|magyar$/;
/** Coming back, the landings grow week by week, by about a third, until there are as many as before. */
const RAMP = { long: [0.15, 0.25, 0.35, 0.5, 0.65, 0.85], short: [0.3, 0.45, 0.6, 0.8] } as const;
const WARM = 15;
const CALM = 5;
/** A week has at most a third more landings than the hardest of the three before it, once it has more than a full day of them. */
const RISE = 1.35;
/** From easy to hard: until one is there, they compete with the one before. */
const DISMOUNTS: Partial<Record<App, readonly string[]>> = {
  VT: ["paloma-esp", "vt-paloma", "vt-g1", "vt-fig"],
  UB: ["imp-salida", "poltron", "poltron-180", "ub-salida"],
  BB: ["bb-salto-fin", "bb-rondada", "bb-salida"],
  FX: [],
  PH: [],
  SR: ["msr-salida-ap", "msr-mortal", "msr-mortal-pl", "msr-doble", "msr-doble-libre"],
  PB: ["mpb-lateral", "mpb-salida-pino", "mpb-mortal", "mpb-mortal-pl"],
  HB: ["mhb-salida-ap", "mhb-mortal", "mhb-mortal-pl", "mhb-doble"],
};
/** In men's, the vault goes from the salto onto the mats to the ones of the Code. */
const VAULTS_MEN = ["mvt-mortal-ag", "mvt-mortal-carp", "mvt-rondada", "mvt-paloma", "mvt-fig", "mvt-fig2"];
/** A dismount, by its code in women's and by what it is in men's, where it belongs to the last section. */
const isOut = (code: string, ids: readonly string[]) => code === "Salida" || ids.some((id) => SKILL[id]!.out);

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
const five = (value: number) => Math.round(value / 5) * 5;
/** Elements that a whole routine has. */
const elementsIn = (level: Level, app: App) =>
  level.kind === "libre" && app !== "VT" ? 8 : specOf(level, app).reqs.reduce((sum, { skills }) => sum + skills.length, 0);
/** It lands from something that turns over: it is drilled every week, or it does not go in the routine. */
const isFlight = (id: string) => SKILL[id]!.impact === true && SKILL[id]!.family === "acro";
const landingsIn = (id: string) => (SKILL[id]!.impact ? (SKILL[id]!.land ?? 1) : 0);
const listed = (all: readonly string[]) => (all.length > 1 ? `${all.slice(0, -1).join(", ")} y ${all.at(-1)}` : (all[0] ?? ""));

/** How many landings, or leaps in rhythmic, there can be that day: fewer in an easier week and in the ones after a holiday. */
function limitOn(macro: Macro, n: number, date: string): number {
  const { days, long } = backAt(macro, date);
  const ramp = RAMP[long ? "long" : "short"][Math.floor(days / 7)] ?? 1;
  return Math.round(landingsOf(macro.input.youngest) * Math.min(EASY[macro.weeks[n]!.micro!], ramp));
}

/** What opens the class: only what they already do, and nothing that lands when they have just come back or are about to compete. */
const WARM_LANDINGS = 3;
function basicsOf(macro: Macro, n: number, calm: boolean): { text: string; landings: number } {
  const has = (id: string) => (macro.tracks.some((one) => one.id === id) ? isReadyAt(macro, id, n) : macro.past.has(id));
  const { stage } = macro;
  const men = sportOf(macro.input.level) === "gam";
  const lands = !calm && has(men ? "mfx-rondada" : "fx-rondada");
  // SOURCED: moving and not holding a stretch before what jumps (Di Cagno, 2010); wrists and ankles every day (Gymnastics BC, 2020).
  const text = `Movilidad activa, muñecas y tobillos. ${listed([
    has("f-pino") ? `Pino 5 × ${stage < 2 ? 5 : stage < 5 ? 10 : 15} s` : "Pino contra la pared",
    ...(has("f-vad") ? ["4 volteretas"] : []),
    ...(has(men ? "mfx-rueda" : "fx-rueda-pj") ? ["4 ruedas"] : []),
    ...(lands ? ["3 rondadas"] : []),
    ...(!calm && has("fx-arco") ? ["3 arcos"] : []),
    ...(!calm && men && has("mph-2") ? ["2 series de molinos en la seta"] : []),
  ])}`;
  return { text, landings: lands ? WARM_LANDINGS : 0 };
}

/** OURS. What each apparatus of men's asks of the body: hanging, holding on the hands or falling. Two alike are not put on the same day when it can be helped. */
const ASKS: Partial<Record<App, "caer" | "apoyo" | "colgar">> = { FX: "caer", VT: "caer", PH: "apoyo", PB: "apoyo", SR: "colgar", HB: "colgar" };

/** Which apparatus goes on which day. SOURCED: two or three in a day (Nanu and Savu). In men's, OURS: no document gives a rule. */
function deal(macro: Macro, n: number): Session[] {
  const { input } = macro;
  const { level } = input;
  const men = sportOf(level) === "gam";
  const apps = appsOf(level);
  const week = macro.weeks[n]!;
  const parts = partsOf(macro, week.period!);
  const art = parts.A ? Math.max(10, five((input.minutes * parts.A) / 100)) : 0;
  const wanted = Math.max(10, five((input.minutes * parts.F) / 100) - WARM);
  const tech = input.minutes - WARM - CALM - art - wanted;
  // With six, four in a day only when they come once or twice a week.
  const per = men ? clamp(Math.floor(tech / 20), 2, input.days.length * 3 >= apps.length ? 3 : 4) : tech >= 75 ? 3 : 2;
  const each = Math.floor(tech / per / 5) * 5;
  const physical = input.minutes - WARM - CALM - art - each * per;
  const block = (app: App, minutes: number): Block => ({ app, minutes, work: [], half: 0, full: 0, pending: [], without: [], unseen: [] });

  const near = [week, macro.weeks[n + 1]].flatMap((one) => one?.dates ?? []);
  const isEve = (date: string) =>
    input.meets.some((meet) => meet.date > date && daysBetween(date, meet.date) <= 4 && !near.some((one) => one > date && one < meet.date));
  // A week before competing, the last class is as the day: every apparatus, one routine in each.
  const quarter = Math.floor((input.minutes - WARM - CALM - 10) / apps.length / 5) * 5;
  /** The last class before competing: ten minutes on each, or five when there is no time for more. */
  const short = input.minutes >= WARM + CALM + 10 * apps.length ? 10 : 5;
  const last = [...week.dates].reverse().find((date) => !isEve(date));
  const judged = week.micro === "A" && week.content === "completo" && week.dates.length > 1 && quarter >= 10 && backAt(macro, week.dates[0]!).days >= 14 ? last : undefined;
  const sessions = week.dates.map((date, i): Session => {
    const eve = isEve(date);
    const rehearsal = date === judged;
    const { days } = backAt(macro, date);
    const limit = limitOn(macro, n, date);
    const { text, landings } = basicsOf(macro, n, eve || days < 14);
    const some = { sport: sportOf(level), date, eve, rehearsal, landings, limit, basics: text, care: careOf(sportOf(level), i, eve), checks: [], warm: WARM, calm: CALM, strength: [], rest: "", stretch: [] };
    // Short: every apparatus, once and without tiring. With two days or more until then, one routine in each.
    if (eve) return { ...some, physical: 0, art: 0, blocks: apps.map((app) => block(app, short)) };
    if (rehearsal) return { ...some, physical: 0, art: input.minutes - WARM - CALM - quarter * apps.length, blocks: apps.map((app) => block(app, quarter)) };
    return { ...some, physical, art, blocks: [] };
  });
  const work = sessions.filter(({ eve, rehearsal }) => !eve && !rehearsal);
  const S = work.length;
  const total = per * S;
  // Two days of vault from four sessions on. Who only has one class a week does it every other week. The rest by turns.
  const seldom = S && input.days.length * per < apps.length ? n % 2 : 0;
  const rest: App[] = men ? ["FX", "PH", "SR", "PB", "HB"] : ["FX", "BB", "UB"];
  const slots = Object.fromEntries(rest.map((app) => [app, 0])) as Record<App, number>;
  slots.VT = total >= apps.length ? (S >= 4 ? 2 : 1) : seldom;
  for (let i = slots.VT; i < total; i += 1) {
    const turn = (app: App) => (rest.indexOf(app) + n) % rest.length;
    const [app] = rest.filter((one) => slots[one] < S).sort((a, b) => slots[a] - slots[b] || turn(a) - turn(b));
    if (app) slots[app] += 1;
  }
  // The vault is given its days first: before a competition, the last one is two or three days away from it.
  const soon = week.micro === "C" || week.micro === "A";
  const alike = ({ blocks }: Session, app: App) => (men ? blocks.filter((one) => ASKS[one.app] === ASKS[app]).length : 0);
  for (const app of ["VT", ...[...rest].reverse().sort((a, b) => slots[b] - slots[a])] as App[]) {
    for (let i = 0; i < slots[app]; i += 1) {
      const aim = app === "VT" && soon ? (i === 0 ? S - 1 : 0) : ((i + 0.5) * S) / slots[app];
      const [free] = work
        .map((session, k) => ({ session, k }))
        .filter(({ session }) => session.blocks.length < per && !session.blocks.some((one) => one.app === app))
        .sort((a, b) => alike(a.session, app) - alike(b.session, app) || (app === "VT" ? 0 : a.session.blocks.length - b.session.blocks.length) || Math.abs(a.k - aim) - Math.abs(b.k - aim));
      free?.session.blocks.push(block(app, each));
    }
  }
  // The vault goes first, with fresh legs.
  for (const { blocks } of sessions) blocks.sort((a, b) => Number(b.app === "VT") - Number(a.app === "VT"));
  return sessions;
}

/** Whether a class is one of the first ones on that apparatus since they came back. */
function easingOf(macro: Macro, n: number, sessions: readonly Session[]): (app: App, date: string) => boolean {
  const first = sessions[0]!.date;
  if (backAt(macro, first).days >= 14) return () => false;
  const before = [n - 2, n - 1].flatMap((k) => (macro.weeks[k]?.dates.length ? deal(macro, k) : []));
  return (app, date) => {
    const { days, long } = backAt(macro, date);
    if (days >= 14) return false;
    if (long) return true;
    const since = plus(date, -days);
    return [...before, ...sessions].filter((one) => one.date >= since && one.date <= date && one.blocks.some((block) => block.app === app)).length <= 2;
  };
}

export const lengthOf = ({ warm, physical, art, calm, blocks }: Session) => warm + physical + art + calm + blocks.reduce((sum, { minutes }) => sum + minutes, 0);

/** Each week looks at the ones before it: they are made once for each plan. */
const made = new WeakMap<Macro, Map<number, Session[]>>();
export function sessionsOf(macro: Macro, n: number): readonly Session[] {
  if (!macro.weeks[n]?.dates.length) return [];
  if (!made.has(macro)) made.set(macro, new Map());
  const weeks = made.get(macro)!;
  if (!weeks.has(n)) {
    const sessions = sportOf(macro.input.level) === "gr" ? rhythmicWeek(macro, n, (date) => limitOn(macro, n, date)) : makeWeek(macro, n);
    const { controls } = macro.weeks[n]!;
    if (controls.includes("Tests físicos")) sessions.find(isTested)?.checks.push("Tests físicos, en lugar de la fuerza");
    if (controls.includes("Control técnico")) [...sessions].reverse().find(({ eve }) => !eve)?.checks.push("Control técnico: mira cada elemento y márcalo de 0 a 4");
    for (const session of sessions) if (lengthOf(session) < macro.input.minutes) session.checks.push(`Clase corta, de ${lengthOf(session)} minutos`);
    weeks.set(n, sessions);
  }
  return weeks.get(n)!;
}

/** The day of the tests: the first one with its physical part. */
export const isTested = ({ physical }: Session) => physical > 0;

function makeWeek(macro: Macro, n: number): Session[] {
  const week = macro.weeks[n]!;
  const { input, rank, stage: far, lead } = macro;
  const { level } = input;
  const men = sportOf(level) === "gam";
  const sessions = deal(macro, n);
  /** Coming back, the first two classes on each apparatus; and the first two weeks of the season, all of them. */
  const easing = easingOf(macro, n, sessions);
  /** What competes is what was in the rehearsal: in the week of a competition, it counts what there was in the one before. */
  let at = n;
  while (macro.weeks[at]?.micro === "C" && at > 0) at -= 1;
  if (week.micro !== "C" || macro.weeks[at]!.micro !== "A") at = n;
  const rehearsed = at < n ? sessionsOf(macro, at).find(({ rehearsal }) => rehearsal) : undefined;
  const heldBack = (track: Track) =>
    at < n && (track.state[at] !== "listo" || Boolean(rehearsed?.blocks.find(({ app }) => app === track.app)?.without.includes(track.said)));
  const by = new Map(macro.tracks.map((track) => [track.id, track]));
  const stage = week.content!;
  const bonusCode = `+${bonusOf(level).toFixed(2).replace(".", ",")}`;
  const say = (id: string) => by.get(id)?.said ?? skillAs(id, level).said;

  for (const app of appsOf(level)) {
    const mine = sessions.flatMap((session) => session.blocks.filter((one) => one.app === app).map((block) => ({ block, session })));
    if (!mine.length) continue;
    const spec = specOf(level, app);
    const routines = stage === "medio" || stage === "completo";
    const vault = app === "VT" ? vaultAt(macro, at) : null;
    /** What is judged this year. */
    const all = [...spec.reqs, ...(spec.comp ?? []).map((id) => ({ code: "Salida", skills: [id] as readonly string[] }))];
    const codeOf = (id: string) => all.find(({ skills }) => skills.includes(id))?.code;
    const tracks = macro.tracks.filter((track) => track.app === app).map((track) => ({ track, phase: heldBack(track) ? null : phaseOf(macro, track, n) }));

    // ---------- What is being learnt
    const learning = tracks.filter(({ phase }) => phase === "aprendizaje" || phase === "perfeccionamiento");
    const inside = new Set(learning.map(({ track }) => track.id));
    const labelOf = ({ id, kind }: Track) => {
      if (kind === "bonus") return macro.bonuses.has(id) ? bonusCode : "Previo";
      if (kind === "next") return input.levels[rank + 1]?.id ?? "";
      if (kind === "extra") return "Tuyo";
      return kind === "step" ? "Previo" : (codeOf(id) ?? "Previo");
    };
    const fresh = learning.map(
      ({ track, phase }): Item => ({
        ids: [track.id],
        names: [track.said],
        code: labelOf(track),
        kind: track.kind,
        phase: phase!,
        weight: track.kind === "next" ? 0.8 : track.kind === "bonus" ? 1.2 : 2,
      })
    );

    // ---------- What they already do
    const isOpen = ({ skills }: { skills: readonly string[] }) => skills.some((id) => SKILL[id]!.open);
    const pending = spec.reqs.filter(isOpen).map(({ code }) => code);
    const chosen = (code: string) => !vault || code === vault || (stage === "elementos" && code === "a");
    const phaseIn = (id: string) => (heldBack(by.get(id)!) ? null : phaseOf(macro, by.get(id)!, n));
    const held = [
      ...all.filter(({ code }) => chosen(code)).map(({ code, skills }) => ({
        code,
        kind: "own" as const,
        ids: skills.filter((id) => !SKILL[id]!.open && !inside.has(id) && phaseIn(id)),
      })),
      ...tracks
        .filter(({ track, phase }) => (track.kind === "bonus" || track.kind === "extra") && phase && !inside.has(track.id))
        .map(({ track }) => ({ code: track.kind === "extra" ? "Tuyo" : bonusCode, kind: track.kind, ids: [track.id] })),
    ]
      .filter(({ ids }) => ids.length)
      .map((one): Item => {
        const phase = phaseIn(one.ids[0]!)!;
        const joined = phase === "consolidacion" && one.ids.length > 1 && week.period !== "transitorio";
        return { ...one, names: one.ids.map(say), phase: joined ? "enlace" : phase, weight: 1 };
      });
    /** Of a level written by the club, its vault has a number and not a name. */
    const theVault = (code: string) => code === "Salto" || (app === "VT" && Boolean(level.own));
    // Until the new dismount or vault is there, the best of the ones before that they already do.
    const [oldVault] = Object.entries(input.levels[rank - 1]?.propose ?? {});
    /** In a level of the club, the vaults that the lists before it asked for, from the first one to the last. */
    const ownBefore = level.own && app === "VT" ? (input.brought ?? []).flatMap((one) => (one.own ? specOf(one, app).reqs.flatMap(({ skills }) => skills) : [])) : [];
    /** The new vault is there by the plan and not by her mark: the one before stays beside it. */
    const newVault = app === "VT" ? tracks.find(({ track }) => (vault ? codeOf(track.id) === "b" : track.kind === "own") && isForeseen(macro, track, at))?.track : undefined;
    if (newVault && vault === "b") {
      const [first] = spec.reqs[0]!.skills;
      held.unshift({ code: "a", ids: [first!], names: [say(first!)], kind: "own", phase: routines ? (stage as Phase) : "consolidacion", weight: 1 });
    }
    for (const { code, skills: whole } of routines ? all.filter((one) => theVault(one.code) || (men && one.code === "a" && vault === "a") || isOut(one.code, one.skills)) : []) {
      const skills = app === "VT" || code === "Salida" ? whole : whole.filter((id) => SKILL[id]!.out);
      const done = (ids: readonly string[]) => ids.every((id) => isReadyAt(macro, id, n) && !heldBack(by.get(id)!));
      if (done(skills) && !(newVault && theVault(code))) continue;
      // In a list of the club, another vault or dismount of the same list that they already do is the one that they compete with.
      if (level.own && all.some((one) => one.code !== code && (theVault(one.code) || isOut(one.code, one.skills)) && done(one.skills))) continue;
      const ladder = men && app === "VT" ? VAULTS_MEN : (DISMOUNTS[app] ?? []);
      const at0 = ladder.indexOf(skills[0]!);
      // One of the library is not in the ladder: any of ours that they already do is before it, but not one that is left open.
      const before = at0 < 0 && level.own ? ladder.filter((id) => !SKILL[id]!.pick) : ladder.slice(0, Math.max(0, at0));
      const usual = [...before, ...ownBefore].reverse().find((id) => (by.has(id) ? isReadyAt(macro, id, at) : macro.past.has(id)));
      const name = app === "VT" && oldVault ? skillAs(oldVault[0], level, oldVault[1]).said : usual && SKILL[usual]!.name;
      if (name) held.unshift({ code, ids: [usual ?? "vt-paloma"], names: [name], kind: "own", phase: stage as Phase, weight: 1 });
    }
    // Requirements of composition: until she chooses them, what the level before asked for.
    const under = pending.length ? input.levels.slice(0, rank).reverse().find((one) => !specOf(one, app).reqs.some(isOpen)) : undefined;
    for (const { code, skills } of under ? specOf(under, app).reqs : []) {
      if (code !== "Entrada") held.push({ code: under!.id, ids: skills, names: skills.map(say), kind: "own", phase: "consolidacion", weight: 1 });
    }
    // With little of this level yet, what the one before asked for is not left to go cold.
    const lower = input.levels[rank - 1];
    if (app !== "VT" && stage === "elementos" && held.length < 3 && !under && lower) {
      for (const { skills } of specOf(lower, app).reqs.filter(({ code }) => code !== "Entrada" && code !== "a" && code !== "b")) {
        const ids = skills.filter((id) => !SKILL[id]!.open && !by.has(id) && macro.past.has(id));
        if (ids.length) held.push({ code: lower.id, ids, names: ids.map(say), kind: "own", phase: "consolidacion", weight: 1 });
      }
    }
    // Four in a row have the one, the two and the three inside.
    for (const run of RUNS) {
      const inRun = held.filter(({ ids }) => ids.some((id) => run.includes(id)));
      if (inRun.length < 2) continue;
      const far = ({ ids }: Item) => Math.max(...ids.map((id) => run.indexOf(id)));
      const [longest, ...inside] = inRun.sort((a, b) => far(b) - far(a));
      const codes = inRun.map(({ code }) => code).filter((code) => /^S/.test(code)).sort();
      if (codes.length > 1) longest!.code = `${codes[0]} a ${codes.at(-1)}`;
      for (const one of inside) held.splice(held.indexOf(one), 1);
    }
    /** What the routine should have: asked for, or the dismount that its value needs. */
    const wanted = tracks.filter(({ track }) => track.kind === "own" || (track.kind === "option" && app !== "VT" && macro.shown.has(track.id))).map(({ track }) => track);
    const missing = wanted.filter((track) => track.state[n] !== "listo" || heldBack(track)).map(({ said }) => said);
    const waiting = wanted.filter((track) => track.state[n] === "listo" && FLIES.test(track.id)).map(({ said }) => said);
    const unseen = app === "VT" ? (newVault ? [newVault.said] : []) : wanted.filter((track) => isForeseen(macro, track, n)).map(({ said }) => said);

    // From one whole routine to two, a third more each week.
    const climb = lead.filter((k) => k <= n && macro.weeks[k]!.period === "competitivo" && macro.weeks[k]!.micro === "O").length;
    let lastHard = "";
    /** The last day that each thing was drilled. */
    const drilled = new Map(
      sessionsOf(macro, n - 1).flatMap(({ date, blocks }) => blocks.flatMap(({ work }) => work.flatMap(({ ids, how }) => (how === SOFT ? [] : ids.map((id) => [id, date] as const)))))
    );
    mine.forEach(({ block, session }, i) => {
      const { eve, rehearsal, date } = session;
      const careful = easing(app, date);
      block.pending = pending;
      // Just back: what flies or ends in a salto waits, and there are no whole routines.
      // And before competing, a vault that she has not marked is not vaulted: only the one of the rehearsal.
      const untold = newVault && (week.micro === "A" || week.micro === "C") ? newVault.said : null;
      const ready = held.filter(({ ids, names }) => !(careful && ids.some((id) => FLIES.test(id))) && !(untold && names.includes(untold)));
      // SOURCED as a ceiling: 39 whole routines in 23 h near the competition (Nanu and Savu). OURS: two on each apparatus,
      // one in the week before, and only every other day in the last one.
      const eveOfDay = eve && input.meets.some((meet) => meet.date === plus(date, 1));
      if (app !== "VT" && !eveOfDay && routines && careful) block.half = 1;
      else if (app !== "VT" && !eveOfDay && stage === "completo") {
        if (eve || rehearsal) block.full = 1;
        else if (week.micro === "R") block.half = 1;
        else if (week.micro === "C") block.full = i % 2 ? 0 : 1;
        else block.full = week.period === "competitivo" && week.micro === "O" && i % 3 < climb ? 2 : 1;
      } else if (app !== "VT" && !eve && stage === "medio") block.half = week.micro === "R" ? 1 : 2;
      if (app !== "VT" && (block.half || block.full)) {
        block.without = careful ? [...missing, ...waiting] : missing;
      }

      // Each thing once a week: first the dismount and what lands, and of the rest, what does not fit is not always the same.
      const out = ready.filter(({ code, ids }) => isOut(code, ids));
      const first = [...out, ...ready.filter((one) => !out.includes(one) && (app === "VT" || one.ids.some(isFlight)))];
      const rest = ready.filter((one) => !first.includes(one));
      const from = rest.length ? n % rest.length : 0;
      const byTurns = app === "VT" ? first : [...first, ...rest.slice(from), ...rest.slice(0, from)].filter((_, k) => (k + n) % mine.length === i);
      const near = eve || rehearsal || week.micro === "C" || (app === "VT" && week.micro === "A");
      // A week to recover while the load is still going up has to be easier than the ones before it too.
      const most = near ? (eve || rehearsal ? 1 : 2) : week.period === "transitorio" || (week.micro === "R" && week.load < 45) ? 2 : week.micro === "A" || week.micro === "R" ? 3 : 5;
      // In the week of a competition, only what is ready. Just back, nothing new that lands.
      const open = careful ? fresh.filter(({ ids }) => !ids.some((id) => SKILL[id]!.impact || FLIES.test(id))) : fresh;
      // Three at most, and by turns: whatever is being learnt has its day in the week.
      const turns = (all: readonly Item[], many: number) => all.map((_, k) => all[(k + i * many + n) % all.length]!).slice(0, many);
      const news = near ? [] : [...turns(open.filter(({ kind }) => kind !== "next"), 3), ...turns(open.filter(({ kind }) => kind === "next"), 1)];
      // With a routine that day, what lands and is about to go more than a week without being drilled goes first.
      const cold = (id: string) => isFlight(id) && !(drilled.has(id) && daysBetween(drilled.get(id)!, date) <= 7);
      const due = block.half || block.full ? ready.filter(({ ids }) => ids.some(cold)).slice(0, 2) : [];
      const turnsOf = byTurns.length ? byTurns : ready.slice(0, 1);
      const others = turnsOf.filter((one) => !due.includes(one));
      const dismount = others.filter(({ code, ids }) => isOut(code, ids));
      const take = [...due, ...dismount, ...news, ...others.filter((one) => !dismount.includes(one))].slice(0, Math.max(most, due.length));
      for (const { ids } of take) for (const id of ids) drilled.set(id, date);
      const inside = block.half + block.full > 0;
      block.unseen = unseen.filter((name) => !block.without.includes(name) && (inside || take.some(({ names }) => names.includes(name))));
      // The vault of the level, although it is not ready: it is the one they compete with, and with the help it needs.
      if (!take.length && app === "VT" && !careful) {
        const own = macro.tracks.find((track) => track.app === app && track.kind === "own" && track.state[at] !== "listo" && track.state[at] !== "espera");
        if (own) take.push({ ids: [own.id], names: [own.said], code: codeOf(own.id) ?? "Salto", kind: "own", phase: "perfeccionamiento", weight: 1 });
      }
      if (!take.length && !pending.length) {
        const id = spec.reqs[0]!.skills[0]!;
        const ids = [SKILL[id]!.after?.[0] ?? id];
        take.push({ ids, names: ids.map(say), code: "Base", kind: "own", phase: "consolidacion", weight: 1 });
      }

      // A run of vault for one girl takes the group about 35 seconds, and in men's with two stations beside it, 25; on the rest, three stations and 15 seconds for each element.
      const routine = block.full * elementsIn(level, app) + block.half * Math.ceil(elementsIn(level, app) / 2);
      const pace = Math.min(rateOf(far), (3 * 240) / input.girls);
      const fromLoad = week.load / 85;
      const quota =
        app === "VT"
          ? Math.min(Math.floor((block.minutes * 60) / (input.girls * (men ? 25 : 35))), eve ? 3 : near ? 5 : 10 * fromLoad)
          : eve
            ? 6
            : Math.max(4, (block.minutes / 60) * pace * (app === "PH" ? SHORT : 1) * (week.period === "competitivo" ? 0.6 : 1) * fromLoad - routine);
      const weight = take.reduce((sum, one) => sum + one.weight, 0);
      let hard = "";
      // OURS. One at a time on the runway: the others jump too.
      if (men && app === "VT" && !eveOfDay) block.note = "Dos estaciones mientras esperan: batida en trampolín y repulsión en colchoneta, 8 de cada una";
      block.work = take.map(({ weight: own, ...one }): Work => {
        const g = by.get(one.ids[0]!)?.g ?? SKILL[one.ids[0]!]!.g;
        const isNew = one.phase === "aprendizaje" || one.phase === "perfeccionamiento";
        const hits = one.ids.some((id) => SKILL[id]!.impact);
        const care = careful && (hits || g >= 3);
        // A new landing, never two days in a row.
        const soft = hits && isNew && app !== "VT" && Boolean(lastHard) && daysBetween(lastHard, date) <= 1;
        if (hits && isNew && !soft) hard = date;
        // What turns over twice is done few times.
        const twice = one.ids.some((id) => landingsIn(id) > 1);
        const reps = app === "VT" ? 1 : twice ? 3 : isNew ? (g >= 3 ? 3 : one.phase === "aprendizaje" ? 5 : 4) : one.phase === "consolidacion" ? 4 : 3;
        const easy = week.micro === "R" && week.period !== "transitorio";
        const top = care || easy ? (app === "VT" ? 4 : 2) : app === "VT" ? 8 : hits ? Math.max(2, Math.floor((twice ? 6 : g >= 4 ? 8 : 12) / reps)) : 6;
        const sets = eve ? (app === "VT" ? 2 : 1) : clamp(Math.round((quota * own) / weight / one.ids.length / reps), 2, top);
        return { ...one, reps, sets, how: howOf({ app, eve, isNew, care, soft, hits, first: one.phase === "aprendizaje", acro: SKILL[one.ids[0]!]!.family === "acro", out: isOut("", one.ids), high: one.ids[0] === "mvt-fig2", men }) };
      });
      if (hard) lastHard = hard;
    });
  }

  for (const session of sessions) spare(session, level);
  const total = () => sessions.reduce((sum, { landings }) => sum + landings, 0);
  const before = [1, 2, 3].flatMap((k) => sessionsOf(macro, n - k).length ? [sessionsOf(macro, n - k).reduce((sum, { landings }) => sum + landings, 0)] : []);
  const most = Math.max(0, ...before);
  // A week to recover has its own, lower.
  const cap = week.micro === "R" && week.period !== "transitorio" && most ? Math.max(landingsOf(input.youngest) / 2, 0.7 * most) : Math.max(landingsOf(input.youngest), RISE * most);
  if (total() > cap) {
    const share = cap / total();
    for (const session of sessions) {
      session.limit = Math.min(session.limit, Math.max(6, Math.floor(session.landings * share)));
      spare(session, level);
    }
  }
  prepare(macro, n, sessions, cap);
  // What lands and has not been drilled in the last seven days does not go in the routine, whoever does it.
  const drills = [...sessionsOf(macro, n - 1), ...sessions].flatMap(({ date, blocks }) =>
    blocks.flatMap(({ work }) => work.flatMap(({ ids, how }) => (how === SOFT ? [] : ids.map((id) => ({ id, date })))))
  );
  for (const { date, blocks } of sessions) {
    for (const block of blocks.filter(({ app, half, full }) => app !== "VT" && (half || full))) {
      const cold = macro.tracks.filter(
        ({ id, app, kind, state }) =>
          app === block.app && (kind === "own" || (kind === "option" && macro.shown.has(id))) && state[n] === "listo" && isFlight(id) &&
          !drills.some((one) => one.id === id && one.date <= date && daysBetween(one.date, date) <= 7)
      );
      block.without = [...new Set([...block.without, ...cold.map(({ said }) => said)])];
      block.unseen = block.unseen.filter((name) => !block.without.includes(name));
    }
  }
  return sessions;
}

/** The help is never taken away by the calendar: that is for who is there. */
function howOf(one: { app: App; eve: boolean; isNew: boolean; care: boolean; soft: boolean; hits: boolean; first: boolean; acro: boolean; out: boolean; high: boolean; men: boolean }): string {
  if (one.eve) return "suave, de memoria";
  if (one.care && !one.isNew) return one.hits ? "vuelta poco a poco: con ayuda y recepción blanda" : "vuelta poco a poco";
  if (one.soft) return SOFT;
  if (!one.isNew) return "";
  if (one.app === "PH") return one.first ? "primero con los pies en el cubo" : "contando los que salen seguidos";
  if (one.app === "BB") return one.first ? "en línea y barra baja" : "de la baja a la media; a la alta, cuando tú lo veas";
  // A run takes the group half a minute: the rest have something to do meanwhile.
  if (one.app === "VT" && one.high) return one.first ? "a colchonetas altas, primero agrupado y con ayuda" : "agrupado y después en su forma, con recepción blanda";
  if (one.app === "VT") return `${one.first ? "con ayuda y recepción blanda" : "recepción reglamentaria cuando tú lo veas"}${one.men ? "" : "; y otra estación, de batida y repulsión"}`;
  if (one.hits && one.out && one.men) return one.first ? "al foso o a colchonetas altas, y con ayuda" : "recepción blanda; a la reglamentaria, cuando tú lo veas";
  if (one.hits) return one.first ? "con ayuda y recepción blanda" : "recepción reglamentaria cuando tú lo veas";
  if (one.acro) return one.first ? "con ayuda" : "por partes; la ayuda la quitas tú";
  return "";
}
const SOFT = "progresión, sin recepción";

/** One budget of landings for the day, over all the apparatus. What is over it is taken off, and what is being learnt goes last. */
function spare(session: Session, level: Level): void {
  const inRoutine = (app: App) =>
    level.kind === "libre"
      ? ({ VT: 0, UB: 1, BB: 3, FX: 4 } as Partial<Record<App, number>>)[app] ?? 1
      : specOf(level, app).reqs.flatMap(({ skills }) => skills).reduce((sum, id) => sum + landingsIn(id), 0);
  const warmed = session.basics.includes("rondadas") ? WARM_LANDINGS : 0;
  const count = () =>
    warmed + session.blocks.reduce(
      (sum, { app, work, full, half }) =>
        sum +
        work.reduce((all, one) => all + (one.how === SOFT ? 0 : one.sets * one.reps * one.ids.reduce((a, id) => a + landingsIn(id), 0)), 0) +
        (app === "VT" ? 0 : (full + half / 2) * inRoutine(app)),
      0
    );
  for (let guard = 0; guard < 60 && count() > session.limit; guard += 1) {
    // With something else to take off, not the dismount nor what is being learnt.
    const kept = ({ code, ids, phase, sets, reps }: Work) =>
      sets > 2 || reps > 2 ? 0 : isOut(code, ids) ? 2 : phase === "aprendizaje" || phase === "perfeccionamiento" ? 1 : 0;
    const [most] = session.blocks
      .flatMap((block) => block.work.map((work) => ({ block, work })))
      .filter(({ work }) => work.how !== SOFT && work.ids.some((id) => landingsIn(id)))
      .sort((a, b) => Number(b.work.kind === "next") - Number(a.work.kind === "next") || kept(a.work) - kept(b.work) || b.work.sets * b.work.reps - a.work.sets * a.work.reps);
    if (!most) {
      // Very little ones: a routine that lands more than they should is done in halves, or left for another day.
      const routine = session.blocks.find(({ app, full, half }) => app !== "VT" && (full || half) && inRoutine(app));
      if (!routine) break;
      routine.half += routine.full ? 1 : -1;
      routine.full = Math.max(0, routine.full - 1);
      continue;
    }
    const { block, work } = most;
    // Fewer sets, then fewer routines, and only then the drill itself.
    const twice = session.blocks.find(({ app, full }) => app !== "VT" && full > 1 && inRoutine(app));
    const halves = session.blocks.find(({ app, half }) => app !== "VT" && half > 1 && inRoutine(app));
    const single = session.blocks.find(({ app, half, work: all }) => app !== "VT" && half === 1 && all.length > 0 && inRoutine(app));
    const whole = session.eve || session.rehearsal ? undefined : session.blocks.find(({ app, full }) => app !== "VT" && full && inRoutine(app));
    if (work.sets > 2) work.sets -= 1;
    else if (work.kind === "next" && block.work.length > 1) block.work.splice(block.work.indexOf(work), 1);
    else if (twice) twice.full -= 1;
    else if (work.reps > 2) work.reps -= 1;
    else if (halves) halves.half -= 1;
    else if (whole) Object.assign(whole, { full: 0, half: 1 });
    else if (kept(work) && single && !session.eve) single.half = 0;
    else if (block.work.length > 1) block.work.splice(block.work.indexOf(work), 1);
    else work.how = SOFT;
  }
  session.landings = Math.round(count());
}

/** The physical part of each class of the week, by what is being worked in that mesocycle. */
function prepare(macro: Macro, n: number, sessions: Session[], cap: number): void {
  const { stage, tracks, input } = macro;
  const week = macro.weeks[n]!;
  const meso = macro.mesos[week.meso!]!;
  // The exercises are the ones of the first week of the mesocycle: they change with it, and not every Monday.
  const first = meso.weeks.find((k) => macro.weeks[k]!.dates.length) ?? n;
  const learnt = (track: Track) => track.state[first] === "listo";
  const working = tracks
    .filter((track) => phaseOf(macro, track, first))
    .sort((a, b) => Number(learnt(a)) - Number(learnt(b)) || b.g - a.g)
    .map(({ id }) => SKILL[id]!.like ?? id);
  const live = meso.weeks.filter((k) => macro.weeks[k]!.dates.length);
  const own = sessions.filter(({ physical }) => physical);
  const split = input.days.length > 3;
  own.forEach((session, i) => {
    const jumping = (many: number) =>
      week.micro !== "C" && backAt(macro, session.date).days >= 14 && session.landings + many <= session.limit && sessions.reduce((sum, { landings }) => sum + landings, 0) + many <= cap;
    const made = physicalOf({
      sport: sportOf(input.level),
      stage,
      youngest: input.youngest,
      period: week.period!,
      micro: week.micro!,
      meso: meso.n,
      name: meso.name,
      week: Math.max(0, live.indexOf(n)),
      weeks: live.length,
      i,
      sessions: own.length,
      split,
      minutes: session.physical,
      working,
      jumps: jumping(15),
      close: closeTo(input.meets, session.date),
      tests: i === 0 && week.controls.includes("Tests físicos"),
    });
    session.strength = made.strength;
    session.rest = made.rest;
    session.stretch = made.stretch;
    session.physical = made.length;
    session.calm += made.stretching;
    session.landings += made.jumps;
  });
}

/** What the week really adds up to: every repetition of an element counts one, and a routine counts its elements. */
export function sumsOf(level: Level, sessions: readonly Session[]): { elements: number; half: number; full: number } {
  const blocks = sessions.flatMap((session) => session.blocks);
  const sum = (of: (block: Block) => number) => blocks.reduce((all, block) => all + of(block), 0);
  const whole = (app: App) => (sportOf(level) === "gr" ? elementsOf(level) : elementsIn(level, app));
  return {
    elements: sum(
      ({ app, work, half, full, parts = 0 }) =>
        work.reduce((all, { sets, reps, ids }) => all + sets * reps * ids.length, 0) +
        full * whole(app) +
        half * Math.ceil(whole(app) / 2) +
        parts * inPart(level)
    ),
    half: sum(({ half }) => half),
    full: sum(({ full }) => full),
  };
}
