import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LANDINGS,
  LIBRARY_COUNTS,
  SPAIN_FAQ_QUESTIONS,
} from "@/app/(site)/landings/landing-copy";
import { LIBRARY_SAMPLE } from "@/app/(site)/landings/library-sample";
import { ESSENTIAL_FAQS } from "@/lib/launch/essential-public-catalog";
import { ESSENTIAL_PUBLIC_ROUTES } from "@/lib/launch/essential-routes";

function collectJsonFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? collectJsonFiles(path)
      : entry.name.endsWith(".json")
        ? [path]
        : [];
  });
}

function findLibraryEntry(key: string) {
  const dataRoot = join(process.cwd(), "src/modules/element-library/data");
  for (const path of collectJsonFiles(dataRoot)) {
    const json: unknown = JSON.parse(readFileSync(path, "utf8"));
    const records = Array.isArray(json)
      ? json
      : json && typeof json === "object"
        ? Object.values(json).find(Array.isArray)
        : undefined;
    const entry = records?.find(
      (item: unknown) =>
        item &&
        typeof item === "object" &&
        ("elementKey" in item
          ? item.elementKey
          : "key" in item
            ? item.key
            : undefined) === key
    );
    if (entry) return entry as Record<string, unknown>;
  }
  return undefined;
}

describe("public landing contracts", () => {
  it("has five unique slug paths in the essential public route set", () => {
    expect(LANDINGS).toHaveLength(5);
    expect(new Set(LANDINGS.map((landing) => landing.slug)).size).toBe(5);
    expect(new Set(LANDINGS.map((landing) => landing.path)).size).toBe(5);
    for (const landing of LANDINGS) {
      expect(landing.path).toBe(`/${landing.slug}`);
      expect(ESSENTIAL_PUBLIC_ROUTES).toContain(landing.path);
    }
  });

  it("keeps the audited female and male library totals", () => {
    expect(LIBRARY_COUNTS.GAF.reduce((sum, item) => sum + item.count, 0)).toBe(
      564
    );
    expect(LIBRARY_COUNTS.GAM.reduce((sum, item) => sum + item.count, 0)).toBe(
      737
    );
  });

  it("selects the three Spain FAQs in catalog order", () => {
    const faqs = ESSENTIAL_FAQS.filter((faq) =>
      SPAIN_FAQ_QUESTIONS.includes(
        faq.question as (typeof SPAIN_FAQ_QUESTIONS)[number]
      )
    );
    expect(faqs).toHaveLength(3);
    expect(faqs.map((faq) => faq.question)).toEqual(SPAIN_FAQ_QUESTIONS);
  });

  it("uses real library sample entries without changing their reviewed text", () => {
    for (const sample of LIBRARY_SAMPLE) {
      const source = findLibraryEntry(sample.key);
      expect(source, sample.key).toBeDefined();
      expect(source?.name, sample.key).toBe(sample.name);
      expect(source?.shortName, sample.key).toBe(sample.shortName);
      expect(source?.description, sample.key).toBe(sample.description);
    }
  });
});
