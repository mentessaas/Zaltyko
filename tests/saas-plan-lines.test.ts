import { describe, expect, it } from "vitest";

import { linePriceId, planAndLocations, withoutLocationLines } from "@/modules/saas-billing/domain/plan-lines";

const sites = { month: "price_site_month", year: "price_site_year" };
const plan = { price: { id: "price_plan" }, quantity: 1 };
const extra = (quantity: unknown) => ({ price: { id: "price_site_month" }, quantity });

describe("the plan and the extra sites of a payment", () => {
  it("reads one plan, with or without extra sites, in any order", () => {
    expect(planAndLocations([plan], sites)).toEqual({ plan, extraLocations: 0 });
    expect(planAndLocations([plan, extra(2)], sites)).toEqual({ plan, extraLocations: 2 });
    expect(planAndLocations([extra(1), plan], sites)).toEqual({ plan, extraLocations: 1 });
  });

  it.each([
    ["nothing", undefined],
    ["no lines", []],
    ["only sites", [extra(1)]],
    ["two plans", [plan, { ...plan, price: { id: "price_other" } }]],
    ["two units of the plan", [{ ...plan, quantity: 2 }]],
    ["two lines of sites", [plan, extra(1), extra(1)]],
    ["no sites in the line of sites", [plan, extra(0)]],
    ["half a site", [plan, extra(1.5)]],
    ["sites without a number", [plan, extra(undefined)]],
    ["a line that is not one", [plan, null]],
  ])("refuses %s", (_label, lines) => {
    expect(planAndLocations(lines, sites)).toBeNull();
  });

  it("without prices for the sites, any second line is a stranger", () => {
    expect(planAndLocations([plan, extra(1)], undefined)).toBeNull();
  });

  it("takes every site line out of an invoice, prorations included, in both shapes of Stripe", () => {
    const newer = { pricing: { price_details: { price: "price_site_year" } } };
    expect(withoutLocationLines([extra(1), plan, newer, extra(1)], sites)).toEqual([plan]);
    expect([linePriceId({ price: "a" }), linePriceId(plan), linePriceId(newer), linePriceId({})]).toEqual(["a", "price_plan", "price_site_year", null]);
  });
});
