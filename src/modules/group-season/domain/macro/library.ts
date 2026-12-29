/**
 * Any element of the library as something that a group learns. The season knows by heart the elements that a programme asks for; the rest, more
 * than a thousand, get here what the plan needs to place them: how long they take, whether they land, and what has to come out before.
 * The number, the group and the value are of the FIG Code (SOURCED, through the library). Everything else is OURS.
 */
import women from "./code-elements.json";
import men from "./code-elements-men.json";
import rhythmic from "./code-elements-rhythmic.json";
import type { App, Family, Skill, Sport } from "./programme";

type Row = readonly [fig: string, group: number, value: string, name: string];
export interface LibraryElement {
  /** How it is kept in the answers: «gaf:BB:3.101». */
  id: string;
  sport: Sport;
  app: App;
  fig: string;
  group: number;
  value: string;
  name: string;
}
const LISTS: ReadonlyArray<readonly [Sport, App, readonly Row[]]> = [
  ["gaf", "VT", women.vault as unknown as Row[]],
  ["gaf", "UB", women.uneven_bars as unknown as Row[]],
  ["gaf", "BB", women.beam as unknown as Row[]],
  ["gaf", "FX", women.floor as unknown as Row[]],
  ["gam", "FX", men.floor_men as unknown as Row[]],
  ["gam", "PH", men.pommel_horse as unknown as Row[]],
  ["gam", "SR", men.rings as unknown as Row[]],
  ["gam", "VT", men.vault_men as unknown as Row[]],
  ["gam", "PB", men.parallel_bars as unknown as Row[]],
  ["gam", "HB", men.high_bar as unknown as Row[]],
  ["gr", "DB", rhythmic.rhythmic as unknown as Row[]],
];
export const LIBRARY: readonly LibraryElement[] = LISTS.flatMap(([sport, app, rows]) =>
  rows.map(([fig, group, value, name]) => ({ id: `${sport}:${app}:${fig}`, sport, app, fig, group, value, name }))
);
export const isLibrary = (id: string) => /^(gaf|gam|gr):[A-Z]{2}:/.test(id);

/** Of each group of the Code: what it is, whether it lands from the air, the easier thing that goes before it, and which strength it asks for. */
interface Kind {
  family: Family;
  impact?: boolean;
  out?: boolean;
  after?: readonly string[];
  /** From value C on, or from 3.60 on vault. */
  hard?: readonly string[];
  /** A skill of the programme that asks the body for the same: the special strength goes by it. */
  like: string;
}
const KINDS: Record<string, Readonly<Record<number, Kind>>> = {
  "gaf VT": {
    1: { family: "acro", impact: true, after: ["paloma-esp"], hard: ["vt-paloma"], like: "vt-paloma" },
    2: { family: "acro", impact: true, after: ["vt-paloma", "fx-mortal"], like: "vt-paloma" },
    3: { family: "acro", impact: true, after: ["vt-lateral", "fx-mortal"], like: "vt-medio" },
    4: { family: "acro", impact: true, after: ["vt-paloma", "fx-mortal"], like: "vt-paloma" },
    5: { family: "acro", impact: true, after: ["vt-paloma", "fx-mortal"], like: "vt-paloma" },
  },
  "gaf UB": {
    1: { family: "base", after: ["vuelo3"], hard: ["kippe"], like: "kippe" },
    2: { family: "acro", after: ["imp-45"], hard: ["imp-vert"], like: "imp-vert" },
    3: { family: "acro", after: ["imp-vert", "ub-vuelo-bs"], hard: ["molino"], like: "molino" },
    4: { family: "acro", after: ["imp-vert"], hard: ["molino"], like: "quinta" },
    5: { family: "acro", after: ["imp-vert"], hard: ["molino"], like: "quinta" },
    6: { family: "acro", impact: true, out: true, after: ["ub-vuelo-bs", "fx-mortal"], hard: ["molino"], like: "poltron" },
  },
  "gaf BB": {
    1: { family: "base", after: ["bb-entrar"], like: "bb-entrada" },
    2: { family: "danza", after: ["bb-serie-a"], hard: ["bb-serie3"], like: "bb-lanz" },
    3: { family: "danza", after: ["bb-giro180"], like: "bb-giro180" },
    4: { family: "acro", after: ["bb-vert10"], like: "bb-vert10" },
    5: { family: "acro", impact: true, after: ["bb-vert10", "fx-flic2p"], hard: ["fx-mortal"], like: "fx-flic" },
    6: { family: "acro", impact: true, out: true, after: ["bb-rondada", "fx-mortal"], like: "fx-mortal" },
  },
  "gaf FX": {
    1: { family: "danza", after: ["fx-zancada"], hard: ["fx-pasaje-ab"], like: "fx-zancada" },
    2: { family: "danza", after: ["fx-giro180"], hard: ["fx-giro360"], like: "fx-giro180" },
    3: { family: "acro", impact: true, after: ["fx-rueda-pj"], hard: ["fx-flic"], like: "fx-rondada" },
    4: { family: "acro", impact: true, after: ["fx-paloma1"], hard: ["fx-mortal-ad"], like: "fx-mortal" },
    5: { family: "acro", impact: true, after: ["fx-flic"], hard: ["fx-mortal"], like: "fx-mortal" },
  },
  "gam FX": {
    1: { family: "base", after: ["mfx-angulo", "f-pino"], hard: ["mfx-subir-pino"], like: "mfx-quinta" },
    2: { family: "acro", impact: true, after: ["mfx-lanzada", "batida"], hard: ["mfx-mortal-ad"], like: "mfx-mortal-ad" },
    3: { family: "acro", impact: true, after: ["mfx-rondada", "f-puente"], hard: ["mfx-mortal-at"], like: "mfx-mortal-at" },
    4: { family: "acro", impact: true, after: ["mfx-mortal-at"], hard: ["mfx-mortal-pl"], like: "mfx-pirueta" },
  },
  "gam PH": {
    1: { family: "base", after: ["mph-2"], hard: ["mph-tijeras"], like: "mph-tijeras" },
    2: { family: "base", after: ["mph-4"], hard: ["mph-10"], like: "mph-10" },
    3: { family: "base", after: ["mph-6"], hard: ["mph-10"], like: "mph-g3" },
    4: { family: "base", out: true, after: ["mph-4"], hard: ["mph-10"], like: "mph-alemana" },
  },
  "gam SR": {
    1: { family: "acro", after: ["msr-vuelos4"], hard: ["msr-disl-at"], like: "msr-disl-at" },
    2: { family: "base", after: ["msr-angulo5"], hard: ["msr-subida"], like: "msr-olimpico" },
    3: { family: "acro", after: ["msr-disl-at", "msr-subida"], like: "msr-dominacion" },
    4: { family: "acro", impact: true, out: true, after: ["msr-vuelos4", "mfx-cama"], hard: ["msr-doble-foso"], like: "msr-mortal" },
  },
  "gam VT": {
    1: { family: "acro", impact: true, after: ["mvt-paloma", "mvt-mortal-carp"], like: "mvt-paloma" },
    2: { family: "acro", impact: true, after: ["batida", "vt-caer"], hard: ["mvt-paloma", "mvt-mortal-ag"], like: "mvt-paloma" },
    3: { family: "acro", impact: true, after: ["mvt-paloma", "mvt-lateral"], like: "mvt-paloma" },
    4: { family: "acro", impact: true, after: ["mvt-rondada", "mfx-mortal-at"], hard: ["mfx-pirueta"], like: "mvt-paloma" },
    5: { family: "acro", impact: true, after: ["mvt-rondada", "mfx-mortal-at"], like: "mvt-paloma" },
  },
  "gam PB": {
    1: { family: "acro", after: ["mpb-angulo"], hard: ["mpb-libre-br"], like: "mpb-libre-br" },
    2: { family: "acro", after: ["mpb-balanceos"], hard: ["mpb-vertical"], like: "mpb-vertical" },
    3: { family: "acro", after: ["mpb-kippe"], hard: ["mpb-moy"], like: "mpb-moy" },
    4: { family: "acro", impact: true, out: true, after: ["mpb-45", "mfx-cama"], hard: ["mpb-mortal"], like: "mpb-mortal" },
  },
  "gam HB": {
    1: { family: "acro", after: ["mhb-vuelos", "mhb-vuelta"], hard: ["mhb-molino"], like: "mhb-molino" },
    2: { family: "acro", impact: true, after: ["mhb-molino", "mfx-mortal-pl"], like: "mhb-molino" },
    3: { family: "acro", after: ["mhb-kippe", "mhb-vuelta"], hard: ["mhb-molino"], like: "mhb-quinta" },
    4: { family: "acro", impact: true, out: true, after: ["mhb-vuelos", "mfx-cama"], hard: ["mhb-doble"], like: "mhb-mortal" },
  },
  "gr DB": {
    1: { family: "base", after: ["gj-base"], like: "gj-1" },
    2: { family: "base", after: ["gb-base"], like: "gb-1" },
    3: { family: "base", after: ["gr-base"], like: "gr-1" },
  },
};

/**
 * Where the group of the Code does not say all that has to come before: in women's, a vault from a round-off needs its flic-flac before anything else,
 * the ones with half a turn on, that entry; and a salto that twists, the one with the body straight.
 */
const FROM_ROUND_OFF = new Set(["1.40", "1.50", "1.51", "1.52", "1.53", "1.60", "1.61", "1.62"]);
function stepsBefore({ sport, app, fig, group, value, name }: LibraryElement): readonly string[] | undefined {
  if (sport !== "gaf") return undefined;
  if (app === "VT" && /^1\.2[1-9]$/.test(fig)) return ["vt-medio"];
  if (app === "VT") return FROM_ROUND_OFF.has(fig) ? ["vt-paloma", "fx-flic"] : group === 4 || group === 5 ? ["gaf:VT:1.40", "fx-mortal"] : undefined;
  // One leap by itself goes before two in a row.
  if (app === "BB" && group === 2 && value === "A") return ["bb-ext"];
  if (!/pirueta/i.test(name)) return undefined;
  if (app === "FX" && group === 5) return ["fx-plancha"];
  return app === "BB" && group === 6 && /^Mortal atrás/.test(name) ? ["bb-rondada", "fx-plancha"] : undefined;
}
/** How the gym says some that the library calls by the name of who did them first, or in English: these are in the lists of every level. */
const SAID: Readonly<Record<string, string>> = {
  "gaf:VT:3.10": "Tsukahara agrupado",
  "gaf:UB:6.104": "Salida de mortal atrás",
  "gaf:UB:6.204": "Salida de mortal atrás con media pirueta",
  "gaf:BB:5.202": "Flic-flac",
  "gaf:BB:5.204": "Flic-flac pierna a pierna",
};
const pointsOf = (value: string) => Number(value.replace(",", "."));
const isHard = ({ app, value }: LibraryElement) => (app === "VT" ? pointsOf(value) >= 3.6 : /^[C-J]$/.test(value));
/** OURS. How long it takes from zero, by its value. */
function longOf({ sport, app, value }: LibraryElement): Skill["g"] {
  if (sport === "gr") return pointsOf(value) <= 0.1 ? 1 : pointsOf(value) <= 0.2 ? 2 : pointsOf(value) <= 0.4 ? 3 : 4;
  if (app === "VT") return pointsOf(value) <= 2 ? 3 : 4;
  return value === "A" ? 2 : value === "B" ? 3 : 4;
}
/** Two turns in the air land hard: few of them. */
const isTwice = ({ name }: LibraryElement) => /doble mortal|dos mortales|triple/i.test(name);

export const LIBRARY_SKILL: Record<string, Skill> = Object.fromEntries(
  LIBRARY.map((one): [string, Skill] => {
    const kind = KINDS[`${one.sport} ${one.app}`]![one.group]!;
    return [
      one.id,
      {
        name: SAID[one.id] ?? one.name,
        fig: one.fig,
        value: one.value,
        family: kind.family,
        g: longOf(one),
        ...(kind.impact ? { impact: true } : {}),
        ...(kind.out ? { out: true } : {}),
        ...(kind.impact && isTwice(one) ? { land: 2 } : {}),
        after: stepsBefore(one) ?? (isHard(one) ? (kind.hard ?? kind.after) : kind.after),
        like: kind.like,
      },
    ];
  })
);
