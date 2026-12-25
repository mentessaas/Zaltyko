import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";
import { type CoachLook, FIRST_COACH_LOOK, firstLook, type GymnastLook, readCoachLook, readLook } from "@/lib/gymnast-avatar/look";

/** Whoever was made on the public page, in this browser and nowhere else. */
const KEPT = "zaltyko:mi-gimnasta";
export const FIRST_LEOTARD: Leotard = { color: LEOTARD_COLORS[6], cut: LEOTARD_CUTS[1], shape: "leotard" };

const SHAPES: Leotard["shape"][] = ["leotard", "singlet", "tracksuit"];
export interface Made { look: GymnastLook; coach: CoachLook; leotard: Leotard }
export const FIRST_MADE: Made = { look: firstLook("leotard"), coach: FIRST_COACH_LOOK, leotard: FIRST_LEOTARD };

export function readKept(): Made | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Record<string, unknown> | null;
    const look = readLook(kept?.look);
    if (!look) return null;
    return {
      look,
      coach: readCoachLook(kept?.coach) ?? FIRST_COACH_LOOK,
      leotard: {
        ...FIRST_LEOTARD,
        color: LEOTARD_COLORS.find(({ id }) => id === kept?.color) ?? FIRST_LEOTARD.color,
        cut: LEOTARD_CUTS.find(({ id }) => id === kept?.cut) ?? FIRST_LEOTARD.cut,
        shape: SHAPES.find((shape) => shape === kept?.shape) ?? "leotard",
      },
    };
  } catch {
    return null;
  }
}

export function keep({ look, coach, leotard: { color, cut, shape } }: Made) {
  try {
    localStorage.setItem(KEPT, JSON.stringify({ look, ...(coach === FIRST_COACH_LOOK ? {} : { coach }), color: color.id, cut: cut.id, shape }));
  } catch {
    // A private window keeps nothing: she can go on.
  }
}

export function forgetKept() {
  try {
    localStorage.removeItem(KEPT);
  } catch {
    // There was nothing kept.
  }
}
