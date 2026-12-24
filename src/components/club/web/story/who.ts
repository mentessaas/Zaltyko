import type { Leotard } from "@/lib/club-ui/design";

import type { ClipName, Turn } from "./gymnast-types";

/** The three gymnasts of the public pages. */
export const PALE = { skin: "#f4cdb4", hair: "#3b2030" };
export const TAN = { skin: "#b97a55", hair: "#1d1220" };
export const DARK = { skin: "#8a573c", hair: "#150d16" };

export interface Who {
  clip: ClipName;
  look: Leotard;
  who: { skin: string; hair: string };
}

export const turnOf = ({ clip, look, who }: Who): Turn => ({
  clip,
  base: look.color.base,
  light: look.color.light,
  cut: look.cut.id,
  ...who,
});

/** Each one is in public/gimnasta: she, still, in the middle of her element. */
export const stillOf = ({ clip, look }: Pick<Who, "clip" | "look">) => `/gimnasta/${clip}-${look.color.id}-quieta.webp`;
