import { describe, expect, it, vi } from "vitest";

import { countryName, docsFor, DOC_COUNTRIES, DOC_KINDS, isOutdated, isPast, kindsWaiting, lastLooked, OFFICIAL_DOCS } from "@/modules/official-docs/links";

import { byHand, compare, fileOf, fingerprint, isOld, look, report } from "../scripts/official-docs/check.mjs";

const link = (url: string, more: object = {}) => ({ country: "ES", publisher: "RFEG", title: url, url, edition: null, ...more });

const TODAY = "2026-12-31";
const NEXT_YEAR = "2027-01-01";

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
    for (const country of ["ES", "MX", "US", "INT"]) for (const sport of ["gaf", "gam", "gr"] as const) expect(docsFor(country, sport, NEXT_YEAR).length, `${country} ${sport}`).toBeGreaterThan(0);
    // Every one is in one place: with its sport, or with the ones of all.
    for (const country of [...DOC_COUNTRIES, "INT"]) {
      const shown = new Set([null, "gaf", "gam", "gr"].flatMap((sport) => docsFor(country, sport as "gaf" | null, TODAY).map(({ url, kind }) => `${kind} ${url}`)));
      expect(shown.size, country).toBe(OFFICIAL_DOCS.filter((one) => one.country === country && !isOutdated(one, TODAY)).length);
      expect(countryName(country)).not.toBe(country);
      expect(lastLooked(country)).toMatch(/^20/);
    }
  });

  it("never shows one of a year that is over, unless somebody has seen that it still counts, and says what is missing", () => {
    for (const today of [TODAY, NEXT_YEAR, "2030-06-01"])
      for (const country of [...DOC_COUNTRIES, "INT"])
        for (const sport of [null, "gaf", "gam", "gr"] as const) {
          const shown = docsFor(country, sport, today);
          expect(shown.filter((one) => isPast(one, today) && !one.stillValid), `${country} ${sport} ${today}`).toEqual([]);
          expect(kindsWaiting(country, sport, today).filter((kind) => shown.some((one) => one.kind === kind))).toEqual([]);
        }
    // What ends with its year is never marked by hand.
    for (const one of OFFICIAL_DOCS.filter(({ stillValid }) => stillValid)) {
      expect(one.edition, one.title).toMatch(/20\d\d/);
      expect(["calendar", "games"], one.title).not.toContain(one.kind);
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
    // With no documents in it, its words; of a front page, or one that is empty until it is drawn, nothing.
    const words = (text: string) => page([], `<script>${Math.random()}</script><p>${text.repeat(60)}</p>`);
    expect(fingerprint("page", words("Nivel 1. "), "rules")).toBe(fingerprint("page", words("Nivel 1. "), "rules"));
    expect(fingerprint("page", words("Nivel 1. "), "rules")).not.toBe(fingerprint("page", words("Nivel 2. "), "rules"));
    for (const kind of ["home", "games", "licence"]) expect(fingerprint("page", words("Noticias. "), kind), kind).toBeNull();
    // Documents are looked at wherever they are.
    expect(fingerprint("page", page(["/a.pdf"], ""), "home")).toBeTruthy();
    expect(fingerprint("page", page([], "<script>1</script>"), "rules")).toBeNull();
    expect(fileOf("https://drive.google.com/file/d/1ab-C_/view?usp=x")).toBe("https://drive.google.com/uc?export=download&id=1ab-C_");
    expect(fileOf("https://a.es/x.pdf")).toBe("https://a.es/x.pdf");
  });

  it("says what changed, and what does not open only the second time", () => {
    const links = [link("https://a.es/1.pdf"), link("https://a.es/2.pdf"), link("https://a.es/3.pdf", { edition: "2025" }), link("https://usagym.org/")];
    const [one, two, three] = links.map(({ url }) => url) as [string, string, string];
    const before = { [one]: { ok: true, mark: "x" }, [two]: { ok: true, mark: "y" }, [three]: { ok: true, mark: "z" } };
    const now = { [one]: { ok: true, mark: "changed" }, [two]: { ok: false, why: "404" }, [three]: { ok: true, mark: "z" } };
    const first = compare(links, before, now, "2026-12-29");
    expect([first.changed, first.gone, first.old, first.hand].map((all) => all.map(({ url }: { url: string }) => url))).toEqual([[one], [], [three], ["https://usagym.org/"]]);
    const second = compare(links, { ...before, [two]: { ok: false, why: "404", fails: 1 } }, now, "2026-12-29");
    expect(second.gone).toMatchObject([{ url: two, why: "404" }]);
    expect(report(second, "2026-12-29")).toMatch(/## Changed[\s\S]*a\.es\/1\.pdf[\s\S]*## Do not open[\s\S]*\(404\)[\s\S]*## Of a past year[\s\S]*## To look at by hand/);
    // And it is not said again every week.
    expect(compare(links, { ...before, [two]: { ok: false, why: "404", fails: 2 } }, now, "2026-12-29").gone).toEqual([]);
    // The first time there is nothing to compare with.
    expect(compare(links, {}, now, "2026-12-29")).toMatchObject({ changed: [], gone: [] });
  });

  it("does not call broken what only refuses programs", async () => {
    const answering = (status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status })));
    try {
      for (const status of [401, 403, 429]) {
        answering(status);
        expect(await look(link("https://a.es/x.pdf", { type: "pdf" }))).toEqual({ ok: true, mark: null });
      }
      answering(404);
      expect(await look(link("https://a.es/x.pdf", { type: "pdf" }))).toEqual({ ok: false, why: "404" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("counts the years as the page of the club does", () => {
    for (const edition of ["2025", "2025-2028", "2026-2027", "1.ª", null]) expect(isOld({ edition }, "2026-12-29"), String(edition)).toBe(isPast({ edition }, "2026-12-29"));
    expect(isPast({ edition: "2025" }, "2026-01-02")).toBe(true);
    expect(isPast({ edition: "2025-2028" }, "2026-01-02")).toBe(false);
  });
});
