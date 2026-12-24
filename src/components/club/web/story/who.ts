import type { Leotard } from "@/lib/club-ui/design";

import type { ClipName, Turn } from "./gymnast-types";

/** The gymnasts of the public pages. A lighter skin is lost on these walls: she has to be seen at a glance. */
export const TAN = { skin: "#b97a55", hair: "#1d1220" };
const DARK = { skin: "#8a573c", hair: "#150d16" };
/** Who wears each colour, always the same one: her still pictures are made with it. */
const whoOf = ({ color }: Leotard) => (["frambuesa", "granate", "mandarina"].includes(color.id) ? DARK : TAN);

export interface Who {
  clip: ClipName;
  look: Leotard;
}

export const turnOf = ({ clip, look }: Who, who = whoOf(look)): Turn => ({
  clip,
  base: look.color.base,
  light: look.color.light,
  cut: look.cut.id,
  ...who,
});

/** Each one is in public/gimnasta: she, still, in the middle of her element. */
export const stillOf = ({ clip, look }: Who) => `/gimnasta/${clip}-${look.color.id}-quieta.webp`;
