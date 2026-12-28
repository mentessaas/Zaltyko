import list from "./code-elements.json";
import men from "./code-elements-men.json";
import rhythmic from "./code-elements-rhythmic.json";
import { SKILL, specOf, type App, type Level } from "./programme";

/** An element of the FIG Codes of Points, 2025–2028: only what is needed to choose it. */
export interface CodeElement {
  fig: string;
  group: number;
  /** A letter, or the points of a vault. */
  value: string;
  name: string;
}
type From = "vault" | "uneven_bars" | "beam" | "floor" | "vault_men" | "pommel_horse" | "rhythmic";

/** The elements of the library, checked against it in tests/group-season-programme.test.ts. */
const CODE = Object.fromEntries(
  Object.entries({ ...list, ...men, ...rhythmic } as unknown as Record<From, Array<[string, number, string, string]>>).map(([from, all]) => [
    from,
    all.map(([fig, group, value, name]): CodeElement => ({ fig, group, value, name })),
  ])
) as Record<From, CodeElement[]>;

const APP: Record<From, App> = { vault: "VT", uneven_bars: "UB", beam: "BB", floor: "FX", vault_men: "VT", pommel_horse: "PH", rhythmic: "DB" };

/** What she can choose where the programme leaves it open: of its groups, and of a value that the level admits. */
export function choicesFor(id: string, level: Level): readonly CodeElement[] {
  const pick = SKILL[id]?.pick;
  if (!pick) return [];
  const most = pick.from === "beam" || pick.from === "uneven_bars" || pick.from === "rhythmic" ? specOf(level, APP[pick.from]).vd : undefined;
  return CODE[pick.from].filter(
    ({ group, value }) => pick.groups.includes(group) && (!pick.values.length || pick.values.includes(value)) && (!most || value <= most)
  );
}

/** The element with that number, of the apparatus the skill belongs to. */
export function elementOf(id: string, fig: string | undefined): CodeElement | undefined {
  const from = SKILL[id]?.pick?.from ?? (id.startsWith("vt-") ? "vault" : undefined);
  return from && fig ? CODE[from].find((one) => one.fig === fig) : undefined;
}

/** OURS. How long an element of the Code takes from zero, by its value. */
export const lengthOf = ({ value, fig }: CodeElement): 1 | 2 | 3 | 4 => {
  const points = Number(value.replace(",", "."));
  // In rhythmic a difficulty is worth from 0.10 to 0.80.
  if (points < 1 && /^[123]\.\d{3,4}$/.test(fig)) return points <= 0.1 ? 1 : points <= 0.2 ? 2 : points <= 0.4 ? 3 : 4;
  return value === "A" || points <= 2 ? 3 : 4;
};
