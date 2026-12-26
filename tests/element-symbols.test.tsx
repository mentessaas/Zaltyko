/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ELEMENT_SYMBOLS, ElementSymbol } from "@/components/element-library/ElementSymbol";
import { isBalanceOnTheFoot } from "@/components/element-library/format";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const rhythmic = (JSON.parse(read("src/modules/element-library/data/fig-rg-2025-2028/body.json")) as {
  elements: Array<{ elementKey: string; group: string; name: string }>;
}).elements;

describe("value of a balance on a flat foot", () => {
  it("is said of the balances on the foot, and not of the ones on the chest, the dynamic ones or a jump", () => {
    const on = (figReference: string, apparatus = "body") => isBalanceOnTheFoot({ apparatus, figReference });
    expect(["2.101", "2.603", "2.1106", "2.1403"].every((one) => on(one))).toBe(true);
    expect(["2.1501", "2.1604", "2.1904", "1.2103", "1.201"].some((one) => on(one))).toBe(false);
    // The Code of artistic has numbers of the same shape.
    expect(on("2.101", "beam")).toBe(false);
  });
});

describe("symbols of the elements", () => {
  it("has one for each rhythmic element and none left over", () => {
    expect(Object.keys(ELEMENT_SYMBOLS).sort()).toEqual(rhythmic.map(({ elementKey }) => elementKey).sort());
  });

  it("never gives two elements the same symbol: it is what tells them apart", () => {
    const drawn = Object.values(ELEMENT_SYMBOLS).map((strokes) => strokes.map(([, path]) => path).sort().join("|"));
    expect(new Set(drawn).size).toBe(rhythmic.length);
  });

  it("writes the turn of a jump when its name has a turn, and only then", () => {
    for (const { elementKey, name } of rhythmic.filter(({ group }) => group === "1")) {
      const turns = ELEMENT_SYMBOLS[elementKey]!.filter(([role]) => role === "turn").length;
      const turning = /giro|girando|en tournant|Fouetté|Entrelacé|Zhukova|Agiurgiuculese/.test(name) && !/sin giro/.test(name);
      expect(turns, `${elementKey}: ${name}`).toBe(turning ? 1 : 0);
    }
  });

  it("keeps the colour of the turns out of the balances: their ring is the head", () => {
    for (const { elementKey } of rhythmic.filter(({ group }) => group === "2")) {
      expect(ELEMENT_SYMBOLS[elementKey]!.some(([role]) => role === "turn"), elementKey).toBe(false);
    }
  });

  it("stays inside its square", () => {
    for (const [key, strokes] of Object.entries(ELEMENT_SYMBOLS)) {
      for (const [, path] of strokes) {
        for (const [, x, y] of path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
          expect(Math.min(Number(x), Number(y)), key).toBeGreaterThanOrEqual(2.25);
          expect(Math.max(Number(x), Number(y)), key).toBeLessThanOrEqual(61.75);
        }
      }
    }
  });

  it("is hidden from who listens, and draws nothing for an element without one", () => {
    const { container, rerender } = render(<ElementSymbol elementKey="rgj_stag" />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    rerender(<ElementSymbol elementKey="toString" />);
    expect(container.innerHTML).toBe("");
  });

  it("keeps its colours where the style sheet looks for classes: without them a turn would vanish", async () => {
    const { default: config } = await import("../tailwind.config.mjs");
    expect(JSON.stringify(config.content)).toContain("src/components/");
    expect(read("src/components/element-library/ElementSymbol.tsx")).toContain("stroke-[#d31a5b]");
  });
});
