import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";
import { type GymnastLook, readLook } from "@/lib/gymnast-avatar/look";

/** The gymnast made on the public page, in this browser and nowhere else. */
const KEPT = "zaltyko:mi-gimnasta";
export const FIRST_LEOTARD: Leotard = { color: LEOTARD_COLORS[6], cut: LEOTARD_CUTS[1], shape: "leotard" };

export function readKept(): { look: GymnastLook; leotard: Leotard } | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Record<string, unknown> | null;
    const look = readLook(kept?.look);
    if (!look) return null;
    return {
      look,
      leotard: {
        ...FIRST_LEOTARD,
        color: LEOTARD_COLORS.find(({ id }) => id === kept?.color) ?? FIRST_LEOTARD.color,
        cut: LEOTARD_CUTS.find(({ id }) => id === kept?.cut) ?? FIRST_LEOTARD.cut,
      },
    };
  } catch {
    return null;
  }
}

export function keep(look: GymnastLook, { color, cut }: Leotard) {
  try {
    localStorage.setItem(KEPT, JSON.stringify({ look, color: color.id, cut: cut.id }));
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
