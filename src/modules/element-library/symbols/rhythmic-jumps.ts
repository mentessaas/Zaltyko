/**
 * The notation coaches and judges write for each jump, drawn by Zaltyko (ADR-0029 §13).
 * Nothing here comes from a file of the FIG: each symbol is put together from a few strokes
 * of our own, in a square of 64, and the colour tells what the stroke means.
 */
export type SymbolStroke = readonly [role: "body" | "turn" | "ring" | "mark", path: string];

const line = (...p: number[]) => `M${p[0]} ${p[1]}L${p.slice(2).join(" ")}`;
const body = (...p: number[]): SymbolStroke => ["body", line(...p)];
const mark = (path: string): SymbolStroke => ["mark", path];
/** Half a turn: a bowl whose bottom is at y. One turn: a ring of the same width, resting on y. */
const half = (x: number, y: number, r = 9): SymbolStroke => ["turn", `M${x - r} ${y - r}a${r} ${r} 0 0 0 ${2 * r} 0`];
const full = (x: number, y: number, r = 8): SymbolStroke => ["turn", `M${x - r} ${y - r}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`];
/** A quarter of a turn stands on the leg. */
const quarter = (x: number): SymbolStroke => ["turn", line(x, 30, x, 13)];
/** The foot or the head that closes the circle, over a leg at height y. */
const arch = (x: number, y: number, w = 19, h = 14): SymbolStroke => ["ring", `M${x} ${y - h * 0.55}C${x + w * 0.2} ${y - h * 1.35} ${x + w} ${y - h * 1.3} ${x + w} ${y}`];
/** The same circle when there is also a whole turn: it closes on top of it. */
const hook = (x: number, y: number, r = 8): SymbolStroke => ["ring", `M${x - r * 2.25} ${y - r}C${x - r * 2.1} ${y - r * 2.3} ${x - r * 1.2} ${y - r * 2.8} ${x - r * 0.25} ${y - r * 2.05}`];
const side = (x: number, y: number): SymbolStroke => mark(`M${x} ${y}c5 2.5 7.5 8 6.5 14`);
const two = (x: number, y: number): SymbolStroke => mark(`M${x} ${y + 3.6}c.4-5 8.6-5 8.6 0c0 3.6-8.6 6-8.6 10.4h9`);
const three = (x: number, y: number): SymbolStroke => mark(`M${x} ${y + 1.8}c2.6-3 8-2.2 8 1.5c0 2.5-2.6 3.5-4.6 3.5c2.8 0 5.2 1 5.2 3.7c0 4.5-6.6 4.6-8.9 1.3`);
const arrowLeft = (x: number, y: number): SymbolStroke => mark(`${line(x + 24, y, x, y)}M${x + 7} ${y - 6}L${x} ${y}L${x + 7} ${y + 6}`);
const arrowUp = (x: number, y: number): SymbolStroke => mark(`${line(x, y + 17, x, y)}M${x - 7} ${y + 7}L${x} ${y}L${x + 7} ${y + 7}`);
/** Which leg lands: the arrow that goes both ways. */
const change = (x: number, y: number): SymbolStroke => mark(`M${x} ${y + 25}c13-.5 21-9 23-24M${x + 7.5} ${y + 18}L${x} ${y + 25}l8.5 5.5M${x + 15.5} ${y + 7}L${x + 23} ${y}l6 8`);

const cossack = (x = 34, y = 18) => body(x, y + 36, x, y, x - 22, y + 21, x + 16, y + 21);
const legUp = body(26, 46, 47, 17);
const help = mark(line(38, 19.3, 47.7, 26.3));
const highCossack = cossack(26, 25);
/** To the side and without a hand, the thigh ends at the trunk. */
const sideCossack = body(26, 61, 26, 25, 4, 46, 26, 46);
const passe = (x: number, y: number) => body(x, y, x + 20, y, x, y + 13);
const legFront = body(20, 56, 20, 32, 52, 32);
const legBack = body(44, 56, 44, 32, 12, 32);
const ringShape = (path: string): SymbolStroke => ["ring", path];
const zed = (y: number, h: number) => body(10, y, 54, y, 10, y + h, 54, y + h);
const bent = (y: number, h: number) => body(56, y, 10, y, 42, y + h, 10, y + h);
const stag = (y: number) => body(7, y, 54, y, 39, y + 20);
const switchStag = (y: number, h: number) => body(10, y, 54, y, 10, y + h, 54, y + h, 40, y + h + 15);
const fouette = (x: number, y = 8, b = 57, r = 11): readonly SymbolStroke[] => [body(x, y, x, b), half(x + r, y + r, r)];

export const RHYTHMIC_JUMP_SYMBOLS: Readonly<Record<string, readonly SymbolStroke[]>> = {
  rgj_tuck_360: [body(35.5, 21, 26, 47, 42, 33, 28, 60), full(38, 20, 7.5)],
  rgj_cat_360: [body(30, 18, 19, 41, 35, 27, 28, 60), body(34, 43, 46, 43, 46, 60), full(24, 19, 7.5)],
  rgj_vertical_360: [body(32, 22, 32, 58), full(32, 22, 8.5)],
  rgj_vertical_720: [body(25, 22, 25, 58), full(25, 22, 8.5), two(40, 43)],
  rgj_passe_360: [body(26, 20, 26, 58), passe(26, 33), full(26, 20)],
  rgj_passe_720: [body(26, 17, 26, 40), passe(26, 24), full(26, 17, 7), two(22, 47)],
  rgj_leg_front_180: [legFront, half(20, 22)],
  rgj_leg_front_360: [legFront, full(20, 24)],
  rgj_leg_side_180: [legFront, half(20, 22), mark(line(51, 12, 51, 23))],
  rgj_leg_side_360: [legFront, full(20, 24), mark(line(51, 12, 51, 23))],
  rgj_leg_back_180: [legBack, half(42, 22)],
  rgj_leg_back_360: [legBack, full(42, 24)],
  rgj_attitude_180: [body(40, 58, 40, 21), body(40, 38, 26, 38, 12, 24), half(40, 21, 10)],
  rgj_attitude_360: [body(40, 60, 40, 29), body(40, 44, 26, 44, 13, 31), full(40, 21)],
  rgj_cabriole_front: [body(20, 8, 20, 56), body(32, 32, 32, 56), body(43, 32, 43, 56)],
  rgj_cabriole_side: [body(18, 8, 18, 56), body(31, 34, 31, 56), body(43, 34, 43, 56), mark("M30 18c8 0 13 4 14 10")],
  rgj_cabriole_back: [body(20, 6, 20, 46), body(32, 26, 32, 46), body(43, 26, 43, 46), arrowLeft(20, 55)],
  rgj_scissors_front: [body(52, 14, 12, 32, 52, 50)],
  rgj_scissors_back: [body(12, 14, 52, 32, 12, 50)],
  rgj_scissors_back_ring: [body(12, 14, 52, 32, 12, 50), ringShape("M28 21.5C14 23 14 41 28 42.5")],
  rgj_pike: [body(48, 31, 40, 17, 9, 47, 55, 46)],
  rgj_cossack_front: [cossack(38, 14)],
  rgj_cossack_front_180: [cossack(36, 22), half(36, 22, 10)],
  rgj_cossack_high_front_help: [highCossack, legUp, help],
  rgj_cossack_high_front_help_180: [highCossack, legUp, help, half(25, 25, 7)],
  rgj_cossack_high_front: [highCossack, legUp],
  rgj_cossack_high_front_180: [highCossack, legUp, half(25, 25, 7)],
  rgj_cossack_high_side_help: [highCossack, legUp, help, side(51, 9)],
  rgj_cossack_high_side_help_180: [highCossack, legUp, help, side(51, 9), half(25, 25, 7)],
  rgj_zhukova_360: [highCossack, legUp, help, side(51, 9), full(24, 25, 7)],
  rgj_cossack_high_side: [sideCossack, legUp, side(51, 9)],
  rgj_cossack_high_side_180: [sideCossack, body(26, 61, 46, 32), side(50, 23), half(26, 25, 7.5)],
  rgj_ring_one_leg: [ringShape("M38 9L10 54L30 42L48 53C60 40 58 18 38 9Z")],
  rgj_ring_two_legs_kabaeva: [ringShape("M38 9L10 54L30 42L48 53C60 40 58 18 38 9Z"), two(35, 22)],
  rgj_split: [body(7, 32, 57, 32)],
  rgj_zaripova: [body(9, 36, 57, 13), ringShape(line(9, 36, 18, 11)), arrowUp(24, 42)],
  rgj_split_ring_or_backbend: [body(7, 40, 57, 40), arch(20, 40)],
  rgj_split_x2: [two(5, 25), body(24, 32, 59, 32)],
  rgj_split_x3: [three(5, 25), body(24, 32, 59, 32)],
  rgj_switch_split: [zed(19, 26)],
  rgj_switch_split_ring_or_backbend: [zed(30, 24), arch(11, 30, 21, 17)],
  rgj_switch_split_bent: [bent(19, 26)],
  rgj_switch_split_bent_ring_or_backbend: [bent(30, 24), arch(11, 30, 21, 17)],
  rgj_side_split: [body(5, 35, 46, 35), side(51, 27)],
  rgj_side_split_180: [body(5, 38, 46, 38), half(26, 38, 11), side(51, 30)],
  rgj_switch_side_split_bent: [body(46, 30, 6, 30, 34, 54, 6, 54), quarter(27), side(51, 20)],
  rgj_switch_side_split: [body(6, 30, 46, 30, 6, 54, 46, 54), quarter(26), side(51, 20)],
  rgj_stag: [stag(22)],
  rgj_stag_ring_or_backbend: [stag(34), arch(16, 34, 20, 16)],
  rgj_stag_180: [stag(32), half(27, 32, 11)],
  rgj_stag_180_ring_or_backbend: [stag(39), arch(12, 39, 20, 16), half(45, 24, 9.5)],
  rgj_switch_stag: [switchStag(13, 23)],
  rgj_switch_stag_ring_or_backbend: [switchStag(25, 19), arch(17, 25, 23, 17)],
  rgj_fouette: fouette(20),
  rgj_fouette_ring_or_backbend: [...fouette(7, 8, 57, 8.5), ringShape("M39 13L17 51L34.5 41L49 50C59 39 57 20 39 13Z")],
  rgj_fouette_cabriole: [...fouette(16, 5, 44, 10), body(28, 26, 28, 44), body(39, 26, 39, 44), arrowLeft(16, 55)],
  rgj_fouette_stag: [...fouette(35), body(35, 31, 14, 30, 35, 57)],
  rgj_fouette_stag_ring_or_backbend: [...fouette(26), body(26, 31, 6, 30, 26, 57), ringShape(line(26, 57, 58, 33))],
  rgj_entrelace: [...fouette(13), change(26, 30)],
  rgj_entrelace_ring_or_backbend: [...fouette(9, 5, 58, 10), ringShape(line(9, 27, 30, 27, 9, 43)), change(26, 31)],
  rgj_turning_stag: [stag(33), full(28, 33, 9)],
  rgj_turning_stag_ring_or_backbend: [stag(35), full(33, 35, 8.5), hook(33, 35, 8.5)],
  rgj_turning_switch_stag: [switchStag(24, 19), full(30, 24, 9)],
  rgj_turning_switch_stag_ring_or_backbend: [switchStag(26, 18), full(33, 26, 8), hook(33, 26, 8)],
  rgj_turning_split: [body(7, 42, 57, 42), full(32, 42, 10)],
  rgj_agiurgiuculese: [body(9, 38, 58, 16), ringShape(line(9, 38, 16, 12)), full(34, 26, 8), arrowUp(24, 43)],
  rgj_turning_split_ring_or_backbend: [body(7, 42, 57, 42), full(34, 42, 9.5), hook(34, 42, 9.5)],
  rgj_turning_switch_split: [zed(30, 24), full(32, 30, 9)],
  rgj_turning_switch_split_ring_or_backbend: [zed(31, 24), full(34, 31, 9), hook(34, 31, 9)],
  rgj_butterfly: [body(12, 14, 12, 50, 52, 14, 52, 50, 12, 14)],
};
