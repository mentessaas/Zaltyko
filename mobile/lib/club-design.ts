/**
 * Design values shared by the new club interface on web and mobile
 * (docs/design/club-ui.md). Pure data and functions, no imports: the mobile app
 * keeps an exact copy in `mobile/lib/club-design.ts`, and
 * tests/club-ui-design.test.ts fails when the two differ.
 */

export const CLUB_COLORS = {
  light: {
    bg: "#ffffff",
    ink: "#161a3a",
    soft: "#5a5f80",
    fill: "#f1f1f7",
    "fill-2": "#e4e4ef",
    line: "#e2e2ed",
    go: "#2340d9",
    "go-ink": "#ffffff",
    due: "#b3260f",
  },
  dark: {
    bg: "#12142a",
    ink: "#f3f3fb",
    soft: "#a9adcf",
    fill: "#1f2242",
    "fill-2": "#2c3059",
    line: "#2c3059",
    go: "#a9b6ff",
    "go-ink": "#12142a",
    due: "#ff9c86",
  },
} as const;

/** `base` carries white text; `light` is the second cloth and carries dark ink. */
export const LEOTARD_COLORS = [
  { id: "frambuesa", name: "Frambuesa", base: "#d11a57", light: "#ffb8d0" },
  { id: "esmeralda", name: "Esmeralda", base: "#08754a", light: "#b8f36b" },
  { id: "cielo", name: "Cielo", base: "#0868b8", light: "#bfe6ff" },
  { id: "mandarina", name: "Mandarina", base: "#c94600", light: "#ffd08a" },
  { id: "turquesa", name: "Turquesa", base: "#007b88", light: "#8df0df" },
  { id: "granate", name: "Granate", base: "#8c1a3c", light: "#ff9d86" },
  { id: "violeta", name: "Violeta", base: "#6a3bd6", light: "#ffd23f" },
  { id: "noche", name: "Noche", base: "#26305e", light: "#ff7a59" },
] as const;

export type LeotardColor = (typeof LEOTARD_COLORS)[number];

const GEMS = ([
  [32, 20], [25, 23], [39, 23], [20, 30], [44, 30], [32, 28], [27, 45],
  [37, 45], [32, 51], [8, 30], [56, 30], [22, 40], [42, 40],
] as const)
  .map(([x, y]) => `M${x} ${y - 2.6}L${x + 2} ${y}L${x} ${y + 2.6}L${x - 2} ${y}Z`)
  .join("");

/**
 * SVG paths of the second cloth, drawn in a 64 x 72 box. `sun` was a fan of
 * rays; as big as a page it looked like the flag of the Rising Sun, so the same
 * id is a zigzag now. The id stays: it is stored in the groups.
 */
export const LEOTARD_CUTS = [
  { id: "v", name: "Pico", path: "M8 3L32 38L56 3H66L32 53L-2 3Z" },
  { id: "diag", name: "Banda", path: "M-6 20L8 6L68 60L54 74Z" },
  { id: "wave", name: "Onda", path: "M-4 31Q14 19 32 31T68 31V43Q50 55 32 43T-4 43Z" },
  { id: "sun", name: "Zigzag", path: "M-8 36L8 22L24 38L40 22L56 38L72 22V37L56 53L40 37L24 53L8 37L-8 51Z" },
  { id: "gems", name: "Brillos", path: GEMS },
  { id: "band", name: "Franjas", path: "M-2 21H66V30H-2ZM-2 34H66V38H-2Z" },
  { id: "side", name: "Costados", path: "M-2 0H21V72H-2ZM43 0H66V72H43Z" },
  { id: "half", name: "Mitades", path: "M32 0H66V72H32Z" },
] as const;

export type LeotardCut = (typeof LEOTARD_CUTS)[number];
/** A group trains in a leotard or in a singlet; whoever trains it, in a tracksuit. */
export type LeotardShape = "leotard" | "singlet" | "tracksuit";

/** Garment outlines in the same 64 x 72 box. */
export const LEOTARD_SHAPES: Record<LeotardShape, string> = {
  leotard:
    "M23 5C25 14 39 14 41 5L50 9L63 33L54 38L47.5 26C46.5 35 45.5 42 47.5 50C42 53 37.5 58 35.5 67H28.5C26.5 58 22 53 16.5 50C18.5 42 17.5 35 16.5 26L10 38L1 33L14 9Z",
  singlet:
    "M21 5C22 17 42 17 43 5L50 6C48 15 49 22 51 27C49 38 48 44 49 52L50 67H36L32 57L28 67H14L15 52C16 44 15 38 13 27C15 22 16 15 14 6Z",
  tracksuit:
    "M24 4C27 9 37 9 40 4L50 8C55 10 57 14 58 19L63 47L53 50L48 28V67H16V28L11 50L1 47L6 19C7 14 9 10 14 8Z",
};

export interface Leotard {
  color: LeotardColor;
  cut: LeotardCut;
  shape: LeotardShape;
}

export interface GroupLook {
  id: string;
  /** `groups.color`: the base hex of a leotard colour, or anything an older screen stored. */
  color?: string | null;
  cut?: string | null;
  /**
   * The branch in the group's sport configuration (`artistic_male`...). Not
   * `groups.discipline`, which only says `artistica` for women and men alike.
   */
  variant?: string | null;
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}

/** First free item from `start`, wrapping round; the one at `start` when none is free. */
function pick<T>(items: readonly T[], start: number, free: (item: T) => boolean): T {
  for (let i = 0; i < items.length; i += 1) {
    const item = items[(start + i) % items.length] as T;
    if (free(item)) return item;
  }
  return items[start % items.length] as T;
}

/**
 * The leotard of every group of one academy. What is stored always wins; a
 * group without one is proposed a colour and a cut that are still free.
 *
 * It is a proposal: store it when the group is created. Adding an automatic
 * group at the end (creation order) leaves the others alone, but deleting one,
 * or choosing a colour that was only proposed to another, can move the rest.
 */
export function resolveLeotards(groups: readonly GroupLook[]): Map<string, Leotard> {
  const chosen = groups.map((group) => ({
    group,
    color: LEOTARD_COLORS.find((color) => color.base === group.color?.trim().toLowerCase()),
    cut: LEOTARD_CUTS.find((cut) => cut.id === group.cut),
  }));
  const colors = new Set<string>(chosen.flatMap(({ color }) => color?.id ?? []));
  const cuts = new Set<string>(chosen.flatMap(({ cut }) => cut?.id ?? []));
  const pairs = new Set<string>(chosen.flatMap(({ color, cut }) => (color && cut ? `${color.id}/${cut.id}` : [])));

  return new Map(
    chosen.map(({ group, ...choice }) => {
      const seed = hash(group.id);
      const color = choice.color ?? pick(LEOTARD_COLORS, seed, (item) => !colors.has(item.id));
      const cut =
        choice.cut ??
        pick(LEOTARD_CUTS, seed >>> 3, (item) =>
          cuts.size < LEOTARD_CUTS.length ? !cuts.has(item.id) : !pairs.has(`${color.id}/${item.id}`),
        );
      colors.add(color.id);
      cuts.add(cut.id);
      pairs.add(`${color.id}/${cut.id}`);
      return [group.id, { color, cut, shape: group.variant === "artistic_male" ? "singlet" : "leotard" }];
    }),
  );
}

const PARTICLE = /^(de|del|la|las|lo|los|el|y|i|da|do|dos)$/i;

/** The words of a name, with each particle joined to the word it goes with: "del Mar". */
function nameParts(name: string): string[] {
  const parts: string[] = [];
  let open = false;
  for (const word of name.trim().split(/\s+/).filter(Boolean)) {
    if (open) parts[parts.length - 1] += ` ${word}`;
    else parts.push(word);
    open = PARTICLE.test(word);
  }
  return parts;
}

export function initials(name: string): string {
  return nameParts(name)
    .slice(0, 2)
    .map((part) => [...part.split(" ").pop()!][0])
    .join("")
    .toUpperCase();
}

/**
 * What to write under each leotard: the first name and, only when two people
 * share it, the next part of the name, or all of it if that is not enough.
 */
export function shortNames(people: readonly { id: string; name: string }[]): Map<string, string> {
  const options = people.map(({ name }) => {
    const parts = nameParts(name);
    const first = (count: number) => parts.slice(0, count).join(" ");
    return [first(1), first(2), first(parts.length)] as const;
  });
  return new Map(
    people.map(({ id }, index) => {
      const own = options[index]!;
      const alone = own.find(
        (text, step) => !options.some((other, i) => i !== index && other[step]?.toLowerCase() === text.toLowerCase()),
      );
      return [id, alone ?? own[2]];
    }),
  );
}
