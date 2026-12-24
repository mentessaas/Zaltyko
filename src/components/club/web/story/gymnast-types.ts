import type { LEOTARD_CUTS } from "@/lib/club-ui/design";

/* What the page knows of her without bringing the 3D library. */

export type LeotardCutId = (typeof LEOTARD_CUTS)[number]["id"];
export type ClipName = "pirueta" | "rueda" | "mortal";

/** Who is on the floor: the element, her leotard and herself. */
export interface Turn {
  clip: ClipName;
  base: string;
  light: string;
  cut: LeotardCutId;
  skin: string;
  hair: string;
}

/** The one who comes: only seen under a line that crosses the picture, from side to side, in its own pixels. */
export interface Coming {
  turn: Turn;
  at: number;
  yaw: number;
  line: readonly [left: number, right: number];
}

export interface Gymnast {
  /** `at` goes from 0 to 1 along the element; `yaw`, in degrees, turns her around. */
  draw(turn: Turn, at: number, yaw: number, coming?: Coming): void;
  dispose(): void;
}

/** Room around the picture, so that nothing is cut when somebody turns her. */
export const BLEED = 0.18;
/** The moment of the still pictures, in the middle of each element. A page begins there. */
export const OPENING: Record<ClipName, number> = { pirueta: 35 / 84, rueda: 28 / 55, mortal: 42 / 89 };
