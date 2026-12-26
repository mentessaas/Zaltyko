/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ELEMENT_SYMBOLS, ElementSymbol } from "@/components/element-library/ElementSymbol";
import { valueNote } from "@/components/element-library/format";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const rhythmic = (JSON.parse(read("src/modules/element-library/data/fig-rg-2025-2028/body.json")) as {
  elements: Array<{ elementKey: string; group: string; name: string; figReference: string }>;
}).elements;

const note = (figReference: string | null, apparatus = "body") => valueNote({ apparatus, figReference });

describe("what the value of an element does not say", () => {
  it("is said of the balances on the foot, and not of the ones on the chest, the dynamic ones or a jump", () => {
    expect(["2.101", "2.603", "2.1106", "2.1403"].every((one) => note(one)?.includes("En pie plano, 0,10 menos"))).toBe(true);
    expect(["2.1501", "2.1604", "2.1904", "1.2103", "1.201", null].some((one) => note(one))).toBe(false);
    // The Code of artistic has numbers of the same shape.
    expect(note("2.101", "beam") ?? note("3.505", "beam")).toBeNull();
  });

  it("is said of every rotation: how much it turns and what one more turn adds", () => {
    const all = rhythmic.filter(({ group }) => group === "3").map(({ figReference }) => figReference);
    const the = (text: string) => all.filter((one) => note(one)!.includes(text));
    expect(the("con media vuelta")).toEqual(["3.505", "3.804", "3.805", "3.1405", "3.2003"]);
    expect(the("con una vuelta entera")).toHaveLength(all.length - 5);
    expect(the("suma 0,10")).toEqual(["3.101", "3.301", "3.1105", "3.1501", "3.1601", "3.1602", "3.1801", "3.1902", "3.2003"]);
    expect(the("hasta diez repeticiones")).toEqual(["3.1601", "3.1602"]);
    // A turn on relevé stops adding when the heel comes down; these have no heel to keep up, or are made of bringing it down.
    expect(all.filter((one) => !note(one)!.includes("sin bajar el talón"))).toEqual(["3.1105", "3.1601", "3.1602", "3.1704", "3.1801", "3.1902", "3.2003", "3.2101", "3.2202"]);
    expect(the("no suma")).toEqual(["3.2101", "3.2202"]);
    expect(the("otra dificultad")).toEqual(["3.1704"]);
    expect(the("suma 0,20")).toHaveLength(all.length - 12);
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

  it("stands every rotation on its turn: a bowl for the ones of half a turn, a ring or an arrow for the rest", () => {
    for (const { elementKey, figReference } of rhythmic.filter(({ group }) => group === "3")) {
      const turns = ELEMENT_SYMBOLS[elementKey]!.filter(([role]) => role === "turn").map(([, path]) => path);
      const bowl = turns.some((path) => !path.endsWith("z") && figReference !== "3.1704");
      expect(turns.length, elementKey).toBeGreaterThan(0);
      expect(bowl, elementKey).toBe(note(figReference)!.includes("media vuelta"));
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
