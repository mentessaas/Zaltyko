import type { SymbolStroke } from "./rhythmic-jumps";

/**
 * The rotations, in the same hand as the jumps and the balances (ADR-0029 §13). They stand on
 * their turn: an open ring at the foot is a whole turn and a bowl, half a turn. The head is
 * a full dot, and says where the trunk goes.
 */
const line = (...p: number[]) => `M${p[0]} ${p[1]}L${p.slice(2).join(" ")}`;
const body = (...p: number[]): SymbolStroke => ["body", line(...p)];
const ring = (path: string): SymbolStroke => ["ring", path];
const mark = (path: string): SymbolStroke => ["mark", path];
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const whole = (x: number, y = 51.5, r = 7.5): SymbolStroke => ["turn", circle(x, y, r)];
const half = (x: number): SymbolStroke => ["turn", `M${x - 11.5} 48.5a11.5 10.5 0 0 0 23 0`];
/** The stem on its whole turn, or over its half turn. */
const pivot = (x: number, top = 5): SymbolStroke[] => [body(x, top, x, 44), whole(x)];
const halfPivot = (x: number): SymbolStroke[] => [body(x, 5, x, 49.5), half(x)];
/** So small that its stroke fills it. */
const head = (x: number, y: number): SymbolStroke => ["body", circle(x, y, 2.2)];
const side = (x: number, y: number): SymbolStroke => mark(`M${x} ${y}c5 2.5 7.5 8 6.5 14`);
/** The hand that helps crosses the leg. */
const help = (x1: number, y1: number, x2: number, y2: number): SymbolStroke => mark(line(x1, y1, x2, y2));

export const RHYTHMIC_ROTATION_SYMBOLS: Readonly<Record<string, readonly SymbolStroke[]>> = {
  rgr_passe: [...pivot(23), body(23, 26, 43, 26, 23, 43)],
  rgr_spiral: [["body", "M45 9C39 2 25 4 23 14C21.5 23 29 31.5 37 31.5C43 31.5 48 28.5 47 25.5C45.5 21.5 37 21 31 22.5C23.5 24.5 19.5 29 20 34.5C20.5 39.5 22.5 43 25.5 46"], whole(30, 52, 7)],
  rgr_leg_front_bent: [...pivot(20), body(20, 27, 38, 27, 51, 37.5)],
  rgr_leg_front: [...pivot(22), body(22, 27, 45, 27)],
  rgr_front_split_help: [...pivot(22), body(22, 28, 45, 7), help(34.8, 6.8, 44.2, 17.2)],
  rgr_front_split: [...pivot(22), body(22, 43.5, 47, 6)],
  rgr_elkatib: [...halfPivot(37), ["body", "M19 21.5H25C32 21.5 37 24 37 30"], head(17, 21.5)],
  rgr_leg_side: [...pivot(20), body(20, 28, 44, 28), side(37, 5)],
  rgr_leg_side_trunk_side: [body(5, 19, 42, 19), body(23, 19, 23, 41), whole(23, 48.5, 7), head(44, 19), side(52, 9)],
  rgr_side_split_help: [...pivot(17), body(17, 28, 40, 7), help(30, 6.8, 39.4, 17.2), side(49, 9)],
  rgr_side_split: [...pivot(18), body(18, 28, 39, 7), side(48, 13)],
  rgr_side_split_trunk_side_help: [...halfPivot(21), body(21, 28, 45, 28), head(48, 28), help(12.5, 13.5, 29.5, 17.5), side(41, 4)],
  rgr_side_split_trunk_side: [...halfPivot(21), body(21, 28, 45, 28), head(48, 28), side(41, 4)],
  rgr_arabesque: [...pivot(42), body(17, 27, 42, 27)],
  rgr_arabesque_trunk_front: [body(5, 17, 50, 17), body(27, 17, 27, 41), whole(27, 48.5, 7), head(54, 17)],
  rgr_arabesque_backbend: [body(5, 25, 45, 25, 45, 44), whole(45), ring("M19 25C19 7.5 45 7.5 45 25")],
  rgr_back_split_help: [...pivot(42), body(42, 28, 19, 7), help(19.8, 17.2, 29.2, 6.8)],
  rgr_foot_high_back: [...pivot(42), body(42, 43.5, 17, 6)],
  rgr_back_split_trunk_front_help: [...pivot(22), body(22, 24, 44, 24), head(47, 24), help(13.5, 9, 30.5, 15)],
  rgr_back_split_trunk_front: [...pivot(22), body(22, 24, 44, 24), head(47, 24)],
  rgr_attitude: [...pivot(42), body(42, 27, 26, 27, 19, 11)],
  rgr_ring_or_attitude_backbend: [...pivot(42), ring("M42 5L19 22L42 29.5")],
  rgr_ring_help: [...pivot(42, 8), ring("M42 8L19 24.5L42 32"), help(25.5, 5, 34.5, 19.5)],
  rgr_kabaeva_or_kramarenko: [...halfPivot(35), ["body", "M35 12C25 12 20.5 20 20 33"]],
  rgr_cossack: [body(31, 5, 10, 32, 56, 32), body(18.5, 21, 38, 21, 23.5, 44), whole(19.5)],
  rgr_fouette_passe: [...pivot(30), body(17, 26, 49, 26, 30, 43)],
  rgr_fouette_straight: [...pivot(30), body(14, 27, 50, 27)],
  rgr_illusion_back: [body(34, 17, 34, 57), ["turn", "M34 58C46 54 52 42 52 30C52 14 44 5.5 35 5.5C24 5.5 20 16 19.5 48M11.5 39.5L19.5 48.5L28 40"]],
  rgr_ralenkova: [body(5, 25, 59, 49, 18, 49), body(37, 39, 59, 35), whole(23, 23.5, 6.5)],
  rgr_stomach_ring: [["body", "M5 31L43 47.5C51 51 59 45 57.5 38.5C56 32 47 30 40 34.5"], whole(48.5, 21.5, 7.5)],
  rgr_ashram_or_kanaeva: [body(5, 35, 59, 35), whole(31, 19.5, 8), ["turn", "M38 35C37 45 26 50 16 42.5"]],
  rgr_split_roll_front: [body(5, 32, 59, 32), whole(40, 32, 9.5)],
  rgr_split_roll_back: [body(5, 43, 59, 21), body(26, 34.5, 53, 34.5), whole(34, 33, 11)],
};
