/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ElementSymbol } from "@/components/element-library/ElementSymbol";
import { RHYTHMIC_JUMP_SYMBOLS } from "@/modules/element-library/symbols/rhythmic-jumps";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const jumps = (JSON.parse(read("src/modules/element-library/data/fig-rg-2025-2028/body.json")) as {
  elements: Array<{ elementKey: string; name: string }>;
}).elements;

describe("symbols of the elements", () => {
  it("has one for each of the 70 jumps and none left over", () => {
    expect(Object.keys(RHYTHMIC_JUMP_SYMBOLS).sort()).toEqual(jumps.map(({ elementKey }) => elementKey).sort());
  });

  it("never gives two jumps the same symbol: it is what tells them apart", () => {
    const drawn = Object.values(RHYTHMIC_JUMP_SYMBOLS).map((strokes) => strokes.map(([, path]) => path).sort().join("|"));
    expect(new Set(drawn).size).toBe(70);
  });

  it("writes the turn when the name has a turn, and only then", () => {
    for (const { elementKey, name } of jumps) {
      const turns = RHYTHMIC_JUMP_SYMBOLS[elementKey]!.filter(([role]) => role === "turn").length;
      const turning = /giro|girando|en tournant|Fouetté|Entrelacé|Zhukova|Agiurgiuculese/.test(name) && !/sin giro/.test(name);
      expect(turns, `${elementKey}: ${name}`).toBe(turning ? 1 : 0);
    }
  });

  it("stays inside its square", () => {
    for (const [key, strokes] of Object.entries(RHYTHMIC_JUMP_SYMBOLS)) {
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
