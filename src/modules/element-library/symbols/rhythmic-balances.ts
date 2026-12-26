import type { SymbolStroke } from "./rhythmic-jumps";

/**
 * The balances, in the same hand as the jumps (ADR-0029 §13). They all stand on a T: the floor
 * is the foot of the stem. A small ring is the head, and says where the trunk goes: it is ink
 * and not raspberry, because it is not a turn.
 */
const line = (...p: number[]) => `M${p[0]} ${p[1]}L${p.slice(2).join(" ")}`;
const body = (...p: number[]): SymbolStroke => ["body", line(...p)];
const mark = (path: string): SymbolStroke => ["mark", path];
const ring = (path: string): SymbolStroke => ["ring", path];
/** The bar from one side to the other at height y, and the stem under it. */
const tee = (from: number, to: number, stem: number, y = 13): SymbolStroke => ["body", `${line(from, y, to, y)}${line(stem, y, stem, 58)}`];
const head = (x: number, y: number, r = 5.5): SymbolStroke => ["body", `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`];
const side = (x: number, y: number): SymbolStroke => mark(`M${x} ${y}c5 2.5 7.5 8 6.5 14`);
/** The hand that helps crosses the leg. */
const help = (x1: number, y1: number, x2: number, y2: number): SymbolStroke => mark(line(x1, y1, x2, y2));
const squat = (x: number, y: number) => body(x, y, x + 14, y + 11, x - 2, y + 26);
const chest: SymbolStroke = ["body", "M41 6L24 40C18 54 28 61 36 57C45 52 45 41 37 36"];

export const RHYTHMIC_BALANCE_SYMBOLS: Readonly<Record<string, readonly SymbolStroke[]>> = {
  rgb_passe: [tee(8, 54, 30, 11), body(30, 29, 48, 29, 30, 42)],
  rgb_leg_front_bent: [tee(8, 56, 22), ["body", "M22 34h14c7 0 9.5 4.5 9.5 11"]],
  rgb_leg_front: [tee(8, 56, 22), body(22, 34, 44, 34)],
  rgb_leg_front_trunk_back: [tee(18, 58, 34, 16), head(12, 16)],
  rgb_front_split_help: [tee(6, 46, 26, 16), body(26, 38, 53, 12), help(43, 10, 54, 21)],
  rgb_front_split: [tee(6, 46, 26, 16), body(26, 38, 55, 10)],
  rgb_front_split_trunk_back_help: [tee(14, 57, 38), body(15, 35, 38, 35), head(9.5, 35), help(48, 6, 48, 20)],
  rgb_front_split_trunk_back: [tee(14, 57, 38), body(15, 35, 38, 35), head(9.5, 35)],
  rgb_front_split_trunk_low: [tee(14, 57, 38), ["body", "M38 22C26 22 20 32 19 43"], head(17, 49)],
  rgb_leg_side: [tee(6, 45, 20, 15), body(20, 35, 36, 35), side(52, 8)],
  rgb_leg_side_trunk_side: [tee(6, 38, 23, 20), head(44, 20), side(53, 9)],
  rgb_side_split_help: [tee(6, 45, 24, 18), body(24, 43, 44, 23), help(34, 24, 43, 33), side(51, 9)],
  rgb_side_split: [tee(6, 44, 24, 22), body(24, 44, 50, 18), side(53, 5)],
  rgb_side_split_trunk_side_help: [tee(6, 45, 22, 16), body(22, 37, 37, 37), head(43, 37), help(37, 9, 37, 23), side(53, 9)],
  rgb_side_split_trunk_side: [tee(6, 45, 22, 14), body(22, 37, 42, 37), head(48, 37), mark(line(54, 11, 54, 25))],
  rgb_arabesque: [tee(16, 58, 40), body(8, 33, 40, 33)],
  rgb_arabesque_trunk_front: [tee(6, 44, 26, 16), head(50, 16)],
  rgb_arabesque_backbend: [tee(14, 57, 38), body(7, 36, 38, 36), ring("M20 30.5C21 24.5 28 21 38 21")],
  rgb_back_split_help: [tee(25, 58, 40, 14), body(40, 40, 9, 13), help(10.7, 21.7, 17.9, 13.4)],
  rgb_foot_high_back: [tee(24, 58, 40, 14), body(40, 40, 8, 12)],
  rgb_back_split_trunk_front_help: [tee(6, 50, 26, 14), body(26, 37, 45, 37), head(51, 37), help(41, 7, 41, 21)],
  rgb_back_split_trunk_front: [tee(6, 50, 26, 14), body(26, 37, 45, 37), head(51, 37)],
  rgb_attitude: [tee(24, 58, 42), body(20, 20, 9, 38, 42, 38)],
  rgb_ring_help: [tee(20, 58, 40, 14), ring("M20 14V34H40"), help(6, 17, 31, 25)],
  rgb_ring_or_attitude_backbend: [tee(12, 58, 38, 14), ring("M12 14V37H38")],
  rgb_cossack: [body(10, 8, 50, 8), body(30, 8, 30, 32), body(30, 32, 56, 32), squat(30, 32)],
  rgb_cossack_high_help: [body(8, 10, 42, 10), body(25, 10, 25, 33), body(25, 33, 58, 10), help(49.6, 9.2, 55.8, 18.2), squat(25, 33)],
  rgb_cossack_high: [body(6, 10, 44, 10), body(25, 10, 25, 33), body(25, 33, 58, 10), squat(25, 33)],
  rgb_prone_trunk_up: [["body", "M6 45H43C60 45 59 20 42 21C36 21.5 32 25 31 30"]],
  rgb_kabaeva_help: [chest, help(23, 16, 43, 26)],
  rgb_kabaeva: [chest],
  rgb_prone_to_chest: [["body", "M5 54H36C50 53 55 38 47 29"], ["body", "M20 44C27 33 43 33 50 43.5"], ["body", "M45 8C34 20 31 38 35 54"]],
  rgb_kneeling_to_standing: [["body", "M29 9C56 20 56 45 20 58"], mark(`${line(20, 58, 20, 8)}M12 17L20 8L28 17`)],
  rgb_fouette_horizontal: [tee(8, 56, 32, 10), body(21, 27, 43, 27), body(21, 37, 43, 37)],
  rgb_fouette_high: [body(10, 10, 54, 10), tee(10, 54, 32, 20)],
  rgb_utyascheva: [body(4, 56, 60, 56), body(25, 56, 25, 13), body(25, 39, 7, 17), help(6, 29, 17, 20), body(51, 56, 51, 13), ["body", "M51 25C44 25 40 29 39 34"], head(38, 39.5)],
};
