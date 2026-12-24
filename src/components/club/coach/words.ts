import type { Leotard } from "@/lib/club-ui/design";
import {
  blockKindLabels,
  planApparatusLabels,
  planDisciplineLabels,
  type BlockKind,
  type PlanApparatus,
  type PlanDiscipline,
} from "@/modules/session-plans/domain/session-plan";

import { webLook } from "../web/looks";

/** A plan wears the leotard of its first apparatus, so she finds it without reading. */
const LOOKS: Record<PlanApparatus, Leotard> = {
  vault: webLook("mandarina", "sun"),
  uneven_bars: webLook("frambuesa", "v"),
  beam: webLook("turquesa", "wave"),
  floor: webLook("cielo", "band"),
  pommel_horse: webLook("granate", "gems"),
  rings: webLook("violeta", "half"),
  parallel_bars: webLook("esmeralda", "diag"),
  high_bar: webLook("noche", "side"),
  freehand: webLook("frambuesa", "wave"),
  rope: webLook("mandarina", "wave"),
  hoop: webLook("esmeralda", "wave"),
  ball: webLook("cielo", "wave"),
  clubs: webLook("granate", "wave"),
  ribbon: webLook("violeta", "wave"),
};
const PLAIN = webLook("violeta", "wave");

export const planLook = (apparatus: readonly string[]): Leotard => LOOKS[apparatus[0] as PlanApparatus] ?? PLAIN;

/** In whole words: she reads it standing in the gym. */
export const disciplineWords: Record<PlanDiscipline, string> = {
  gaf: "Artística femenina",
  gam: "Artística masculina",
  gr: "Rítmica",
};

export const disciplineLook: Record<PlanDiscipline, Leotard> = {
  gaf: webLook("frambuesa", "v"),
  gam: { ...webLook("cielo", "band"), shape: "singlet" },
  gr: webLook("violeta", "wave"),
};

export const apparatusWord = (apparatus: string | null | undefined): string =>
  apparatus ? (planApparatusLabels[apparatus as PlanApparatus] ?? "") : "";
export const kindWord = (kind: BlockKind): string => blockKindLabels[kind];
export const shortDiscipline = (discipline: PlanDiscipline): string => planDisciplineLabels[discipline];

/** "3 partes, 75 minutos". */
export function planSize(blocks: number, minutes: number | null): string {
  const parts = blocks === 1 ? "1 parte" : `${blocks} partes`;
  return minutes ? `${parts}, ${minutes} minutos` : parts;
}
