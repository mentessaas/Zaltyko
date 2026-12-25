import type { Leotard } from "@/lib/club-ui/design";
import type { EntryKind } from "@/modules/coach-account/domain/coach-profile";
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

/** What each part of her profile is called and asks. Each one has its colour, as each group of a club. */
export const ENTRY_WORDS: Record<
  EntryKind,
  {
    title: string;
    /** On her curriculum, which somebody else reads. */
    onPaper: string;
    empty: string;
    add: string;
    change: string;
    what: string;
    whatExample: string;
    where: string;
    whereExample: string;
    look: Leotard;
  }
> = {
  job: {
    title: "Dónde has entrenado",
    onPaper: "Experiencia",
    empty: "Clubes, escuelas y colegios, también los que no usan Zaltyko.",
    add: "Añadir un trabajo",
    change: "Cambiar el trabajo",
    what: "Qué hacías",
    whatExample: "Por ejemplo, Entrenadora de base",
    where: "En qué club o escuela",
    whereExample: "Por ejemplo, Club Rítmica Alameda",
    look: webLook("violeta", "wave"),
  },
  qualification: {
    title: "Titulaciones",
    onPaper: "Titulaciones",
    empty: "La de técnico deportivo, la de tu federación, la de la universidad.",
    add: "Añadir una titulación",
    change: "Cambiar la titulación",
    what: "Qué titulación tienes",
    whatExample: "Por ejemplo, Técnico deportivo, nivel 1",
    where: "Quién te la dio",
    whereExample: "Por ejemplo, Federación Andaluza de Gimnasia",
    look: webLook("esmeralda", "diag"),
  },
  course: {
    title: "Cursos",
    onPaper: "Cursos",
    empty: "Lo que has ido aprendiendo después: jueceo, primeros auxilios, un aparato nuevo.",
    add: "Añadir un curso",
    change: "Cambiar el curso",
    what: "De qué era el curso",
    whatExample: "Por ejemplo, Iniciación al jueceo",
    where: "Quién lo daba",
    whereExample: "Por ejemplo, Real Federación Española de Gimnasia",
    look: webLook("cielo", "band"),
  },
  event: {
    title: "Competiciones y eventos",
    onPaper: "Competiciones y eventos",
    empty: "Donde has llevado a un equipo o has echado una mano organizando.",
    add: "Añadir una competición o evento",
    change: "Cambiar la competición o evento",
    what: "Qué fue",
    whatExample: "Por ejemplo, Campeonato de Andalucía de conjuntos",
    where: "Dónde",
    whereExample: "Por ejemplo, Córdoba",
    look: webLook("mandarina", "side"),
  },
};
