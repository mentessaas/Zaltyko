/** One week of the macrocycle, day by day: apparatus, elements, doses and strength. The numbers are OURS where nothing else is said. */
import { daysBetween, plus } from "../dates";
import { isReadyAt, partsOf, phaseOf, rateOf, skillAs, vaultAt, type Macro, type MicroType, type Phase, type Track } from "./macro";
import { APPS, SKILL, type App, type Level } from "./programme";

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
  minutes: number;
  work: Work[];
  /** Half and whole routines. */
  half: number;
  full: number;
  /** Requirements of composition that she still has to choose. */
  pending: string[];
  /** What the routine cannot have yet. */
  without: string[];
}
export interface Session {
  date: string;
  /** The day before a competition. */
  eve: boolean;
  /** Landings from the air of each gymnast, and how many at most. */
  landings: number;
  limit: number;
  basics: string;
  warm: number;
  physical: number;
  art: number;
  calm: number;
  blocks: Block[];
  strength: Array<{ name: string; dose: string; why: string }>;
}
type Item = Omit<Work, "sets" | "reps" | "how"> & { weight: number };

/** What each thing that is being worked needs. The exercises are the ones that the FIG battery measures. */
const NEEDS: ReadonlyArray<{ name: string; n: number; unit: string; jump?: boolean; for: RegExp; why: string }> = [
  { name: "Pino contra la pared", n: 30, unit: " s", for: /pino|vert|quinta|vt-|entrada/, why: "verticales" },
  { name: "Elevaciones de piernas en espaldera", n: 8, unit: "", for: /kippe|vuelo|escuadra|banda|cambio/, why: "vuelos y kippe" },
  { name: "Impulsos desde el apoyo", n: 8, unit: "", for: /imp-|vuelta-apoyo|poltron|quinta|molino|subir/, why: "impulsos en paralelas" },
  { name: "Puente con hombros abiertos", n: 15, unit: " s", for: /arco|flic|paloma|puente/, why: "arcos y palomas" },
  { name: "Hueco y arco", n: 20, unit: " s", for: /./, why: "línea del cuerpo" },
  { name: "Spagat derecho, izquierdo y frontal", n: 30, unit: " s", for: /serie|pasaje|zancada|lanz|mant|galope/, why: "danza" },
  { name: "Saltos al cajón con recepción", n: 5, unit: "", jump: true, for: /batida|rondada|mortal|vt-|paloma|medio|salida/, why: "batida y recepciones" },
  { name: "Relevés a una pierna", n: 12, unit: "", for: /giro|passe|relev/, why: "giros y equilibrios" },
  { name: "Trepa de cuerda", n: 1, unit: " subida", for: /kippe|subir|vuelo|imp-/, why: "tracción" },
  { name: "Fondos y empuje de hombros", n: 8, unit: "", for: /vt-|flic|paloma|rondada|vert/, why: "repulsión" },
];
/** Landings from the air that a girl does in a day, box jumps and routines included: four for each year of age. */
export const landingsOf = (age: number) => age * 4;
/** Of the landings of a day, the part that an easier week takes. */
const EASY: Record<MicroType, number> = { O: 1, CH: 1, A: 0.8, C: 0.6, R: 0.6 };
/** What flies or ends in a salto: it waits after a holiday. */
const RISK = /salida$|vuelo$|serie-vuelo|acro-b$|mortal/;
const WARM = 15;
const CALM = 5;
/** The day before competing is an hour, whatever the class lasts. */
const EVE = 60;

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
const five = (value: number) => Math.round(value / 5) * 5;
/** Elements that a whole routine has. */
const elementsIn = (level: Level, app: App) =>
  level.kind === "libre" && app !== "VT" ? 8 : level.spec[app].reqs.reduce((sum, { skills }) => sum + skills.length, 0);
const landingsIn = (id: string) => (SKILL[id]!.impact ? (SKILL[id]!.land ?? 1) : 0);
const listed = (all: readonly string[]) => (all.length > 1 ? `${all.slice(0, -1).join(", ")} y ${all.at(-1)}` : (all[0] ?? ""));

/** What opens the class: only what they already do. */
function basicsOf(macro: Macro, n: number): string {
  const has = (id: string) => (macro.tracks.some((one) => one.id === id) ? isReadyAt(macro, id, n) : macro.past.has(id));
  const { rank } = macro;
  return listed([
    has("f-pino") ? `Pino 5 × ${rank < 2 ? 5 : rank < 5 ? 10 : 15} s` : "Pino contra la pared",
    ...(has("f-vad") ? ["volteretas"] : []),
    ...(has("fx-rueda-pj") ? ["ruedas"] : []),
    ...(has("fx-rondada") ? ["rondadas"] : []),
    ...(has("fx-arco") ? ["arcos"] : []),
  ]);
}

/** Which apparatus goes on which day. SOURCED: two or three in a day (Nanu and Savu). */
function deal(macro: Macro, n: number): Session[] {
  const { input, rank } = macro;
  const week = macro.weeks[n]!;
  const parts = partsOf(rank, week.period!);
  const art = Math.max(10, five((input.minutes * parts.A) / 100));
  const wanted = Math.max(10, five((input.minutes * parts.F) / 100) - WARM);
  const tech = input.minutes - WARM - CALM - art - wanted;
  const per = tech >= 75 ? 3 : 2;
  const each = Math.floor(tech / per / 5) * 5;
  const physical = input.minutes - WARM - CALM - art - each * per;
  const block = (app: App, minutes: number): Block => ({ app, minutes, work: [], half: 0, full: 0, pending: [], without: [] });

  const basics = basicsOf(macro, n);
  const limit = Math.round(landingsOf(input.youngest) * EASY[week.micro!]);
  const sessions = week.dates.map((date): Session => {
    // The day before is an hour: the four apparatus, once and without tiring.
    const eve = input.meets.some((meet) => meet.date === plus(date, 1));
    const some = { date, eve, landings: 0, limit, basics, warm: WARM, calm: CALM, strength: [] };
    if (eve) return { ...some, physical: 0, art: 0, blocks: APPS.map((app) => block(app, (EVE - WARM - CALM) / APPS.length)) };
    return { ...some, physical, art, blocks: [] };
  });
  const work = sessions.filter(({ eve }) => !eve);
  const S = work.length;
  const total = per * S;
  // Two days of vault from four sessions on. Who only has one class a week does it every other week. The rest by turns.
  const seldom = S && input.days.length * per < 4 ? n % 2 : 0;
  const slots: Record<App, number> = { VT: total >= 4 ? (S >= 4 ? 2 : 1) : seldom, UB: 0, BB: 0, FX: 0 };
  const rest: App[] = ["FX", "BB", "UB"];
  for (let i = slots.VT; i < total; i += 1) {
    const turn = (app: App) => (rest.indexOf(app) + n) % 3;
    const [app] = rest.filter((one) => slots[one] < S).sort((a, b) => slots[a] - slots[b] || turn(a) - turn(b));
    if (app) slots[app] += 1;
  }
  // The vault is given its days first: before a competition, the last one is two or three days away from it.
  const soon = week.micro === "C" || week.micro === "A";
  for (const app of ["VT", ...(["UB", "BB", "FX"] as App[]).sort((a, b) => slots[b] - slots[a])] as App[]) {
    for (let i = 0; i < slots[app]; i += 1) {
      const aim = app === "VT" && soon ? (i === 0 ? S - 1 : 0) : ((i + 0.5) * S) / slots[app];
      const [free] = work
        .map((session, k) => ({ session, k }))
        .filter(({ session }) => session.blocks.length < per && !session.blocks.some((one) => one.app === app))
        .sort((a, b) => (app === "VT" ? 0 : a.session.blocks.length - b.session.blocks.length) || Math.abs(a.k - aim) - Math.abs(b.k - aim));
      free?.session.blocks.push(block(app, each));
    }
  }
  // The vault goes first, with fresh legs.
  for (const { blocks } of sessions) blocks.sort((a, b) => Number(b.app === "VT") - Number(a.app === "VT"));
  return sessions;
}

export function sessionsOf(macro: Macro, n: number): Session[] {
  const week = macro.weeks[n];
  if (!week?.dates.length) return [];
  const { input, rank, lead } = macro;
  const { level } = input;
  const sessions = deal(macro, n);
  const by = new Map(macro.tracks.map((track) => [track.id, track]));
  const stage = week.content!;
  const turn = lead.indexOf(n);
  /** The first two weeks of the season, and the ones after a holiday. */
  const opening = turn >= 0 && turn < 2;
  const easing = opening || Boolean(week.rest);
  const say = (id: string) => by.get(id)?.said ?? skillAs(id, level).said;

  for (const app of APPS) {
    const mine = sessions.flatMap((session) => session.blocks.filter((one) => one.app === app).map((block) => ({ block, session })));
    if (!mine.length) continue;
    const spec = level.spec[app];
    const routines = stage === "medio" || stage === "completo";
    const vault = app === "VT" ? vaultAt(macro, n) : null;
    /** What is judged this year. */
    const all = [...spec.reqs, ...(spec.comp ?? []).map((id) => ({ code: "Salida", skills: [id] as readonly string[] }))];
    const codeOf = (id: string) => all.find(({ skills }) => skills.includes(id))?.code;
    const tracks = macro.tracks.filter((track) => track.app === app).map((track) => ({ track, phase: phaseOf(macro, track, n) }));

    // ---------- What is being learnt
    const learning = tracks.filter(({ phase }) => phase === "aprendizaje" || phase === "perfeccionamiento");
    const inside = new Set(learning.map(({ track }) => track.id));
    const labelOf = ({ id, kind }: Track) => {
      if (kind === "bonus") return "+0,30";
      if (kind === "next") return input.levels[rank + 1]?.id ?? "";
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
    const phaseIn = (id: string) => phaseOf(macro, by.get(id)!, n);
    const held = [
      ...all.filter(({ code }) => chosen(code)).map(({ code, skills }) => ({
        code,
        kind: "own" as const,
        ids: skills.filter((id) => !SKILL[id]!.open && !inside.has(id) && phaseIn(id)),
      })),
      ...tracks
        .filter(({ track, phase }) => track.kind === "bonus" && phase && !inside.has(track.id))
        .map(({ track }) => ({ code: "+0,30", kind: "bonus" as const, ids: [track.id] })),
    ]
      .filter(({ ids }) => ids.length)
      .map((one): Item => {
        const phase = phaseIn(one.ids[0]!)!;
        const joined = phase === "consolidacion" && one.ids.length > 1 && week.period !== "transitorio";
        return { ...one, names: one.ids.map(say), phase: joined ? "enlace" : phase, weight: 1 };
      });
    // Until the new dismount or vault is there, the one that they already do.
    const usual = { BB: "bb-rondada", UB: "poltron-180", VT: "vt-paloma", FX: "" }[app];
    const oldVault = Object.values(input.levels[rank - 1]?.propose ?? {})[0];
    if (routines) {
      for (const { code, skills } of all.filter((one) => one.code === "Salida" || one.code === "Salto")) {
        if (!usual || skills.every((id) => isReadyAt(macro, id, n))) continue;
        const name = app === "VT" && oldVault ? skillAs("vt-fig", level, oldVault).said : SKILL[usual]!.name;
        held.push({ code, ids: [usual], names: [name], kind: "own", phase: stage, weight: 1 });
      }
    }
    // Requirements of composition: until she chooses them, what the level before asked for.
    const under = pending.length ? input.levels.slice(0, rank).reverse().find((one) => !one.spec[app].reqs.some(isOpen)) : undefined;
    for (const { code, skills } of under?.spec[app].reqs ?? []) {
      if (code !== "Entrada") held.push({ code: under!.id, ids: skills, names: skills.map(say), kind: "own", phase: "consolidacion", weight: 1 });
    }
    const without = tracks.filter(({ track }) => track.kind === "own" && track.state[n] !== "listo").map(({ track }) => track.said);

    // From one whole routine to two, a third more each week.
    const climb = lead.filter((k) => k <= n && macro.weeks[k]!.period === "competitivo" && macro.weeks[k]!.micro === "O").length;
    // Two or three weeks without class: what flies or ends in a salto waits.
    const ready = held.filter(({ ids }) => !(easing && ids.some((id) => RISK.test(id))));
    let lastHard = "";
    mine.forEach(({ block, session }, i) => {
      const { eve, date } = session;
      block.pending = pending;
      // SOURCED as a ceiling: 39 whole routines in 23 h near the competition (Nanu and Savu). OURS: two on each apparatus,
      // one in the week before, and only every other day in the last one.
      if (app !== "VT" && !eve && stage === "completo") {
        if (week.micro === "R") block.half = 1;
        else if (week.micro === "C") block.full = i % 2 ? 0 : 1;
        else block.full = week.period === "competitivo" && week.micro === "O" && i % 3 < climb ? 2 : 1;
      } else if (app !== "VT" && !eve && stage === "medio") block.half = week.micro === "R" ? 1 : 2;
      if (block.half || block.full) block.without = without;

      const byTurns = ready.filter((_, k) => (k + n) % mine.length === i);
      const near = eve || week.micro === "C";
      const most = near ? 1 : week.period === "transitorio" ? 2 : week.micro === "A" || week.micro === "R" ? 3 : 5;
      // In the week of a competition, only what is ready.
      const news = near
        ? []
        : [...fresh.filter(({ kind }) => kind !== "next").slice(0, 3), ...fresh.filter(({ kind }) => kind === "next").slice(0, 1)];
      const take = [...news, ...(byTurns.length ? byTurns : ready.slice(0, 1))].slice(0, most);
      if (!take.length && !pending.length) {
        const id = spec.reqs[0]!.skills[0]!;
        const ids = [SKILL[id]!.after?.[0] ?? id];
        take.push({ ids, names: ids.map(say), code: "Base", kind: "own", phase: "consolidacion", weight: 1 });
      }

      // A run of vault for one girl takes the group about 35 seconds; on the rest, three stations and 15 seconds for each element.
      const routine = block.full * elementsIn(level, app) + block.half * Math.ceil(elementsIn(level, app) / 2);
      const pace = Math.min(rateOf(rank), (3 * 240) / input.girls);
      const fromLoad = week.load / 85;
      const quota =
        app === "VT"
          ? Math.min(Math.floor((block.minutes * 60) / (input.girls * 35)), eve ? 3 : near ? 5 : 10 * fromLoad)
          : eve
            ? 6
            : Math.max(4, (block.minutes / 60) * pace * (week.period === "competitivo" ? 0.6 : 1) * fromLoad - routine);
      const weight = take.reduce((sum, one) => sum + one.weight, 0);
      let hard = "";
      block.work = take.map(({ weight: own, ...one }): Work => {
        const g = by.get(one.ids[0]!)?.g ?? SKILL[one.ids[0]!]!.g;
        const isNew = one.phase === "aprendizaje" || one.phase === "perfeccionamiento";
        const hits = one.ids.some((id) => SKILL[id]!.impact);
        const care = easing && (hits || g >= 3);
        // A new landing, never two days in a row.
        const soft = hits && isNew && app !== "VT" && Boolean(lastHard) && daysBetween(lastHard, date) <= 1;
        if (hits && isNew && !soft) hard = date;
        const reps = app === "VT" ? 1 : isNew ? (g >= 3 ? 3 : one.phase === "aprendizaje" ? 5 : 4) : one.phase === "consolidacion" ? 4 : 3;
        const top = care ? (app === "VT" ? 4 : 2) : app === "VT" ? 8 : hits ? Math.max(2, Math.floor((g >= 4 ? 8 : 12) / reps)) : 6;
        const sets = eve ? (app === "VT" ? 2 : 1) : clamp(Math.round((quota * own) / weight / one.ids.length / reps), 2, top);
        return { ...one, reps, sets, how: howOf({ app, eve, isNew, care, soft, hits, first: one.phase === "aprendizaje", acro: SKILL[one.ids[0]!]!.family === "acro" }) };
      });
      if (hard) lastHard = hard;
    });
  }

  for (const session of sessions) spare(session, level);
  strengthen(macro, n, sessions, opening);
  return sessions;
}

/** The help is never taken away by the calendar: that is for who is there. */
function howOf(one: { app: App; eve: boolean; isNew: boolean; care: boolean; soft: boolean; hits: boolean; first: boolean; acro: boolean }): string {
  if (one.eve) return "suave, de memoria";
  if (one.care && !one.isNew) return "vuelta poco a poco: con ayuda y recepción blanda";
  if (one.soft) return SOFT;
  if (!one.isNew) return "";
  if (one.app === "BB") return one.first ? "en línea y barra baja" : "barra alta con colchonetas; la ayuda la quitas tú";
  if (one.hits) return one.first ? "con ayuda y recepción blanda" : "recepción reglamentaria cuando tú lo veas";
  if (one.acro) return one.first ? "con ayuda" : "por partes; la ayuda la quitas tú";
  return "";
}
const SOFT = "progresión, sin recepción";

/** One budget of landings for the day, over all the apparatus. What is over it is taken off. */
function spare(session: Session, level: Level): void {
  const inRoutine = (app: App) =>
    level.kind === "libre"
      ? { VT: 0, UB: 1, BB: 3, FX: 4 }[app]
      : level.spec[app].reqs.flatMap(({ skills }) => skills).reduce((sum, id) => sum + landingsIn(id), 0);
  const count = () =>
    session.blocks.reduce(
      (sum, { app, work, full, half }) =>
        sum +
        work.reduce((all, one) => all + (one.how === SOFT ? 0 : one.sets * one.reps * one.ids.reduce((a, id) => a + landingsIn(id), 0)), 0) +
        (app === "VT" ? 0 : (full + half / 2) * inRoutine(app)),
      0
    );
  for (let guard = 0; guard < 60 && count() > session.limit; guard += 1) {
    const [most] = session.blocks
      .flatMap((block) => block.work.map((work) => ({ block, work })))
      .filter(({ work }) => work.how !== SOFT && work.ids.some((id) => landingsIn(id)))
      .sort((a, b) => Number(b.work.kind === "next") - Number(a.work.kind === "next") || b.work.sets * b.work.reps - a.work.sets * a.work.reps);
    if (!most) {
      // Very little ones: a routine that lands more than they should is done in halves, or left for another day.
      const routine = session.blocks.find(({ app, full, half }) => app !== "VT" && (full || half) && inRoutine(app));
      if (!routine) break;
      routine.half += routine.full ? 1 : -1;
      routine.full = Math.max(0, routine.full - 1);
      continue;
    }
    const { block, work } = most;
    if (work.sets > 2) work.sets -= 1;
    else if (block.work.length > 1) block.work.splice(block.work.indexOf(work), 1);
    else if (block.full > 1) block.full -= 1;
    else work.how = SOFT;
  }
  session.landings = Math.round(count());
}

/** It grows until the special period and is kept, not built, when they compete. */
function strengthen(macro: Macro, n: number, sessions: Session[], opening: boolean): void {
  const { rank, tracks } = macro;
  const week = macro.weeks[n]!;
  const learnt = (track: Track) => track.state[n] === "listo";
  const now = tracks
    .filter((track) => phaseOf(macro, track, n))
    .sort((a, b) => Number(learnt(a)) - Number(learnt(b)) || b.g - a.g)
    .map(({ id }) => id);
  const place = (need: (typeof NEEDS)[number]) => {
    const at = now.findIndex((id) => need.for.test(id));
    return at < 0 ? now.length : at;
  };
  const ranked = [...NEEDS].sort((a, b) => place(a) - place(b));
  const full = { general: week.load > 75 ? 4 : 3, especial: 4, competitivo: 2, transitorio: 2 }[week.period!];
  const sets = week.micro === "R" || week.micro === "C" ? 2 : Math.max(2, full - (rank < 2 ? 1 : 0));
  const much = rank < 2 ? 0.7 : rank < 5 ? 1 : 1.4;
  sessions.forEach((session, i) => {
    if (session.eve) return;
    const jumps = week.micro !== "C" && !opening && session.landings + sets * 5 <= session.limit;
    const list = ranked.filter(({ jump }) => !jump || jumps);
    const many = clamp(Math.round(session.physical / (sets * 2)), 2, Math.min(7, list.length));
    session.strength = Array.from({ length: many }, (_, k) => list[(k + i * 3) % list.length]!).map(({ name, n: base, unit, jump, why }) => {
      const by = unit === " s" ? 5 : 1;
      const amount = jump ? base : Math.round((base * much) / by) * by;
      if (jump) session.landings += sets * amount;
      return { name, dose: unit === " subida" ? `${sets} subidas` : `${sets} × ${amount}${unit}`, why };
    });
  });
}

/** What the week really adds up to: every repetition of an element counts one, and a routine counts its elements. */
export function sumsOf(level: Level, sessions: readonly Session[]): { elements: number; half: number; full: number } {
  const blocks = sessions.flatMap((session) => session.blocks);
  const sum = (of: (block: Block) => number) => blocks.reduce((all, block) => all + of(block), 0);
  return {
    elements: sum(
      ({ app, work, half, full }) =>
        work.reduce((all, { sets, reps, ids }) => all + sets * reps * ids.length, 0) +
        full * elementsIn(level, app) +
        half * Math.ceil(elementsIn(level, app) / 2)
    ),
    half: sum(({ half }) => half),
    full: sum(({ full }) => full),
  };
}
