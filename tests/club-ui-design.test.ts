import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  CLUB_COLORS,
  LEOTARD_COLORS,
  LEOTARD_CUTS,
  initials,
  resolveLeotards,
  shortNames,
} from "@/lib/club-ui/design";
import { NEW_UI_FLAG, isNewUiEnabled } from "@/lib/club-ui/flag";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe("club interface switch", () => {
  it("is off unless the variable is exactly true", () => {
    for (const value of [undefined, "", "false", "TRUE", "1", " true"]) {
      expect(isNewUiEnabled({ [NEW_UI_FLAG]: value })).toBe(false);
    }
    expect(isNewUiEnabled({ [NEW_UI_FLAG]: "true" })).toBe(true);
  });

  it("is documented as off", () => {
    expect(readFileSync(".env.example", "utf8")).toMatch(new RegExp(`^${NEW_UI_FLAG}=false$`, "m"));
  });
});

describe("club colours", () => {
  it.each(Object.entries(CLUB_COLORS))("%s: every text colour passes AA on every ground", (_, c) => {
    for (const ground of [c.bg, c.fill]) {
      for (const text of [c.ink, c.soft, c.due]) expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c["go-ink"], c.go)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(LEOTARD_COLORS.map((color) => [color.name, color] as const))(
    "%s: white on the base cloth and ink on the light one pass AA",
    (_, color) => {
      expect(contrast("#ffffff", color.base)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(CLUB_COLORS.light.ink, color.light)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("the stylesheet uses the same values", () => {
    const css = readFileSync("src/components/club/club.css", "utf8");
    const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
    for (const [selector, colors] of [[".club", CLUB_COLORS.light], [".dark .club", CLUB_COLORS.dark]] as const) {
      for (const [name, value] of Object.entries(colors)) {
        expect(block(selector)).toContain(`--club-${name}: ${value};`);
      }
    }
  });

  it("no piece uses a class that the old sheet repaints at night", () => {
    const old = readFileSync("src/app/globals.css", "utf8");
    const repainted = new Set(
      [...old.matchAll(/^\s*\.dark \.((?:\\.|[\w-])+)(?=(?::[\w-]+)?\s*[,{])/gm)].map(([, name]) => name.replace(/\\/g, "")),
    );
    expect(repainted.has("bg-white")).toBe(true);
    for (const file of readdirSync("src/components/club").filter((name) => name.endsWith(".tsx"))) {
      const used = readFileSync(`src/components/club/${file}`, "utf8").match(/[\w:/[\]#.-]+/g) ?? [];
      expect(used.filter((name) => repainted.has(name)), file).toEqual([]);
    }
  });

  it("the mobile app has an exact copy", () => {
    expect(
      readFileSync("mobile/lib/club-design.ts", "utf8"),
      "run: cp src/lib/club-ui/design.ts mobile/lib/club-design.ts",
    ).toBe(readFileSync("src/lib/club-ui/design.ts", "utf8"));
  });
});

describe("leotards of an academy", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `00000000-0000-4000-8000-${String(i * 7919).padStart(12, "0")}`);
  const key = (looks: ReturnType<typeof resolveLeotards>, id: string) => {
    const look = looks.get(id)!;
    return `${look.color.id}/${look.cut.id}`;
  };

  it("gives eight groups eight different colours and eight different cuts", () => {
    const looks = [...resolveLeotards(ids.slice(0, 8).map((id) => ({ id }))).values()];
    expect(new Set(looks.map((look) => look.color.id)).size).toBe(LEOTARD_COLORS.length);
    expect(new Set(looks.map((look) => look.cut.id)).size).toBe(LEOTARD_CUTS.length);
  });

  it("never repeats a colour and cut pair beyond eight groups", () => {
    const looks = resolveLeotards(ids.map((id) => ({ id })));
    expect(new Set(ids.map((id) => key(looks, id))).size).toBe(ids.length);
  });

  it("a new group does not change the ones that were there", () => {
    const before = resolveLeotards(ids.slice(0, 5).map((id) => ({ id })));
    const after = resolveLeotards(ids.slice(0, 6).map((id) => ({ id })));
    for (const id of ids.slice(0, 5)) expect(key(after, id)).toBe(key(before, id));
  });

  it("respects what the club chose and keeps the others away from it", () => {
    const looks = resolveLeotards([
      { id: ids[0] },
      { id: ids[1], color: "#08754A", cut: "diag" },
      { id: ids[2], color: "#3b82f6", cut: "unknown" },
    ]);
    expect(key(looks, ids[1])).toBe("esmeralda/diag");
    expect(looks.get(ids[0])!.color.id).not.toBe("esmeralda");
    expect(looks.get(ids[2])!.color.id).not.toBe("esmeralda");
  });

  it("only men's groups wear the singlet", () => {
    const shape = (discipline: string | null) => resolveLeotards([{ id: ids[0], discipline }]).get(ids[0])!.shape;
    expect(shape("artistic_male")).toBe("singlet");
    for (const other of ["artistic_female", "rhythmic", null]) expect(shape(other)).toBe("leotard");
  });
});

describe("names on the leotards", () => {
  const short = (...names: string[]) => {
    const people = names.map((name, i) => ({ id: String(i), name }));
    const result = shortNames(people);
    return people.map(({ id }) => result.get(id));
  };

  it("writes the first name when nobody shares it", () => {
    expect(short("Abril Cano", "Noa Campos", "Vera")).toEqual(["Abril", "Noa", "Vera"]);
  });

  it("adds only the surname it needs", () => {
    expect(short("Lucía Vega", "Lucía Gil", "Noa Campos")).toEqual(["Lucía Ve.", "Lucía Gi.", "Noa"]);
    expect(short("Lucía García", "Lucía Gallego")).toEqual(["Lucía García", "Lucía Gallego"]);
    expect(short("Lucía García López", "Lucía García Ruiz")).toEqual(["Lucía García López", "Lucía García Ruiz"]);
  });

  it("copes with a missing surname, extra spaces and two people with the same name", () => {
    expect(short("Lucía", "  Lucía   Gil ")).toEqual(["Lucía", "Lucía Gi."]);
    expect(short("Ana Gil", "Ana Gil")).toEqual(["Ana Gil", "Ana Gil"]);
  });

  it("takes the initials from the first two words", () => {
    expect(["Noa Campos Ruiz", "Ángela", "élia ñáñez", ""].map(initials)).toEqual(["NC", "Á", "ÉÑ", ""]);
  });
});
