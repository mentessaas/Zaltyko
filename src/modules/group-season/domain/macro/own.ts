/**
 * A level that the club writes itself: any country, any federation, any league. She says its name and how far on they are, and what it asks for
 * on each apparatus is hers, from the library and from what the season already knows. So a club of Mexico or of the United States has its
 * macrocycle without Zaltyko copying a programme that its owner does not let anybody copy (ADR-0029).
 */
import { isLibrary } from "./library";
import { SKILL, specOf, type App, type Level, type Skill, type Spec, type Sport } from "./programme";
import { figClassAt } from "./fig-classes";
import { SLOW, startOf } from "./starts";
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

/** The lists of the points of the scale before that one: they stand for what they already bring. Nothing that no list has named is taken for done. */
export function broughtBy(sport: Sport, stage: number, five = false): readonly Level[] {
  /** Begun the year before, and still on its way. */
  const onItsWay = (app: App, below: number, id: string) =>
    below === stage - 1 && SLOW.has(id) && !Array.from({ length: below }, (_, older) => startOf(sport, app, older)).flat().includes(id);
  const specAt = (app: App, below: number): Spec => {
    const all = startOf(sport, app, below);
    return {
      gear: [],
      d: "",
      bonus: [],
      reqs: all.filter((id) => !onItsWay(app, below, id)).map((id) => ({ code: "", skills: [knownAs(id)] })),
      comp: all.filter((id) => onItsWay(app, below, id)).map(knownAs),
    };
  };
  const lists = Array.from({ length: stage }, (_, below): Level => ({
    id: `Antes ${below}`,
    name: "Antes",
    page: 0,
    kind: "obligatorio",
    stage: below,
    own: true,
    ...(sport === "gaf" ? {} : { sport }),
    ...(sport === "gr" ? { apps: writtenApps(sport) } : {}),
    spec: Object.fromEntries(writtenApps(sport).map((app) => [app, specAt(app, below)])),
  }));
  // In rhythmic, the hours with the apparatus too: those are of the categories of ours.
  return sport === "gr" ? [...rhythmicLevels(five ? "conjunto" : "individual", 0).filter((level) => (level.stage ?? 0) < stage), ...lists] : lists;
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
  const fig = figClassAt(sport, own.stage, own.five);
  const guideOf = (app: App) => (fig.asks[app] ? { guide: `En su clase ${fig.id}, la FIG pide ${fig.asks[app]}.${fig.both ? " Hay, además, un ejercicio obligatorio." : ""}` } : {});
  const written = (app: App): Spec => ({
    gear: [],
    d: "",
    ...guideOf(app),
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
    spec: { DB: written("DB"), AP: { ...bare("AP"), ...guideOf("AP") }, ...(own.five ? { CJ: { ...bare("CJ"), ...guideOf("CJ") } } : {}), EJ: { ...bare("EJ"), ...guideOf("EJ"), gear: base.exercises ?? [] } },
  };
}

/** The list of a level that another group of the club has already made its own: written once, it is there for the next group. */
export interface WrittenList {
  /** The name of that group. */
  group: string;
  sport: Sport;
  own: OwnLevel;
  asks: readonly string[];
}
export const writtenFor = (sport: Sport, own: OwnLevel, all: readonly WrittenList[]): WrittenList | undefined =>
  all.find((one) => one.sport === sport && one.own.name === own.name && one.own.stage === own.stage && one.own.five === own.five);

/** What a level written by the club begins with: ours, for her to compare with her own programme and change. Never what a federation asks for. */
export function startingAsks(sport: Sport, stage: number, five = false): string[] {
  // Five at once do fewer: one difficulty of each group, and one more in the last class of the FIG.
  if (five) return startOf("gr", "DB", stage).filter((_, i) => i % 2 === 0 || (i === 1 && stage >= 6));
  return [...new Set(writtenApps(sport).flatMap((app) => startOf(sport, app, stage)).map(knownAs))];
}
