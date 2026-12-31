import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import oldFiles from "./fixtures/old-brand-files.json";

/**
 * The brand is DESIGN.md. Some screens still wear the one before («Magnesio
 * sobre tapiz») under `club-old`; they are listed in the fixture, and the list
 * can only get shorter. Something new that uses the old look fails here.
 */
const OLD_LOOK =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke|outline|divide|decoration)-(?:mat|chalk|signal|ochre|ramp|z)\b|\bfont-display\b|\bfloor-label\b|#(?:1E3FA8|14307F|0B1430|F4F6F2|E5482A)\b|font-?family[^;\n]*\bArchivo\b/i;

function files(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|css|html)$/.test(name) ? [path] : [];
  });
}

// Pages written by hand, outside the components: nobody looked at them, and one kept the old look for a week.
const found = [...files("src"), "public/offline.html", "middleware.ts"]
  .filter((path) => OLD_LOOK.test(readFileSync(path, "utf8")))
  .map((path) => relative(".", path))
  .sort();

describe("the retired look", () => {
  it("is not used by anything new: see «Before you show a screen» in DESIGN.md", () => {
    expect(found.filter((path) => !oldFiles.includes(path))).toEqual([]);
  });

  it("leaves the list when a screen is redrawn: take it out of tests/fixtures/old-brand-files.json", () => {
    expect(oldFiles.filter((path) => !found.includes(path))).toEqual([]);
  });

  it("is not on the icon of the home screen nor on the bar of the browser", () => {
    for (const icon of ["public/favicon.svg", "public/icons/icon.svg", "public/icons/icon-maskable.svg"]) {
      const fills = readFileSync(icon, "utf8").match(/#[0-9a-f]{3,6}\b/gi) ?? [];
      expect([...new Set(fills)], icon).toEqual(["#2340d9", "#fff"]);
    }
    expect(readFileSync("src/app/layout.tsx", "utf8")).not.toMatch(/name="theme-color"/);
  });

  it("is not what the guide of the sessions says", () => {
    const guide = readFileSync("DESIGN.md", "utf8");
    expect(guide).toContain("Every group is recognised by its leotard");
    expect(guide).not.toMatch(/#1E3FA8|#F4F6F2/i);
    for (const path of ["AGENTS.md", "CLAUDE.md", "PRODUCT.md"]) expect(readFileSync(path, "utf8"), path).toContain("DESIGN.md");
  });
});
