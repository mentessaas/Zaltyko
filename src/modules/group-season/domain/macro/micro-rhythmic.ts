/**
 * One week of a rhythmic group. It does not go from apparatus to apparatus: every class has its barre, its body difficulties, the handling
 * of what they compete with and the routine, first in parts and then whole. The numbers are OURS where nothing else is said.
 */
import { daysBetween, plus } from "../dates";
import { backAt, isForeseen, partsOf, phaseOf, type Content, type Macro, type Period, type Track } from "./macro";
import type { Block, Session, Work } from "./micro";
import { careOf, closeTo, physicalOf, type Exercise } from "./physical";
import { appsOf, SKILL, type App, type Level } from "./programme";

const WARM = 15;
const CALM = 5;
const five = (value: number) => Math.round(value / 5) * 5;
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/**
 * How the technical minutes are shared. SOURCED which way they go: in a national team, 40 % by itself and 60 % in parts and routines first,
 * and 10 and 90 % when they compete (Laffranchi, 2005). OURS the steps in between, and gentler: these are clubs.
 */
const SHARE: Record<"elementos" | "enlaces" | "medio" | "completo" | "activo", Partial<Record<App, number>>> = {
  elementos: { DB: 30, AP: 30, CJ: 30, EJ: 40 },
  enlaces: { DB: 30, AP: 30, CJ: 30, EJ: 40 },
  medio: { DB: 20, AP: 20, CJ: 20, EJ: 60 },
  completo: { DB: 15, AP: 15, CJ: 15, EJ: 70 },
  activo: { DB: 40, AP: 45, CJ: 15, EJ: 0 },
};
/** OURS. In a group, exchanges and collaborations take the biggest part; the body and the handling by oneself go on alternate days. */
const SHARE_FIVE: typeof SHARE = {
  elementos: { DB: 25, AP: 25, CJ: 45, EJ: 30 },
  enlaces: { DB: 25, AP: 25, CJ: 45, EJ: 30 },
  medio: { DB: 20, AP: 20, CJ: 35, EJ: 45 },
  completo: { DB: 15, AP: 15, CJ: 40, EJ: 55 },
  activo: { DB: 40, AP: 45, CJ: 15, EJ: 0 },
};
/** SOURCED for a national team: a routine with more than five mistakes is not counted, and then with more than three (Laffranchi, 2005). */
const faultsAt = (macro: Macro, n: number) => (macro.weeks[n]!.period === "competitivo" ? 3 : 5);

/** What a whole routine has, to count the volume: difficulties, handling, risks and steps. */
export const elementsOf = ({ spec, group }: Level) => {
  const has = (app: App) => spec[app]?.reqs.length ?? 0;
  const judged = has("AP") > 4;
  return has("DB") + (group ? has("CJ") : judged ? 8 : 0) + 2;
};
/** SOURCED: a part has from four to seven elements (Monteiro, 2000). OURS: a third of the routine of the little ones, who have seven in all. */
export const inPart = (level: Level) => Math.min(5, Math.max(2, Math.round(elementsOf(level) / 3)));

type Barre = ReadonlyArray<readonly [name: string, dose: string]>;
/**
 * The barre and the centre, by period. SOURCED which exercises: the ballet programme of the FIG (Age Group manual, pages 66 to 72) and
 * Laffranchi (2005), who opens every class with them. OURS the doses, and which ones in each period. The first one opens it every day.
 */
const BARRE: Record<Period, Barre> = {
  general: [
    ["Pliés, en primera, segunda y quinta", "8 de cada"],
    ["Battements tendus y jetés, delante, al lado y atrás", "8 de cada, cada pierna"],
    ["Relevés en primera y en segunda, y a una pierna", "2 × 10"],
    ["Ondas del cuerpo, adelante, atrás y al lado", "4 de cada"],
    ["Ronds de jambe, por el suelo y en el aire", "8 hacia cada lado, cada pierna"],
    ["Port de bras y cambrés", "4 de cada"],
    ["Développés, delante, al lado y atrás", "4 de cada, cada pierna"],
    ["Grands battements, delante, al lado y atrás", "8 de cada, cada pierna"],
    ["Sautés y changements, en el centro", "2 × 8"],
  ],
  especial: [
    ["Barra corta: pliés, tendus y relevés", "8 de cada"],
    ["Grands battements, delante, al lado y atrás", "8 de cada, cada pierna"],
    ["Passé en relevé, y medio giro y giro entero", "5 a cada lado"],
    ["Ondas del cuerpo, en el centro y con desplazamiento", "4 de cada"],
    ["Saltos de danza por la diagonal", "4 diagonales, a los dos lados"],
    ["Adagio en el centro: pierna sostenida y cambio de peso", "2 a cada lado"],
    ["Improvisar un minuto con la música del ejercicio", "2 veces"],
  ],
  competitivo: [
    ["Barra corta: pliés, tendus, relevés y battements", "8 de cada"],
    ["El ejercicio sin aparato: brazos, mirada y acentos", "1 vez"],
    ["Ondas y port de bras, con la música del ejercicio", "4 de cada"],
    ["Passé en relevé, a los dos lados", "4 a cada lado"],
  ],
  transitorio: [
    ["Improvisar con músicas distintas", "3 músicas"],
    ["Una danza nueva: folclore, jazz o urbana", "aprender 4 ochos"],
    ["Pliés y port de bras, sin prisa", "8 de cada"],
  ],
};
/** About five minutes for each one, and never fewer than two. Very little ones, without the ones that are held. */
function barreOf(period: Period, stage: number, minutes: number, turn: number): Exercise[] {
  const [first, ...rest] = BARRE[period].filter(([name]) => stage > 1 || !/Développés|Adagio|en el aire/.test(name));
  const many = clamp(Math.round(minutes / 5), 2, rest.length + 1) - 1;
  const today = new Set(Array.from({ length: many }, (_, k) => rest[(k + turn * many) % rest.length]!));
  // Always in the order of a barre: from the floor up, and what jumps at the end.
  return [first!, ...rest.filter((one) => today.has(one))].map(([name, dose]) => ({ side: "danza", name, dose }));
}

export function rhythmicWeek(macro: Macro, n: number, limitOn: (date: string) => number): Session[] {
  const { input, stage } = macro;
  const { level } = input;
  const week = macro.weeks[n]!;
  const content = week.content!;
  const meso = macro.mesos[week.meso!]!;
  const parts = partsOf(macro, week.period!);
  const art = Math.max(10, five((input.minutes * parts.A) / 100));
  const physical = Math.max(10, five((input.minutes * parts.F) / 100) - WARM);
  const tech = input.minutes - WARM - CALM - art - physical;
  const names = level.exercises ?? ["Ejercicio"];
  const group = Boolean(level.group);

  const near = [week, macro.weeks[n + 1]].flatMap((one) => one?.dates ?? []);
  const isEve = (date: string) => input.meets.some((meet) => meet.date > date && daysBetween(date, meet.date) <= 4 && !near.some((one) => one > date && one < meet.date));
  const last = [...week.dates].reverse().find((date) => !isEve(date));
  const judged = week.micro === "A" && content === "completo" && week.dates.length > 1 && backAt(macro, week.dates[0]!).days >= 14 ? last : undefined;

  // ---------- What is worked of each thing, by turns
  const tracks = macro.tracks.map((track) => ({ track, phase: phaseOf(macro, track, n) })).filter(({ phase }) => phase);
  const fresh = (app: App) => tracks.filter(({ track, phase }) => track.app === app && (phase === "aprendizaje" || phase === "perfeccionamiento"));
  const held = (app: App) => tracks.filter(({ track, phase }) => track.app === app && phase !== "aprendizaje" && phase !== "perfeccionamiento");
  const codes = new Map(appsOf(level).flatMap((app) => [...(level.spec[app]?.reqs ?? []).flatMap(({ code, skills }) => skills.map((id) => [id, code] as const)), ...(level.spec[app]?.comp ?? []).map((id) => [id, "R"] as const)]));
  const codeOf = ({ id }: Track) => codes.get(id) ?? "Previo";
  const turn = <T,>(all: readonly T[], many: number, from: number) => Array.from({ length: Math.min(many, all.length) }, (_, k) => all[(k + from) % all.length]!);
  const easy = week.micro === "R" || week.micro === "C";
  /** Weeks of whole routines before this one: they go up little by little. */
  const wholes = content === "completo" ? weeksOf(macro, n, "completo") : 0;
  const small = inPart(level) < 4;
  const partsText = small ? "Partes de dos o tres elementos" : "Partes de cuatro a siete elementos";

  const itemsFor = (app: App, i: number, minutes: number): Work[] => {
    // About four minutes for each thing, with its corrections.
    const room = clamp(Math.floor(minutes / 4), 1, easy ? (content === "completo" || content === "medio" ? 3 : 4) : 6);
    const news = week.micro === "C" ? [] : turn(fresh(app), Math.min(3, room), i * 2 + n);
    // With routines to do, what is judged goes before the easy things of the apparatus.
    const old = held(app);
    const best = content === "medio" || content === "completo" ? old.filter(({ track }) => app !== "AP" || track.g > 1 || codeOf(track) !== "Base") : old;
    const olds = turn(best.length ? best : old, Math.max(0, room - news.length), i * room + n);
    // Nothing begun yet, nor ready: what comes first there, as a beginning.
    const first = () => macro.tracks.filter(({ app: of, kind }) => of === app && (kind === "own" || kind === "step")).slice(0, 2).map((track) => ({ track, phase: "aprendizaje" as const }));
    return (news.length + olds.length ? [...news, ...olds] : first()).map(({ track, phase }): Work => {
      const learning = phase === "aprendizaje";
      const isNew = learning || phase === "perfeccionamiento";
      const inside = phase === "medio" || phase === "completo";
      return {
        ids: [track.id],
        names: [track.said],
        code: codeOf(track),
        kind: track.kind,
        phase: phase!,
        // A hard week, one more of what they know; an easy one, fewer of everything.
        sets: easy ? 2 : isNew || week.micro === "CH" ? 3 : 2,
        reps: learning ? 5 : isNew ? 4 : easy ? 2 : 3,
        how: howOf(track, learning, isNew, inside),
      };
    });
  };

  /** The routine: how many times, by the minutes there are and by how many do it at once. */
  const passes = (minutes: number, length: number) => {
    // Alone, three of them on the carpet at the same time; in a group, the five together. And as long again to correct.
    const turns = group ? Math.ceil(input.girls / 5) : Math.ceil(input.girls / 3);
    return Math.floor((minutes * 60) / (turns * length * 1.8));
  };
  const most = stage < 3 || names.length > 1 ? 3 : 4;

  /** What comes back first after a holiday: two classes in parts, two in halves, and then the whole one, twice at most until two weeks have gone. OURS. */
  const again = (date: string): Content | null => {
    const { days: since } = backAt(macro, date);
    if (since >= 14) return null;
    const from = plus(date, -since);
    const dates = macro.weeks.flatMap((one) => one.dates);
    const classes = dates.filter((one) => one >= from && one < date).length;
    const before = dates.filter((one) => one < from).at(-1);
    // After a short one, a class of each is enough.
    const each = before && daysBetween(before, from) < 14 ? 1 : 2;
    return classes < each ? "enlaces" : classes < 2 * each ? "medio" : null;
  };

  const routine = (i: number, minutes: number, mode: "eve" | "judged" | "day", content: Content = week.content!, returning = false, lately = false): Block[] =>
    (names.length > 1 && minutes < 30 ? [names[(i + n) % names.length]!] : names).map((name, k, all): Block => {
      const own = Math.floor(minutes / all.length / 5) * 5 + (k ? 0 : minutes - Math.floor(minutes / all.length / 5) * 5 * all.length);
      const block: Block = { app: "EJ", label: `Ejercicio de ${name.toLowerCase()}`, minutes: own, work: [], half: 0, full: 0, pending: [], without: [], unseen: [] };
      const length = level.seconds ?? 90;
      const missing = macro.tracks.filter((track) => track.kind === "own" && /^g[jbr]-|^gc-|^gk-/.test(keyOf(track.id)) && track.state[n] !== "listo" && (track.app !== "AP" || track.id.includes(name.toLowerCase())));
      if (mode === "eve") return { ...block, half: 1, full: 1, note: "Con la música y como el día, sin cansarse" };
      if (mode === "judged") return { ...block, full: 2, clean: 1, faults: faultsAt(macro, n), note: "Con jueces, música y maillot, y el calentamiento de la competición" };
      if (content === "elementos") {
        block.note = meso.n === 0 ? "Montaje: la música, el orden de las dificultades y el dibujo en el tapiz" : "Montaje: se cierra el ejercicio, con sus pasos de danza";
        block.work = k ? [] : itemsFor("EJ", i, own);
      } else if (content === "enlaces") {
        block.parts = clamp(passes(own, length / 3), 2, easy || small || returning ? 3 : 6);
        block.note = returning ? `De vuelta: ${partsText.toLowerCase()}, sin prisa` : `${partsText}, ${weeksOf(macro, n, "enlaces") < 3 ? "primero sin música" : "con la música"}`;
        block.work = k ? [] : itemsFor("EJ", i, 8);
      } else if (content === "medio") {
        block.half = clamp(passes(own, length / 2), 1, easy || returning ? 2 : 4);
        block.note = "Con la música. Si hay que parar, se sigue desde ahí";
      } else if (content === "completo") {
        // OURS: one of each in the first week, two in the next one, and from then on a hard day and an easy one.
        // Before a competition there are no more of them than the week before.
        const top = week.micro === "R" ? 1 : week.micro === "C" || lately ? 2 : Math.max(1, Math.min(most, wholes + 1) - (week.micro === "A" ? 1 : 0));
        const room = clamp(passes(own, length), 1, top);
        const whole = i % 2 && week.dates.length > 2 ? Math.ceil(room / 2) : room;
        block.full = whole;
        if (!wholes && week.micro !== "C") block.half = 1;
        block.clean = Math.max(1, week.period === "competitivo" ? whole - 1 : Math.ceil(whole / 2));
        block.faults = faultsAt(macro, n);
        if (week.micro === "R") block.half = 1;
      }
      // What is not there yet does not go in, and she has to see what the plan takes for learnt.
      if (block.half || block.full) {
        block.without = [...new Set(missing.map(({ said }) => said))];
        block.unseen = [...new Set(macro.tracks.filter((track) => macro.shown.has(track.id) && /^g[jbr]-|^gc-|^gk-/.test(keyOf(track.id)) && isForeseen(macro, track, n) && (track.app !== "AP" || track.id.includes(name.toLowerCase()))).map(({ said }) => said))];
      }
      return block;
    });

  const apps = appsOf(level).filter((app) => app !== "EJ");
  const sessions = week.dates.map((date, i): Session => {
    const eve = isEve(date);
    const rehearsal = date === judged;
    const { days: since, long } = backAt(macro, date);
    /** With routines to do, and not in the week of a competition. */
    const first = (content === "medio" || content === "completo") && week.micro !== "C" ? again(date) : null;
    // What jumps or is thrown high waits in those same days, and two weeks after the summer.
    const back = long ? since < 14 : again(date) !== null;
    const basics = `Movilidad activa, ritmo y desplazamientos con la música.${eve ? "" : " Chaînés, volteretas y ruedas, a los dos lados."}`;
    const some = { sport: "gr" as const, date, eve, rehearsal, landings: 0, limit: limitOn(date), basics, care: careOf("gr", i, eve), checks: [], warm: WARM, calm: CALM, strength: [], rest: "", stretch: [] };
    // The last class before the day: an hour, or less if the class is shorter.
    if (eve) {
      const hour = Math.min(60, input.minutes);
      return { ...some, physical: 0, art: 10, barre: barreOf("competitivo", stage, 10, 0), blocks: routine(i, hour - WARM - CALM - 10, "eve") };
    }
    if (rehearsal) return { ...some, physical: 0, art, barre: barreOf(week.period!, stage, art, i + n), blocks: routine(i, input.minutes - WARM - CALM - art, "judged") };
    // To recover, fewer routines and more of the rest.
    const share = (group ? SHARE_FIVE : SHARE)[first ?? (content === "completo" && week.micro === "R" ? "enlaces" : content)];
    // With no time for all of them, the body and the apparatus take turns: ten minutes at least for each.
    const room = Math.max(1, Math.floor(tech / 10) - (share.EJ ? 1 : 0));
    const mine = group && content !== "activo" ? apps.filter((app) => app !== (i % 2 ? "DB" : "AP")) : apps;
    const today = mine.length > room ? turn(mine, room, i + n) : mine;
    const total = today.reduce((sum, app) => sum + share[app]!, 0) + (share.EJ ?? 0);
    const minutes = new Map(today.map((app) => [app, Math.max(10, five((tech * share[app]!) / total))]));
    let left = tech - [...minutes.values()].reduce((sum, one) => sum + one, 0);
    // The routine takes what is left; in the weeks to rest there is none, and the first one has it.
    if (!share.EJ) {
      minutes.set(today[0]!, minutes.get(today[0]!)! + left);
      left = 0;
    } else if (left < 10) {
      const [big] = [...minutes].sort((a, b) => b[1] - a[1])[0]!;
      minutes.set(big, Math.max(5, minutes.get(big)! - (10 - left)));
      left = tech - [...minutes.values()].reduce((sum, one) => sum + one, 0);
    }
    const blocks = [
      ...today.map((app): Block => ({ app, minutes: minutes.get(app)!, ...(app === "CJ" && input.girls > 5 ? { note: "Las reservas aprenden el sitio de dos compañeras y entran en la mitad de las repeticiones" } : {}), work: itemsFor(app, i, minutes.get(app)!), half: 0, full: 0, pending: [], without: [], unseen: [] })),
      ...(left > 0 ? routine(i, left, "day", first ?? content, Boolean(first), since < 14) : []),
    ].filter((block) => block.work.length || block.app === "EJ");
    // Whoever has nothing to do on one of them gives its minutes to the next.
    const lost = tech - blocks.reduce((sum, block) => sum + block.minutes, 0);
    if (lost && blocks.length) blocks.at(-1)!.minutes += lost;
    // What lands or turns waits in the first days back.
    if (back) {
      for (const { work } of blocks) {
        for (const one of work) {
          const how = /^gj-/.test(keyOf(one.ids[0]!)) ? "vuelta poco a poco, sin buscar la altura" : /^gk-.*-/.test(one.ids[0]!) ? "de vuelta: el lanzamiento y las rotaciones por separado" : null;
          if (how) Object.assign(one, { sets: 2, reps: Math.min(3, one.reps), how });
        }
      }
    }
    return { ...some, physical, art, barre: barreOf(week.period!, stage, art, i + n), blocks };
  });

  for (const session of sessions) spareLeaps(session, level);

  // ---------- The physical part, the same way as in artistic
  const first = meso.weeks.find((k) => macro.weeks[k]!.dates.length) ?? n;
  const working = macro.tracks
    .filter((track) => phaseOf(macro, track, first))
    .sort((a, b) => Number(a.state[first] === "listo") - Number(b.state[first] === "listo") || b.g - a.g)
    .map(({ id }) => SKILL[id]!.like ?? id);
  const live = meso.weeks.filter((k) => macro.weeks[k]!.dates.length);
  const own = sessions.filter((session) => session.physical);
  own.forEach((session, i) => {
    const made = physicalOf({
      sport: "gr",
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
      split: input.days.length > 3,
      minutes: session.physical,
      working,
      jumps: session.landings + BOUNDS <= session.limit,
      close: closeTo(input.meets, session.date),
      tests: i === 0 && week.controls.includes("Tests físicos"),
    });
    Object.assign(session, { strength: made.strength, rest: made.rest, stretch: made.stretch, physical: made.length, calm: session.calm + made.stretching, landings: session.landings + made.jumps });
  });
  return sessions;
}

const DIAGONAL = "Saltos de danza por la diagonal";
/** What is left of them in a day without room for more: the step, the arms and the landing, without going up. */
const MARKED = "Los saltos marcados, sin altura, por la diagonal";
/** The most that the bounding of the physical part adds: three sets of five. */
const BOUNDS = 15;
/** The leaps of a class: the ones that are drilled, to the sides that it says; the ones of the diagonals, two in each; and the ones of the routines. */
function leapsOf({ blocks, barre = [] }: Session, inWhole: number): number {
  const drilled = blocks.flatMap(({ work }) => work).reduce((sum, { ids, sets, reps, how }) => sum + (isLeap(ids[0]!) && how !== SOFT ? sets * reps * (/otro lado|dos lados/.test(how) ? 2 : 1) : 0), 0);
  const diagonals = barre.reduce((sum, { name, dose }) => sum + (name === DIAGONAL ? Number.parseInt(dose, 10) * 4 : 0), 0);
  return Math.ceil(drilled + diagonals + blocks.reduce((sum, { full, half, parts = 0, note = "" }) => sum + (note.endsWith(LOW) ? 0 : (full + half / 2) * inWhole + parts), 0));
}
/** As in artistic: there is no room to land it, and it is not left either. */
const SOFT = "marcado, sin buscar la altura";
const LOW = "Los saltos, marcados y sin altura";
const isLeap = (id: string) => /^gj-/.test(keyOf(id));
/** OURS. The leaps of a day have the same budget as the landings of artistic: what they already do gives way first, and what is being learnt last. */
function spareLeaps(session: Session, level: Level): void {
  // A list of the club may have many more than a routine holds.
  const inWhole = Math.min(4, (level.spec.DB?.reqs ?? []).filter(({ skills }) => skills.some(isLeap)).length);
  for (let guard = 0; guard < 60 && leapsOf(session, inWhole) > session.limit; guard += 1) {
    const at = (session.barre ?? []).findIndex(({ name }) => name === DIAGONAL);
    const work = session.blocks
      .flatMap((block) => block.work.map((one) => ({ block, one, isNew: one.phase === "aprendizaje" || one.phase === "perfeccionamiento" })))
      .filter(({ one }) => isLeap(one.ids[0]!) && one.how !== SOFT)
      .sort((a, b) => Number(a.isNew) - Number(b.isNew) || b.one.sets * b.one.reps - a.one.sets * a.one.reps);
    const more = work.find(({ one }) => one.sets > 2 || one.reps > 2);
    const spared = work.find(({ block }) => block.work.length > 1);
    const linked = session.blocks.find(({ parts = 0 }) => parts > 2);
    const whole = session.eve || session.rehearsal ? undefined : session.blocks.find(({ full }) => full > 1);
    if (at >= 0 && Number.parseInt(session.barre![at]!.dose, 10) > 2) session.barre = session.barre!.map((one, i) => (i === at ? { ...one, dose: "2 diagonales, a los dos lados" } : one));
    else if (more) more.one[more.one.sets > 2 ? "sets" : "reps"] -= 1;
    else if (at >= 0) session.barre = session.barre!.map((one, i) => (i === at ? { ...one, name: MARKED, dose: "2 diagonales, a los dos lados" } : one));
    else if (work.length > 1 && spared) spared.block.work.splice(spared.block.work.indexOf(spared.one), 1);
    else if (linked) linked.parts! -= 1;
    else if (work[0]) work[0].one.how = SOFT;
    else if (whole) Object.assign(whole, { full: whole.full - 1, clean: Math.min(whole.clean ?? 0, whole.full - 1) });
    else {
      // The first days back, or very little ones: the routine goes on, and its leaps stay on the floor.
      const routine = session.blocks.find(({ full, half, parts = 0, note = "" }) => full + half + parts > 0 && !note.endsWith(LOW));
      if (!routine) break;
      routine.note = [routine.note, LOW].filter(Boolean).join(". ");
    }
  }
  session.landings = leapsOf(session, inWhole);
}

/** How many weeks of the same there have been just before this one. */
function weeksOf(macro: Macro, n: number, content: Content): number {
  let many = 0;
  for (let k = n - 1; k >= 0 && (macro.weeks[k]!.content === content || !macro.weeks[k]!.dates.length); k -= 1) many += Number(macro.weeks[k]!.dates.length > 0);
  return many;
}

/** An element of the library is worked as the one of its group. */
const keyOf = (id: string) => SKILL[id]!.like ?? id;
function howOf(track: Track, learning: boolean, isNew: boolean, inside: boolean): string {
  const id = keyOf(track.id);
  if (inside || !isNew) return /^g[jbr]-/.test(id) ? "también al otro lado" : "";
  if (/^g[jbr]-base/.test(id)) return "en la barra y en el centro, a los dos lados";
  if (/^g[jbr]-/.test(id)) return learning ? "primero en la barra o con ayuda, sin aparato y a los dos lados" : "en el centro y con el aparato, también al otro lado";
  if (/^ga-.*-[67]$/.test(id)) return learning ? "primero el elemento solo, y luego un criterio cada vez" : "en el sitio del ejercicio donde va";
  if (id.startsWith("ga-")) return learning ? "en el sitio, con una mano y con la otra" : "en movimiento, con una mano y con la otra";
  if (/^gk-.*-/.test(id)) return learning ? "lanzamiento y rotaciones por separado" : "completo, y a los dos lados";
  if (id === "gk-rot") return "sobre colchoneta fina";
  if (id.startsWith("gc-de")) return learning ? "por parejas y a poca distancia" : "las cinco, a su distancia";
  if (id.startsWith("gc-")) return learning ? "contando en alto, sin música" : "con la música";
  if (id === "gs-dinamica") return "el mismo trozo lento, rápido y con acentos";
  return SKILL[id]!.family === "danza" ? "con la música del ejercicio" : "";
}
