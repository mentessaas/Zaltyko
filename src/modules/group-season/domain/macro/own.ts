/**
 * A level that the club writes itself: any country, any federation, any league. She says its name and how far on they are, and what it asks for
 * on each apparatus is hers, from the library and from what the season already knows. So a club of Mexico or of the United States has its
 * macrocycle without Zaltyko copying a programme that its owner does not let anybody copy (ADR-0029).
 */
import { isLibrary } from "./library";
import { closureOf, RFEG_BASE, SKILL, specOf, type App, type Level, type Skill, type Spec, type Sport } from "./programme";
import { RFEG_GAM } from "./programme-men";
import { CATEGORIES, rhythmicLevel, rhythmicLevels, type RhythmicApparatus } from "./programme-rhythmic";

export interface OwnLevel {
  name: string;
  /** How far on they are, on our scale from 0 to 9: the hours, the volume and the doses come from it, and what they bring from before. */
  stage: number;
  /** Of rhythmic: five at once. */
  five: boolean;
}
export const OWN_NAME_MOST = 40;
/** Enough for six apparatus with ten things each. */
export const ASKS_MOST = 60;
export const ASKS_EACH = 12;

const APPS_WRITTEN: Record<Sport, readonly App[]> = { gaf: ["VT", "UB", "BB", "FX"], gam: ["FX", "PH", "SR", "VT", "PB", "HB"], gr: ["DB"] };
/** What she writes: in rhythmic only the body, because the apparatus and the routine come with what they compete with. */
export const writtenApps = (sport: Sport): readonly App[] => APPS_WRITTEN[sport];

const PLACE: ReadonlyArray<readonly [RegExp, Sport, App]> = [
  [/^bb-/, "gaf", "BB"],
  [/^(fx|f)-/, "gaf", "FX"],
  [/^(vt-|carrera|batida|paloma-esp|medio-)/, "gaf", "VT"],
  [/^mfx-/, "gam", "FX"],
  [/^mph-/, "gam", "PH"],
  [/^msr-/, "gam", "SR"],
  [/^mvt-/, "gam", "VT"],
  [/^mpb-/, "gam", "PB"],
  [/^mhb-/, "gam", "HB"],
  [/^g[jbr]-/, "gr", "DB"],
];
/** Of which sport and apparatus something is. The fundamentals of the floor and of the vault are of both artistic ones. */
export function placeOf(id: string, sport: Sport): App | null {
  if (!Object.hasOwn(SKILL, id) || SKILL[id]!.open) return null;
  if (isLibrary(id)) {
    const [of, app] = id.split(":");
    return of === sport ? (app as App) : null;
  }
  if (/^g[skac]-/.test(id)) return null;
  const [, of, app] = PLACE.find(([start]) => start.test(id)) ?? [null, "gaf" as Sport, "UB" as App];
  if (of === sport) return app;
  return sport === "gam" && /^(f-|carrera|batida|vt-pino|vt-caer)/.test(id) ? app : null;
}

/** The same thing by the name that the season knows it: with its steps, and not twice. Of two with the same number, the first one to be learnt. */
const KNOWN = new Map(
  Object.entries(SKILL).reverse().flatMap(([id, skill]): Array<[string, string]> => {
    if (isLibrary(id) || !skill.fig || skill.pick || / [+/] /.test(skill.fig)) return [];
    const sport: Sport = id.startsWith("m") && /^m(fx|ph|sr|vt|pb|hb)-/.test(id) ? "gam" : id.startsWith("g") && /^g[jbr]-/.test(id) ? "gr" : "gaf";
    const app = placeOf(id, sport);
    return app ? [[`${sport}:${app}:${skill.fig}`, id]] : [];
  })
);
export const knownAs = (id: string) => KNOWN.get(id) ?? id;

/** What there is of ours below that point of the scale: it stands for what they already bring. */
export function broughtBy(sport: Sport, stage: number, five = false): readonly Level[] {
  const scale = sport === "gam" ? RFEG_GAM : sport === "gr" ? rhythmicLevels(five ? "conjunto" : "individual", 0) : RFEG_BASE.map((level, i) => ({ ...level, stage: i }));
  return scale.filter((level) => (level.stage ?? 0) < stage);
}
/** The category of ours that is nearest: from it come the time, the apparatus and how many things the five do together. */
const nearest = (five: boolean, stage: number) => {
  const all = CATEGORIES[five ? "conjunto" : "individual"];
  return all.reduce((best, one, i) => (Math.abs(one.stage - stage) < Math.abs(all[best]!.stage - stage) ? i : best), 0);
};

const GROUPS = ["", "Salto", "Equilibrio", "Rotación"];
const codeOf = (skill: Skill, i: number, sport: Sport) => (sport === "gr" ? GROUPS[Number(skill.fig?.[0] ?? 0)] || "Base" : `${i + 1}`);

/** The level as the season reads the ones of a federation. */
export function ownLevel(sport: Sport, own: OwnLevel, asks: readonly string[], exercises?: readonly RhythmicApparatus[]): Level {
  const written = (app: App): Spec => ({
    gear: [],
    d: "Escrito por tu club",
    bonus: [],
    reqs: asks.filter((id) => placeOf(id, sport) === app).map((id, i) => ({ code: codeOf(SKILL[id]!, i, sport), skills: [id] })),
  });
  const level = { id: "Propio", name: own.name, page: 0, kind: "obligatorio" as const, stage: own.stage, own: true };
  if (sport !== "gr") {
    return { ...level, ...(sport === "gam" ? { sport } : {}), spec: Object.fromEntries(writtenApps(sport).map((app) => [app, written(app)])) };
  }
  const base = rhythmicLevel(own.five ? "conjunto" : "individual", nearest(own.five, own.stage), exercises);
  const bare = (app: App): Spec => ({ ...specOf(base, app), gear: [] });
  return {
    ...base,
    ...level,
    propose: undefined,
    time: undefined,
    spec: { DB: written("DB"), AP: bare("AP"), ...(own.five ? { CJ: bare("CJ") } : {}), EJ: { ...bare("EJ"), gear: base.exercises ?? [] } },
  };
}

const JOINED = /serie|pasaje|líneas?|requisitos|seguid|sin parar|sin pausa|coreográfic|doble paso|lanzamientos de pierna/i;
/**
 * OURS, and it says so: where to begin. What the groups at that point of the scale usually work on, one by one, for her to compare with her own
 * programme and change. Never what a federation asks for.
 */
export function startingAsks(sport: Sport, stage: number): string[] {
  if (sport === "gr") {
    const one = CATEGORIES.individual[nearest(false, stage)]!;
    return [...one.jumps, ...one.balances, ...one.turns].map((fig) => `gr:DB:${fig}`);
  }
  const scale = [...broughtBy(sport, stage + 1)].reverse();
  return writtenApps(sport).flatMap((app) => {
    const found: string[] = [];
    // They compete with one vault: before that, what goes towards it.
    const most = app === "VT" ? (stage < 3 ? 3 : 1) : 5;
    for (const level of scale) {
      for (const { skills } of specOf(level, app).reqs) {
        for (const id of skills) {
          const skill = SKILL[id]!;
          const fig = level.propose?.[id] ?? skill.fig;
          const next = skill.pick ? knownAs(`${sport}:${app}:${fig}`) : id;
          if (JOINED.test(skill.name) || placeOf(next, sport) !== app || found.includes(next) || found.length >= most) continue;
          found.push(next);
        }
      }
      if (found.length >= most - 1) break;
    }
    // What is only a step towards another one of the list goes without saying.
    return found.filter((id) => !found.some((other) => other !== id && closureOf([other]).has(id)));
  });
}
