import { PRODUCT_PLAN_BY_CODE } from "@/lib/plans/catalog";
import {
  SAAS_LOCATION_PRICE_EUR_CENTS,
  SAAS_PLAN_PRICE_EUR_CENTS,
} from "@/modules/saas-billing/domain/saas-pricing";
import { quoteSpanishVat } from "@/modules/saas-billing/domain/spanish-vat";

export type PlanQuoteInput = {
  gymnasts: number;
  team: number;
  sites: number;
  interval: "month" | "year";
};

export type PlanQuote = {
  plan: "free" | "club";
  /** Total con IVA, en céntimos, del periodo elegido. 0 en Gratis. */
  totalCents: number;
  /** Club: línea base con IVA. 0 en Gratis. */
  clubCents: number;
  /** Sedes adicionales: cuántas y su importe con IVA. */
  extraSites: number;
  extraSitesCents: number;
  /** Motivos por los que no basta Gratis (vacío si basta). */
  reasons: string[];
};

function clampInteger(value: number, min: number, max: number): number {
  return Math.min(
    max,
    Math.max(min, Number.isFinite(value) ? Math.trunc(value) : min)
  );
}

export function quotePlan(input: PlanQuoteInput): PlanQuote {
  const gymnasts = clampInteger(input.gymnasts, 0, 500);
  const team = clampInteger(input.team, 1, 50);
  const sites = clampInteger(input.sites, 1, 10);
  const free = PRODUCT_PLAN_BY_CODE.free;
  const reasons: string[] = [];

  if (free.athleteLimit !== null && gymnasts > free.athleteLimit) {
    reasons.push(`Más de ${free.athleteLimit} gimnastas`);
  }
  if (free.teamMemberLimit !== null && team > free.teamMemberLimit) {
    reasons.push(`Más de ${free.teamMemberLimit} personas en el equipo`);
  }
  if (sites > 1) reasons.push("Más de una sede");

  if (reasons.length === 0) {
    return {
      plan: "free",
      totalCents: 0,
      clubCents: 0,
      extraSites: 0,
      extraSitesCents: 0,
      reasons,
    };
  }

  const clubCents = quoteSpanishVat(
    SAAS_PLAN_PRICE_EUR_CENTS.club[input.interval]
  ).totalCents;
  const extraSites = Math.max(0, sites - 1);
  const extraSitesCents =
    extraSites *
    quoteSpanishVat(SAAS_LOCATION_PRICE_EUR_CENTS[input.interval]).totalCents;

  return {
    plan: "club",
    totalCents: clubCents + extraSitesCents,
    clubCents,
    extraSites,
    extraSitesCents,
    reasons,
  };
}
