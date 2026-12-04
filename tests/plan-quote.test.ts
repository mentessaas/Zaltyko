import { describe, expect, it } from "vitest";
import { quotePlan } from "../src/app/(site)/mat/story/plan-quote";

describe("quotePlan", () => {
  it("keeps a club within the Free limits on Gratis", () => {
    expect(
      quotePlan({ gymnasts: 30, team: 2, sites: 1, interval: "month" })
    ).toEqual({
      plan: "free",
      totalCents: 0,
      clubCents: 0,
      extraSites: 0,
      extraSitesCents: 0,
      reasons: [],
    });
  });

  it("quotes Club for more than 30 gimnastas", () => {
    expect(
      quotePlan({ gymnasts: 31, team: 2, sites: 1, interval: "month" })
    ).toMatchObject({
      plan: "club",
      totalCents: 2900,
      reasons: ["Más de 30 gimnastas"],
    });
  });

  it("reports when the team exceeds the Free limit", () => {
    expect(
      quotePlan({ gymnasts: 10, team: 3, sites: 1, interval: "month" }).reasons
    ).toEqual(["Más de 2 personas en el equipo"]);
  });

  it("adds each additional site per billing interval", () => {
    expect(
      quotePlan({ gymnasts: 10, team: 2, sites: 3, interval: "month" })
    ).toMatchObject({
      totalCents: 6900,
      clubCents: 2900,
      extraSites: 2,
      extraSitesCents: 4000,
    });
    expect(
      quotePlan({ gymnasts: 10, team: 2, sites: 3, interval: "year" })
    ).toMatchObject({
      totalCents: 69000,
      clubCents: 29000,
      extraSites: 2,
      extraSitesCents: 40000,
    });
  });

  it("clamps and truncates values outside the supported ranges", () => {
    expect(
      quotePlan({ gymnasts: 999, team: 999, sites: 999, interval: "month" })
    ).toMatchObject({
      reasons: [
        "Más de 30 gimnastas",
        "Más de 2 personas en el equipo",
        "Más de una sede",
      ],
      extraSites: 9,
      totalCents: 20900,
    });
    expect(
      quotePlan({ gymnasts: -4, team: 0, sites: 0, interval: "month" }).plan
    ).toBe("free");
    expect(
      quotePlan({ gymnasts: 30.9, team: 2.9, sites: 1.9, interval: "month" })
        .plan
    ).toBe("free");
  });

  it("reports reasons in gymnast, team, then site order", () => {
    expect(
      quotePlan({ gymnasts: 31, team: 3, sites: 2, interval: "month" }).reasons
    ).toEqual([
      "Más de 30 gimnastas",
      "Más de 2 personas en el equipo",
      "Más de una sede",
    ]);
  });
});
