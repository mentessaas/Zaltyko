import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  BOWS, FACES, FIRST_BOY_LOOK, FIRST_COACH_LOOK, FIRST_LOOK, GLASSES, HAIR_COLORS, HAIR_STYLES, readCoachLook, readLook, SKIN_TONES,
} from "@/lib/gymnast-avatar/look";

describe("what a girl chooses for her gymnast", () => {
  it("keeps a whole choice and nothing that came with it", () => {
    expect(readLook({ ...FIRST_LOOK, name: "Alma" })).toEqual(FIRST_LOOK);
  });

  it.each([null, "coleta", [], {}, { ...FIRST_LOOK, hair: "x" }, { ...FIRST_LOOK, skin: undefined }, { ...FIRST_LOOK, bow: 1 }])(
    "does not take %j",
    (value) => expect(readLook(value)).toBeNull()
  );

  it("never offers a body, nor names a people", () => {
    const words = [...HAIR_STYLES, ...HAIR_COLORS, ...SKIN_TONES, ...GLASSES, ...BOWS, ...FACES].map(({ name }) => name).join(" ");
    expect(words).not.toMatch(/cuerpo|peso|talla|altura|delgad|gord|europe|african|asi[aá]tic|latin/i);
    expect(Object.keys(FIRST_LOOK).sort()).toEqual(["bow", "glasses", "hair", "hairColor", "skin"]);
  });

  it("takes a coach for a coach, and never one for the other", () => {
    expect(readCoachLook({ ...FIRST_COACH_LOOK, name: "Marta" })).toEqual(FIRST_COACH_LOOK);
    expect(readCoachLook(FIRST_LOOK)).toBeNull();
    expect(readCoachLook({ ...FIRST_COACH_LOOK, face: "otra" })).toBeNull();
    expect(readLook(FIRST_COACH_LOOK)).toBeNull();
    expect(readLook(FIRST_BOY_LOOK)).toEqual(FIRST_BOY_LOOK);
  });

  it("has one id for each thing", () => {
    for (const list of [HAIR_STYLES, HAIR_COLORS, SKIN_TONES, GLASSES, BOWS, FACES]) {
      expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
    }
  });
});

describe.each([["cuerpo.bin", 300], ["adulto.bin", 360]])("the body in %s", (name, most) => {
  const file = join(process.cwd(), "public/gimnasta", name);
  const bytes = readFileSync(file);
  const header = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0)).toString("utf8")) as {
    count: number;
    index: number;
    bones: string[];
    skeleton: Array<[string, number, number[], number[]]>;
  };

  it("is light and whole", () => {
    expect(statSync(file).size).toBeLessThan(most * 1024);
    const arrays = [header.count * 6, header.count * 4, header.count * 4, header.count * 4, header.index * 2];
    const whole = arrays.reduce((sum, size) => sum + Math.ceil(size / 4) * 4, 4 + bytes.readUInt32LE(0));
    expect(bytes.length).toBe(whole);
    expect(header.count).toBeLessThan(65_536);
  });

  it("has every bone our movements need, each one after its parent", () => {
    const names = header.skeleton.map(([name]) => name);
    const moves = JSON.parse(readFileSync(join(process.cwd(), "public/gimnasta/movimientos.json"), "utf8")) as Record<string, { bones: string[] }>;
    for (const { bones } of Object.values(moves)) expect(names).toEqual(expect.arrayContaining(bones));
    expect(names).toEqual(expect.arrayContaining(header.bones));
    header.skeleton.forEach(([, parent], place) => expect(parent).toBeLessThan(place));
  });
});
