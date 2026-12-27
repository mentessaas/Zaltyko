import list from "./code-elements.json";
import { SKILL, type App, type Level } from "./programme";

/** An element of the FIG Code of Points, women's artistic 2025–2028: only what is needed to choose it. */
export interface CodeElement {
  fig: string;
  group: number;
  /** A letter, or the points of a vault. */
  value: string;
  name: string;
}
type From = "vault" | "uneven_bars" | "beam" | "floor";

/** The elements of the library, checked against it in tests/group-season-programme.test.ts. */
const CODE = Object.fromEntries(
  Object.entries(list as unknown as Record<From, Array<[string, number, string, string]>>).map(([from, all]) => [
    from,
    all.map(([fig, group, value, name]): CodeElement => ({ fig, group, value, name })),
  ])
) as Record<From, CodeElement[]>;

const APP: Record<From, App> = { vault: "VT", uneven_bars: "UB", beam: "BB", floor: "FX" };

/** What she can choose where the programme leaves it open: of its groups, and of a value that the level admits. */
export function choicesFor(id: string, level: Level): readonly CodeElement[] {
  const pick = SKILL[id]?.pick;
  if (!pick) return [];
  const most = pick.from === "beam" || pick.from === "uneven_bars" ? level.spec[APP[pick.from]].vd : undefined;
  return CODE[pick.from].filter(
    ({ group, value }) => pick.groups.includes(group) && (!pick.values.length || (pick.values.includes(value) && (!most || value <= most)))
  );
}

/** The element with that number, of the apparatus the skill belongs to. */
export function elementOf(id: string, fig: string | undefined): CodeElement | undefined {
  const from = SKILL[id]?.pick?.from ?? (id.startsWith("vt-") ? "vault" : undefined);
  return from && fig ? CODE[from].find((one) => one.fig === fig) : undefined;
}

/** OURS. How long an element of the Code takes from zero, by its value. */
export const lengthOf = ({ value }: CodeElement): 3 | 4 => (value === "A" || Number(value.replace(",", ".")) <= 2 ? 3 : 4);
