import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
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
/** `amount` of `over` on top of `under`, in sRGB: the same as the stylesheet and as a see-through layer. */
const mix = (over: string, under: string, amount: number) =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(over.slice(i, i + 2), 16) * amount + parseInt(under.slice(i, i + 2), 16) * (1 - amount)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe("the words that the app shares with the web", () => {
  it("are the same: its copies are up to date", () => {
    expect(() => execFileSync("node", ["mobile/tools/sync-club.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  });
});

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

  it("text on cloth, on a worn class, on an empty place and on a marked row passes AA with every leotard", () => {
    const css = readFileSync("src/components/club/club.css", "utf8");
    const share = (rule: string) => {
      const found = css.match(new RegExp(`\\n${rule} \\{[^}]*color-mix\\(in srgb, var\\(--group\\) (\\d+)%, var\\(--club-bg\\)\\)`));
      return Number(found?.[1] ?? NaN) / 100;
    };
    const [worn, wornCloth, absent] = ["\\.club-worn", "\\.club-worn \\.club-cloth path", "\\.club-absent"].map(share);
    const row = readFileSync("src/components/club/attendance.tsx", "utf8").match(/bg-\[(#[0-9a-f]{6})([0-9a-f]{2})\]/)!;

    for (const { name, base } of LEOTARD_COLORS) {
      expect(contrast("#ffffff", mix(row[1], base, parseInt(row[2], 16) / 255)), `row ${name}`).toBeGreaterThanOrEqual(4.5);
      for (const [theme, c] of Object.entries(CLUB_COLORS)) {
        for (const amount of [worn, wornCloth]) {
          expect(contrast(c.ink, mix(base, c.bg, amount)), `worn ${name} ${theme}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(c.due, mix(base, c.bg, absent)), `absent ${name} ${theme}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("ink reads on the first three steps of a group, and its own ink on the last one, day and night", () => {
    const css = readFileSync("src/components/club/club.css", "utf8");
    for (const [theme, selector, tone, onLast] of [["light", ".club-scale", "base", "#ffffff"], ["dark", ".dark .club .club-scale", "light", "#161a3a"]] as const) {
      const rule = css.slice(css.indexOf(`\n${selector} {`), css.indexOf("}", css.indexOf(`\n${selector} {`)));
      const steps = [...rule.matchAll(/--step-[123]: color-mix\(in srgb, var\(--group(?:-light)?\) (\d+)%/g)].map(([, share]) => Number(share) / 100);
      expect(steps).toHaveLength(3);
      expect(rule).toContain(`--on-4: ${onLast}`);
      const c = CLUB_COLORS[theme];
      for (const color of LEOTARD_COLORS) {
        for (const share of steps) expect(contrast(c.ink, mix(color[tone], c.bg, share)), `${color.name} ${theme} ${share}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(onLast, color[tone]), `${color.name} ${theme}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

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

  it("nothing moves once every group has its leotard stored", () => {
    const stored = ids.map((id) => {
      const { color, cut } = resolveLeotards(ids.map((each) => ({ id: each }))).get(id)!;
      return { id, color: color.base, cut: cut.id };
    });
    const all = resolveLeotards(stored);
    const without = resolveLeotards(stored.slice(3).reverse());
    for (const { id } of stored.slice(3)) expect(key(without, id)).toBe(key(all, id));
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
    const shape = (variant: string | null) => resolveLeotards([{ id: ids[0], variant }]).get(ids[0])!.shape;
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
    expect(short("Lucía Vega Ruiz", "Lucía Gil", "Noa Campos")).toEqual(["Lucía Vega", "Lucía Gil", "Noa"]);
    expect(short("Lucía García López", "Lucía García Ruiz")).toEqual(["Lucía García López", "Lucía García Ruiz"]);
  });

  it("copes with a missing surname, extra spaces and two people with the same name", () => {
    expect(short("Lucía", "  Lucía   Gil ")).toEqual(["Lucía", "Lucía Gil"]);
    expect(short("Ana Gil", "Ana Gil")).toEqual(["Ana Gil", "Ana Gil"]);
  });

  it("never cuts a Spanish name at its particle", () => {
    expect(short("Lucía de la Fuente", "Lucía del Río")).toEqual(["Lucía de la Fuente", "Lucía del Río"]);
    expect(short("María José Ruiz", "María del Mar Soto")).toEqual(["María José", "María del Mar"]);
    expect(["Lucía de Frutos", "María de la O", "María del Mar Soto"].map(initials)).toEqual(["LF", "MO", "MM"]);
  });

  it("takes the initials from the first two words", () => {
    expect(["Noa Campos Ruiz", "Ángela", "élia ñáñez", ""].map(initials)).toEqual(["NC", "Á", "ÉÑ", ""]);
  });
});

describe("what the server takes from the browser", () => {
  it("is only components: any other export of a client file arrives as a function that throws", () => {
    const root = join(process.cwd(), "src/components/club");
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file));
    const isClient = (path: string) => /^\s*"use client"/.test(readFileSync(path, "utf8"));
    const resolve = (from: string, target: string) =>
      [".ts", ".tsx"].map((end) => join(dirname(join(root, from)), target) + end).find((path) => existsSync(path));
    const wrong = files
      .filter((file) => !isClient(join(root, file)))
      .flatMap((file) =>
        [...readFileSync(join(root, file), "utf8").matchAll(/import \{([^}]+)\} from "(\.[^"]+)"/g)].flatMap(([, names, target]) => {
          const path = resolve(file, target!);
          if (!path || !isClient(path)) return [];
          return names!
            .split(",")
            .map((name) => name.trim())
            .filter((name) => name && !name.startsWith("type ") && !/^[A-Z][a-z]/.test(name))
            .map((name) => `${file}: ${name}`);
        })
      );
    expect(wrong).toEqual([]);
  });
});
