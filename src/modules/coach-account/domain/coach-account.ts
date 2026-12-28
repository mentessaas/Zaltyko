import { LEGAL_TEXTS_DATE } from "@/lib/legal/legal-date";
import { z } from "zod";

import {
  BLOCKS_MAX,
  PLAN_DISCIPLINES,
  planFocusSchema,
  planNoteSchema,
  templateBlockSchema,
  type BlockCatalogLink,
  type PlanDiscipline,
  type TemplateBlock,
} from "@/modules/session-plans/domain/session-plan";
import { COUNTRY_OPTIONS } from "@/modules/organizations/domain/country-catalog";

/**
 * A coach with an account of her own (ADR-0036). Pure contract, no database.
 *
 * Everything here belongs to a person. There is no club, gymnast, family,
 * group or class in it, and nothing here gives a permission in a club.
 */

/** Exact flag, off by default. Her pages only exist in the redesign, so without it there is no such account either. */
export const COACH_ACCOUNT_FLAG = "ZALTYKO_COACH_ACCOUNT_ENABLED";

export function isCoachAccountFlagOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[COACH_ACCOUNT_FLAG] === "true" && env.ZALTYKO_NEW_UI_ENABLED === "true";
}

export const COACH_HOME = "/entrenadora";
export const COACH_START = "/entrenadora/empezar";
export const COACH_PROFILE = "/entrenadora/perfil";

/** The date of the terms she accepts (`/terminos`). A test keeps them in step. */
export const COACH_TERMS_VERSION = LEGAL_TEXTS_DATE;

export const COACH_NAME_MAX = 120;
export const COACH_ZONE_MAX = 80;
export const COACH_PLAN_TITLE_MAX = 120;
/** More than two seasons of a class every working day. */
export const COACH_PLANS_MAX = 300;

/** Said wherever she writes: these texts are hers and leave the club with her. */
export const NO_GYMNAST_NAMES = "No pongas nombres de gimnastas: esto es tuyo, no del club.";

const CONTROL = /[\u0000-\u001f\u007f]/u;
/** One line of text of hers, without double spaces nor what cannot be seen. */
export const coachLine = (max: number, empty: string, long: string) =>
  z
    .string()
    .transform((value) => value.normalize("NFC").replace(/\p{Cf}/gu, "").replace(/\s+/gu, " ").trim())
    .pipe(
      z
        .string()
        .min(1, empty)
        .max(max, long)
        .refine((value) => !CONTROL.test(value), "Hay caracteres que no valen")
    );

/** What goes on her curriculum. Only a club says that, and only by answering (ADR-0036). */
const CLAIM = /confirmad[oa]s?\s+por/iu;
export const paperLine = (max: number, empty: string, long: string) =>
  coachLine(max, empty, long).refine(
    (value) => !CLAIM.test(value),
    "«Confirmado por» solo lo puede decir un club cuando se lo preguntas"
  );

const COUNTRIES = new Set(COUNTRY_OPTIONS.map(({ code }) => code));

export const coachAccountSchema = z
  .object({
    displayName: paperLine(COACH_NAME_MAX, "Escribe tu nombre", `El nombre admite hasta ${COACH_NAME_MAX} letras`),
    disciplines: z
      .array(z.enum(PLAN_DISCIPLINES))
      .min(1, "Elige al menos una")
      .max(PLAN_DISCIPLINES.length)
      .refine((values) => new Set(values).size === values.length, "Hay una repetida")
      // In the order of the list, whatever the order of the taps.
      .transform((values) => PLAN_DISCIPLINES.filter((one) => values.includes(one))),
    countryCode: z.string().refine((code) => COUNTRIES.has(code), "Elige tu país"),
    zone: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? null : value),
      paperLine(COACH_ZONE_MAX, "Escribe tu zona", `La zona admite hasta ${COACH_ZONE_MAX} letras`).nullable()
    ),
    /** Null to open the account; the revision she saw to change it. */
    expectedRevision: z.number().int().positive().nullable(),
    /** Only to open it: the version of the terms she accepted, which also says that she is of age. */
    acceptedTerms: z.string().max(20).nullable().default(null),
  })
  .strict();
export type CoachAccountInput = z.input<typeof coachAccountSchema>;

export const saveCoachPlanSchema = z
  .object({
    clientRequestId: z.guid(),
    expectedRevision: z.number().int().positive().nullable(),
    title: coachLine(COACH_PLAN_TITLE_MAX, "Ponle un nombre", `El nombre admite hasta ${COACH_PLAN_TITLE_MAX} letras`),
    focus: planFocusSchema.nullable().optional(),
    note: planNoteSchema.nullable().optional(),
    blocks: z.array(templateBlockSchema).max(BLOCKS_MAX, `Hasta ${BLOCKS_MAX} partes`).default([]),
  })
  .strict();
export type SaveCoachPlan = z.input<typeof saveCoachPlanSchema>;

export type CoachAccount = {
  displayName: string;
  disciplines: PlanDiscipline[];
  countryCode: string;
  zone: string | null;
  revision: number;
};

export type CoachPlanSummary = {
  id: string;
  title: string;
  focus: string | null;
  /** Of the blocks, without repeating, in their order. */
  apparatus: string[];
  blocks: number;
  /** Null when no block says how long it takes. */
  minutes: number | null;
  updatedAt: string;
};

export type CoachPlanBlock = Omit<TemplateBlock, "catalogElementId"> & { catalogLink: BlockCatalogLink | null };

export type CoachPlan = {
  id: string;
  title: string;
  focus: string | null;
  note: string | null;
  blocks: CoachPlanBlock[];
  revision: number;
  updatedAt: string;
};

export function planMinutes(blocks: ReadonlyArray<{ durationMinutes?: number | null }>): number | null {
  const known = blocks.flatMap(({ durationMinutes }) => (durationMinutes ? [durationMinutes] : []));
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}
