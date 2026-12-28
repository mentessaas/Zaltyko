/**
 * One week of a rhythmic group. It does not go from apparatus to apparatus: every class has its barre, its body difficulties, the handling
 * of what they compete with and the routine, first in parts and then whole. The numbers are OURS where nothing else is said.
 */
import { daysBetween } from "../dates";
import { backAt, isForeseen, partsOf, phaseOf, type Macro, type Track } from "./macro";
import type { Block, Session, Work } from "./micro";
import { physicalOf } from "./physical";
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
/** SOURCED for a national team: a routine with more than five mistakes is not counted, and then with more than three (Laffranchi, 2005). */
const faultsAt = (macro: Macro, n: number) => (macro.weeks[n]!.period === "competitivo" ? 3 : 5);

/** What a whole routine has, to count the volume: difficulties, handling, risks and steps. */
export const elementsOf = ({ spec, group }: Level) => {
  const has = (app: App) => spec[app]?.reqs.length ?? 0;
  return has("DB") + (group ? has("CJ") : Math.min(8, has("AP"))) + has("EJ");
};
/** SOURCED: a part has from four to seven elements (Monteiro, 2000). */
export const IN_PART = 5;

export function rhythmicWeek(macro: Macro, n: number): Session[] {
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
  const codeOf = ({ id, kind }: Track) => codes.get(id) ?? (kind === "next" ? "Después" : "Previo");
  const turn = <T,>(all: readonly T[], many: number, from: number) => Array.from({ length: Math.min(many, all.length) }, (_, k) => all[(k + from) % all.length]!);
  const easy = week.micro === "R" || week.micro === "C";

  const itemsFor = (app: App, i: number, minutes: number): Work[] => {
    // About four minutes for each thing, with its corrections.
    const room = clamp(Math.floor(minutes / 4), 1, 6);
    const news = week.micro === "C" ? [] : turn(fresh(app), Math.min(3, room), i * 2 + n);
    const olds = turn(held(app), Math.max(0, room - news.length), i * room + n);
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
        sets: easy ? 2 : isNew ? 3 : 2,
        reps: learning ? 5 : isNew ? 4 : 3,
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
  const most = { elementos: 0, enlaces: 6, medio: 4, completo: stage < 3 ? 3 : 4, activo: 0 }[content];

  const routine = (i: number, minutes: number, mode: "eve" | "judged" | "day"): Block[] =>
    (names.length > 1 && minutes < 30 ? [names[(i + n) % names.length]!] : names).map((name, k, all): Block => {
      const own = Math.floor(minutes / all.length / 5) * 5 + (k ? 0 : minutes - Math.floor(minutes / all.length / 5) * 5 * all.length);
      const block: Block = { app: "EJ", label: `Ejercicio de ${name.toLowerCase()}`, minutes: own, work: [], half: 0, full: 0, pending: [], without: [], unseen: [] };
      const length = level.seconds ?? 90;
      const missing = macro.tracks.filter((track) => track.kind === "own" && /^g[jbr]-|^gc-|^gk-/.test(track.id) && track.state[n] !== "listo" && (track.app !== "AP" || track.id.includes(name.toLowerCase())));
      if (mode === "eve") return { ...block, half: 1, full: 1, note: "Con la música y como el día, sin cansarse" };
      if (mode === "judged") return { ...block, full: 2, clean: 1, faults: faultsAt(macro, n), note: "Con jueces, música y maillot, y el calentamiento de la competición" };
      if (content === "elementos") {
        block.note = meso.n === 0 ? "Montaje: la música, el orden de las dificultades y el dibujo en el tapiz" : "Montaje: se cierra el ejercicio, con sus pasos de danza";
        block.work = k ? [] : itemsFor("EJ", i, own);
      } else if (content === "enlaces") {
        block.parts = clamp(passes(own, length / 3), 2, easy ? 3 : most);
        block.note = lengthInto(macro, n) < 3 ? "Partes de cuatro a siete elementos, primero sin música" : "Partes de cuatro a siete elementos, con la música";
        block.work = k ? [] : itemsFor("EJ", i, 8);
      } else if (content === "medio") {
        block.half = clamp(passes(own, length / 2), 1, easy ? 2 : most);
        block.note = "Con la música. Si hay que parar, se sigue desde ahí";
      } else if (content === "completo") {
        const whole = clamp(passes(own, length), 1, week.micro === "R" ? 1 : week.micro === "C" ? 2 : most);
        block.full = whole;
        block.clean = Math.max(1, week.period === "competitivo" ? whole - 1 : Math.ceil(whole / 2));
        block.faults = faultsAt(macro, n);
        if (week.micro === "R") block.half = 1;
      }
      // What is not there yet does not go in, and she has to see what the plan takes for learnt.
      if (block.half || block.full) {
        block.without = [...new Set(missing.map(({ said }) => said))];
        block.unseen = [...new Set(macro.tracks.filter((track) => macro.shown.has(track.id) && /^g[jbr]-|^gc-|^gk-/.test(track.id) && isForeseen(macro, track, n) && (track.app !== "AP" || track.id.includes(name.toLowerCase()))).map(({ said }) => said))];
      }
      return block;
    });

  const apps = appsOf(level).filter((app) => app !== "EJ");
  const sessions = week.dates.map((date, i): Session => {
    const eve = isEve(date);
    const rehearsal = date === judged;
    const { days: since, long } = backAt(macro, date);
    const back = since < (long ? 14 : 7);
    const basics = `Movilidad activa, ritmo y desplazamientos con la música.${eve ? "" : " Pies, tobillos y cadera antes de saltar."}`;
    const some = { sport: "gr" as const, date, eve, rehearsal, landings: 0, limit: 0, basics, warm: WARM, calm: CALM, strength: [], rest: "", stretch: [] };
    // The last class before the day: an hour, or less if the class is shorter.
    if (eve) {
      const hour = Math.min(60, input.minutes);
      return { ...some, physical: 0, art: 10, blocks: routine(i, hour - WARM - CALM - 10, "eve") };
    }
    if (rehearsal) return { ...some, physical: 0, art, blocks: routine(i, input.minutes - WARM - CALM - art, "judged") };
    // To recover, fewer routines and more of the rest.
    const share = SHARE[content === "completo" && week.micro === "R" ? "enlaces" : content];
    // With no time for all of them, the body and the apparatus take turns: ten minutes at least for each.
    const room = Math.max(1, Math.floor(tech / 10) - (share.EJ ? 1 : 0));
    const today = apps.length > room ? turn(apps, room, i + n) : apps;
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
      ...today.map((app): Block => ({ app, minutes: minutes.get(app)!, work: itemsFor(app, i, minutes.get(app)!), half: 0, full: 0, pending: [], without: [], unseen: [] })),
      ...(left > 0 ? routine(i, left, "day") : []),
    ].filter((block) => block.work.length || block.app === "EJ");
    // Whoever has nothing to do on one of them gives its minutes to the next.
    const lost = tech - blocks.reduce((sum, block) => sum + block.minutes, 0);
    if (lost && blocks.length) blocks.at(-1)!.minutes += lost;
    // What lands or turns waits in the first days back.
    if (back) for (const { work } of blocks) for (const one of work) if (/^g[jk]-/.test(one.ids[0]!)) Object.assign(one, { sets: 2, reps: Math.min(3, one.reps), how: "vuelta poco a poco, sin altura" });
    return { ...some, physical, art, blocks };
  });

  // ---------- The physical part, the same way as in artistic
  const first = meso.weeks.find((k) => macro.weeks[k]!.dates.length) ?? n;
  const working = macro.tracks
    .filter((track) => phaseOf(macro, track, first))
    .sort((a, b) => Number(a.state[first] === "listo") - Number(b.state[first] === "listo") || b.g - a.g)
    .map(({ id }) => id);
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
      jumps: true,
    });
    Object.assign(session, { strength: made.strength, rest: made.rest, stretch: made.stretch, physical: session.physical - made.stretching, calm: session.calm + made.stretching });
  });
  return sessions;
}

/** How many weeks of parts there have been before this one. */
function lengthInto(macro: Macro, n: number): number {
  let many = 0;
  for (let k = n - 1; k >= 0 && (macro.weeks[k]!.content === "enlaces" || !macro.weeks[k]!.dates.length); k -= 1) many += Number(macro.weeks[k]!.dates.length > 0);
  return many;
}

function howOf(track: Track, learning: boolean, isNew: boolean, inside: boolean): string {
  const { id } = track;
  if (inside || !isNew) return "";
  if (/^g[jbr]-base/.test(id)) return "en la barra y en el centro";
  if (/^g[jbr]-/.test(id)) return learning ? "primero en la barra o con ayuda, y sin aparato" : "en el centro y con el aparato";
  if (id.startsWith("ga-")) return learning ? "en el sitio, con una mano y con la otra" : "en movimiento, con una mano y con la otra";
  if (/^gk-.*-/.test(id)) return learning ? "lanzamiento y rotaciones por separado" : "completo, y a los dos lados";
  if (id === "gk-rot") return "sobre colchoneta fina";
  if (id.startsWith("gc-de")) return learning ? "por parejas y a poca distancia" : "las cinco, a su distancia";
  if (id.startsWith("gc-")) return learning ? "contando en alto, sin música" : "con la música";
  return SKILL[id]!.family === "danza" ? "con la música del ejercicio" : "";
}
