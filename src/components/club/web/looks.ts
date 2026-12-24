import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";

import type { ClipName } from "./story/gymnast-types";

type ColorId = (typeof LEOTARD_COLORS)[number]["id"];
type CutId = (typeof LEOTARD_CUTS)[number]["id"];

export const webLook = (color: ColorId, cut: CutId): Leotard => ({
  color: LEOTARD_COLORS.find(({ id }) => id === color)!,
  cut: LEOTARD_CUTS.find(({ id }) => id === cut)!,
  shape: "leotard",
});

/** Each public page has its own leotard, as each group of a club. By the id of its title. */
const PAGE_LOOKS: Record<string, Leotard> = {
  "features-title": webLook("cielo", "band"),
  "pricing-title": webLook("esmeralda", "diag"),
  "help-title": webLook("turquesa", "wave"),
  "help-article-title": webLook("turquesa", "wave"),
  "contact-title": webLook("mandarina", "sun"),
  "kit-title": webLook("mandarina", "sun"),
  "faq-page-title": webLook("frambuesa", "v"),
  "gimnasia-artistica": webLook("frambuesa", "v"),
  "gimnasia-ritmica": webLook("violeta", "wave"),
  espana: webLook("granate", "gems"),
  mexico: webLook("esmeralda", "diag"),
  "pasar-de-excel": webLook("mandarina", "side"),
};

export const pageLook = (id: string): Leotard => PAGE_LOOKS[id] ?? webLook("violeta", "wave");

/** The element of each colour on the pages that are not a story: there is a still picture of these. */
const PAGE_CLIPS: Partial<Record<ColorId, ClipName>> = {
  esmeralda: "mortal",
  granate: "mortal",
  mandarina: "rueda",
  turquesa: "rueda",
};

export const pageClip = ({ color }: Leotard): ClipName => PAGE_CLIPS[color.id] ?? "pirueta";
