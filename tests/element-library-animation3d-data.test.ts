import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { loadElementDataFiles } from "@/modules/element-library/domain/data-files";
import { elementAnimation3dSchema } from "@/modules/element-library/animation3d/types";

const ROOT = process.cwd();
const DATA_ROOT = join(ROOT, "src/modules/element-library/data");

function animationFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return animationFiles(path);
    return entry.name.endsWith(".json") ? [path] : [];
  });
}

describe("animaciones 3D del catálogo", () => {
  it("valida cada clip, su clave de catálogo y el límite de tamaño", () => {
    const catalog = loadElementDataFiles();
    const catalogKeys = new Set(catalog.flatMap((file) => file.elements.map((element) => `${file.edition}:${element.elementKey}`)));
    const files = animationFiles(DATA_ROOT).filter((file) => file.includes(`${join("", "animaciones3d")}/`));

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const parsed = elementAnimation3dSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
      expect(parsed.success, file).toBe(true);
      if (!parsed.success) continue;
      expect(file.split("/").at(-1), file).toBe(`${parsed.data.elementKey}.json`);
      expect(catalogKeys.has(`${parsed.data.edition}:${parsed.data.elementKey}`), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThanOrEqual(120_000);
    }
  });
});
