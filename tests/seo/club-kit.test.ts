import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { parseAthleteImportFile } from "@/modules/athlete-import/application/athlete-import-file";
import { deriveImportMapping } from "@/modules/athlete-import/domain/athlete-import-rows";
import { ESSENTIAL_PUBLIC_ROUTES } from "@/lib/launch/essential-routes";
import { isBlogSlug, loadBlogPost } from "@/lib/seo/blog";
import { parseBlocks } from "@/lib/seo/blog-blocks";
import { KIT_FILES, KIT_PATH } from "@/lib/seo/club-kit";

const folder = path.join(process.cwd(), "public", KIT_PATH);
const read = (file: string) => readFileSync(path.join(folder, file));

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const day2027 = (text: string) => {
  const [day, month] = text.split(" de ");
  return Date.UTC(2027, MONTHS.indexOf(month), Number(day));
};

describe("free club kit", () => {
  it("offers exactly the files of the folder, each with a live guide", () => {
    expect(readdirSync(folder).sort()).toEqual(KIT_FILES.map(({ file }) => file).sort());
    expect(ESSENTIAL_PUBLIC_ROUTES).toContain(KIT_PATH);
    for (const { guide } of KIT_FILES) expect(isBlogSlug(guide.replace("/blog/", "")), guide).toBe(true);
  });

  it("the roster is read by the importer as it is, with every column recognised", () => {
    const parsed = parseAthleteImportFile(new Uint8Array(read("lista-gimnastas.xlsx")));
    expect(parsed.format).toBe("xlsx");
    expect(parsed.rows).toHaveLength(3);
    const mapping = deriveImportMapping(parsed.headers);
    expect(Object.values(mapping).filter((column) => column !== null).sort()).toEqual(parsed.headers.map((_, index) => index));
  });

  it("no sheet stores a formula with an error", () => {
    for (const { file } of KIT_FILES.filter(({ format }) => format === "Excel")) {
      const book = XLSX.read(read(file), { cellFormula: true });
      for (const name of book.SheetNames)
        for (const [address, value] of Object.entries(book.Sheets[name]))
          if (!address.startsWith("!")) expect((value as XLSX.CellObject).t, `${file} ${name} ${address}`).not.toBe("e");
    }
  });

  it("the licence dates are 15 days before the entry dates", async () => {
    const post = (await loadBlogPost("es", "calendario-rfeg-2027-licencias-inscripciones"))!;
    const rows = parseBlocks(post.content).flatMap((block) => (block.type === "table" ? block.rows : []));
    // The Word checklist repeats the same dates from scripts/club-kit/build.py.
    const script = readFileSync(path.join(process.cwd(), "scripts/club-kit/build.py"), "utf8");
    const printed = [...script.matchAll(/^    \["([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)"\],$/gm)];
    expect(rows).toHaveLength(10);
    expect(printed).toHaveLength(7);
    const pairs = [...rows.map(([name, , entry, licence]) => [name, licence, entry]), ...printed.map(([, name, licence, entry]) => [name, licence, entry])];
    for (const [name, licence, entry] of pairs) expect((day2027(entry) - day2027(licence)) / 86_400_000, name).toBe(15);
    const published = new Set(rows.map(([, dates, entry, licence]) => [licence, entry, dates].join("|")));
    for (const [, name, licence, entry, dates] of printed) expect(published, name).toContain([licence, entry, dates].join("|"));
  });
});
