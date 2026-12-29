import { describe, expect, it } from "vitest";

import { countryName, docsFor, DOC_COUNTRIES, DOC_KINDS, isPast, lastLooked, OFFICIAL_DOCS } from "@/modules/official-docs/links";

import { byHand, compare, fingerprint, isOld, report } from "../scripts/official-docs/check.mjs";

const link = (url: string, more: object = {}) => ({ country: "ES", publisher: "RFEG", title: url, url, edition: null, ...more });

describe("the official documents of each country", () => {
  it("are addresses with who publishes them, and never twice in a country", () => {
    expect(OFFICIAL_DOCS.length).toBeGreaterThan(150);
    for (const one of OFFICIAL_DOCS) {
      expect(new URL(one.url).protocol, one.title).toMatch(/^https?:$/);
      expect(DOC_KINDS).toContain(one.kind);
      expect(one.sports.length && one.sports.every((sport) => ["gaf", "gam", "gr"].includes(sport)), one.title).toBe(true);
      expect(one.checkedOn).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(`${one.title}${one.about}${one.publisher}`.trim()).toBeTruthy();
    }
    const keys = OFFICIAL_DOCS.map(({ country, url, kind }) => `${country} ${kind} ${url}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("has the four that matter now, with something for each sport", () => {
    expect(DOC_COUNTRIES).toEqual(expect.arrayContaining(["ES", "MX", "US"]));
    for (const country of ["ES", "MX", "US", "INT"]) for (const sport of ["gaf", "gam", "gr"] as const) expect(docsFor(country, sport).length, `${country} ${sport}`).toBeGreaterThan(0);
    // Every one is in one place: with its sport, or with the ones of all.
    for (const country of [...DOC_COUNTRIES, "INT"]) {
      const shown = new Set([null, "gaf", "gam", "gr"].flatMap((sport) => docsFor(country, sport as "gaf" | null).map(({ url, kind }) => `${kind} ${url}`)));
      expect(shown.size, country).toBe(OFFICIAL_DOCS.filter((one) => one.country === country).length);
      expect(countryName(country)).not.toBe(country);
      expect(lastLooked(country)).toMatch(/^20/);
    }
  });

  it("does not link the files of USA Gymnastics one by one, nor look at its pages with a program", () => {
    const theirs = OFFICIAL_DOCS.filter(({ country }) => country === "US");
    expect(theirs.every(({ url, type }) => url.startsWith("https://usagym.org/") && type === "page")).toBe(true);
    expect(theirs.every(({ url }) => byHand(url))).toBe(true);
    expect(byHand("https://static.usagym.org/PDFs/x.pdf")).toBe(true);
    expect(byHand("https://notusagym.org/")).toBe(false);
  });
});

describe("the weekly look at them", () => {
  it("tells a new document from a page that only counts its visits", () => {
    const page = (docs: string[], noise: string) => Buffer.from(`<html>${noise}${docs.map((one) => `<a href="${one}">x</a>`).join("")}</html>`);
    expect(fingerprint("page", page(["/a.pdf", "/b.pdf?v=1"], "visits: 10"))).toBe(fingerprint("page", page(["/b.pdf?v=2", "/a.pdf"], "visits: 11")));
    expect(fingerprint("page", page(["/a.pdf"], ""))).not.toBe(fingerprint("page", page(["/a.pdf", "/c.pdf"], "")));
    expect(fingerprint("pdf", Buffer.from("one"))).not.toBe(fingerprint("pdf", Buffer.from("two")));
  });

  it("says what changed, and what does not open only the second time", () => {
    const links = [link("https://a.es/1.pdf"), link("https://a.es/2.pdf"), link("https://a.es/3.pdf", { edition: "2025" }), link("https://usagym.org/")];
    const [one, two, three] = links.map(({ url }) => url) as [string, string, string];
    const before = { [one]: { ok: true, mark: "x" }, [two]: { ok: true, mark: "y" }, [three]: { ok: true, mark: "z" } };
    const now = { [one]: { ok: true, mark: "changed" }, [two]: { ok: false, why: "404" }, [three]: { ok: true, mark: "z" } };
    const first = compare(links, before, now, "2026-12-29");
    expect([first.changed, first.gone, first.old, first.hand].map((all) => all.map(({ url }: { url: string }) => url))).toEqual([[one], [], [three], ["https://usagym.org/"]]);
    const second = compare(links, { ...before, [two]: { ok: false, why: "404" } }, now, "2026-12-29");
    expect(second.gone).toMatchObject([{ url: two, why: "404" }]);
    expect(report(second, "2026-12-29")).toMatch(/## Changed[\s\S]*a\.es\/1\.pdf[\s\S]*## Do not open[\s\S]*\(404\)[\s\S]*## Of a past year[\s\S]*## To look at by hand/);
    // The first time there is nothing to compare with.
    expect(compare(links, {}, now, "2026-12-29")).toMatchObject({ changed: [], gone: [] });
  });

  it("counts the years as the page of the club does", () => {
    for (const edition of ["2025", "2025-2028", "2026-2027", "1.ª", null]) expect(isOld({ edition }, "2026-12-29"), String(edition)).toBe(isPast({ edition }, "2026-12-29"));
    expect(isPast({ edition: "2025" }, "2026-01-02")).toBe(true);
    expect(isPast({ edition: "2025-2028" }, "2026-01-02")).toBe(false);
  });
});
