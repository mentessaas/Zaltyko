import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  ELEMENT_DATA_DIR,
  loadBatchRecords,
  loadEditionFiles,
  loadElementDataFiles,
} from "@/modules/element-library/domain/data-files";
import { ELEMENT_DATA_NOTICE, type ElementRecord } from "@/modules/element-library/domain/element-library";
import { BODY_GROUPS } from "@/components/element-library/format";
import { ELEMENT_SEED_FILE_PATTERN, renderElementSeedSql } from "@/modules/element-library/domain/seed-sql";

/**
 * Los archivos de datos de la biblioteca son la fuente de verdad (ADR-0029
 * §1.5): este test exige que cada semilla candidata sea exactamente lo que
 * genera scripts/element-library/build-seed.ts, que cada tanda tenga su
 * registro y su semilla, y que no haya URL de terceros ni marcas ajenas.
 * Funciona igual sin ningún archivo de elementos ni semilla.
 */

const ROOT = process.cwd();
const CANDIDATES_DIR = "docs/deployment/candidates";
const FORBIDDEN = ["youtube", "http", "upgradegymnastics", "gympro"];

const editions = loadEditionFiles();
const files = loadElementDataFiles();
const batches = loadBatchRecords();

const seedFiles = readdirSync(join(ROOT, CANDIDATES_DIR))
  .filter((name) => name.includes("_element_catalog_seed_"))
  .sort();

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/** Claves por tanda: "<edición>#<tanda>" → claves y aparatos. */
function elementsByBatch() {
  const map = new Map<string, { edition: string; batch: number; keys: string[]; apparatus: Set<string> }>();
  for (const file of files) {
    for (const element of file.elements) {
      const id = `${file.edition}#${element.batch}`;
      const entry = map.get(id) ?? { edition: file.edition, batch: element.batch, keys: [], apparatus: new Set<string>() };
      entry.keys.push(element.elementKey);
      entry.apparatus.add(file.apparatus);
      map.set(id, entry);
    }
  }
  return map;
}

describe("data/editions.json", () => {
  it("las ediciones GAF, GAM y GR 2025-2028, publicadas, en ese orden", () => {
    expect(editions.map((edition) => edition.code)).toEqual(["fig-wag-2025-2028", "fig-mag-2025-2028", "fig-rg-2025-2028"]);
  });

  it("la edición de rítmica: el Código vigente desde el 1-04-2025 (erratas del 6-02-2025), con los grupos del cuerpo", () => {
    expect(editions[2]).toEqual({
      code: "fig-rg-2025-2028",
      discipline: "rhythmic",
      cycleStart: 2025,
      cycleEnd: 2028,
      title: "Código de Puntuación de Gimnasia Rítmica 2025-2028",
      documentUrl:
        "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20RG%20Code%20of%20Points%202025-2028%20-%20valid%20from%201st%20April%202025.pdf",
      coverDate: "2025-02-06",
      status: "published",
      // Los mismos nombres que enseña la pantalla.
      groups: { body: Object.entries(BODY_GROUPS).map(([key, label]) => ({ key, label })) },
    });
  });

  it("rítmica: el valor es el que dice su número, y ningún nombre se repite", () => {
    const { elements } = files.find((file) => file.edition === "fig-rg-2025-2028")!;
    const count = (group: string) => elements.filter((element) => element.group === group).length;
    expect({ saltos: count("1"), equilibrios: count("2"), rotaciones: count("3") }).toEqual({ saltos: 70, equilibrios: 36, rotaciones: 33 });
    for (const { figReference, group, valuePoints, name, shortName, description } of elements) {
      // 1.2105 es el salto 21 de valor 0,5: las dos últimas cifras son décimas.
      expect(figReference).toMatch(/^[123]\.\d{1,2}0\d$/);
      expect(figReference![0]).toBe(group);
      expect(Math.round(valuePoints! * 10), figReference).toBe(Number(figReference!.slice(-2)));
      expect(`${name} ${shortName} ${description}`, figReference).not.toMatch(/anillo|\baros?\b|código|fig\b/i);
    }
    expect(new Set(elements.map(({ name }) => name)).size).toBe(elements.length);
    expect(new Set(elements.map(({ shortName }) => shortName)).size).toBe(elements.length);
  });

  it("la edición GAF 2025-2028, publicada, con los grupos de salto", () => {
    const [wag] = editions;
    expect(wag).toMatchObject({
      code: "fig-wag-2025-2028",
      discipline: "artistic_female",
      cycleStart: 2025,
      cycleEnd: 2028,
      title: "Código de Puntuación de Gimnasia Artística Femenina 2025-2028",
      documentUrl: "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20WAG%20COP%202025-2028.pdf",
      coverDate: "2026-10-14",
      status: "published",
    });
    expect(wag.groups.vault).toEqual([
      { key: "1", label: "Sin mortal: paloma, Yamashita y rondada" },
      { key: "2", label: "Paloma y mortal" },
      { key: "3", label: "Tsukahara: paloma con 1/4–1/2 giro y mortal atrás" },
      { key: "4", label: "Yurchenko: rondada y mortal atrás" },
      { key: "5", label: "Rondada con 1/2 giro y mortal adelante" },
    ]);
  });

  it("la edición GAM 2025-2028, publicada, con los grupos de los seis aparatos", () => {
    const mag = editions[1];
    expect(mag).toMatchObject({
      code: "fig-mag-2025-2028",
      discipline: "artistic_male",
      cycleStart: 2025,
      cycleEnd: 2028,
      title: "Código de Puntuación de Gimnasia Artística Masculina 2025-2028",
      documentUrl: "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20MAG%20Code%20of%20Points%202025-2028.pdf",
      coverDate: "2026-11-16",
      status: "published",
    });
    expect(mag.groups.floor).toEqual([
      { key: "I", label: "Elementos sin acrobacia" },
      { key: "II", label: "Acrobacia adelante" },
      { key: "III", label: "Acrobacia atrás" },
      { key: "IV", label: "Mortal simple adelante o atrás con pirueta" },
    ]);
    expect(mag.groups.pommel_horse).toEqual([
      { key: "I", label: "Balanceos de una pierna y tijeras" },
      { key: "II", label: "Molinos y flairs" },
      { key: "III", label: "Desplazamientos" },
      { key: "IV", label: "Salidas" },
    ]);
    expect(mag.groups.rings).toEqual([
      { key: "I", label: "Kippe, balanceos y vuelos al pino" },
      { key: "II", label: "Fuerza y posiciones mantenidas" },
      { key: "III", label: "Balanceo a posición de fuerza" },
      { key: "IV", label: "Salidas" },
    ]);
    expect(mag.groups.vault).toEqual([
      { key: "I", label: "Paloma y mortal adelante con pirueta compleja" },
      { key: "II", label: "Paloma y mortal, con o sin pirueta simple, y dobles mortales adelante" },
      { key: "III", label: "Paloma lateral y Tsukahara, y dobles mortales atrás" },
      { key: "IV", label: "Entrada en rondada y mortal con pirueta compleja" },
      { key: "V", label: "Entrada en rondada con o sin pirueta simple, y dobles mortales" },
    ]);
    expect(mag.groups.parallel_bars).toEqual([
      { key: "I", label: "Elementos desde apoyo braquial" },
      { key: "II", label: "Elementos en apoyo o pasando por el apoyo en las dos barras" },
      { key: "III", label: "Balanceos largos en suspensión y balanceos por debajo" },
      { key: "IV", label: "Salidas" },
    ]);
    expect(mag.groups.high_bar).toEqual([
      { key: "I", label: "Balanceos largos en suspensión y giros" },
      { key: "II", label: "Elementos de vuelo" },
      { key: "III", label: "Elementos en barra y Adler" },
      { key: "IV", label: "Salidas" },
    ]);
  });
});

describe("semillas candidatas", () => {
  it("cada semilla se llama como debe y coincide con lo que genera el script", () => {
    for (const name of seedFiles) {
      const match = ELEMENT_SEED_FILE_PATTERN.exec(name);
      expect(match, name).not.toBeNull();
      if (!match) continue;
      const [, , code, batchText] = match;
      const edition = editions.find((candidate) => candidate.code === code);
      expect(edition, `${name}: edición en editions.json`).toBeDefined();
      if (!edition) continue;
      const expected = renderElementSeedSql(
        edition,
        files.filter((file) => file.edition === code),
        Number(batchText)
      );
      expect(readFileSync(join(ROOT, CANDIDATES_DIR, name), "utf8"), `${name}: regenera con el script`).toBe(expected);
    }
  });

  it("una sola semilla por tanda y ninguna tanda con elementos sin semilla", () => {
    const seeded = seedFiles.map((name) => {
      const match = ELEMENT_SEED_FILE_PATTERN.exec(name);
      return match ? `${match[2]}#${match[3]}` : name;
    });
    expect(new Set(seeded).size).toBe(seeded.length);
    for (const id of elementsByBatch().keys()) {
      expect(seeded, `semilla de ${id}`).toContain(id);
    }
  });
});

describe("registros de tanda", () => {
  it("cada tanda con elementos tiene su tandas/<n>.json válido con las mismas claves y aparatos", () => {
    const byBatch = elementsByBatch();
    for (const [id, entry] of byBatch) {
      const record = batches.find((candidate) => candidate.edition === entry.edition && candidate.batch === entry.batch);
      expect(record, `registro de ${id}`).toBeDefined();
      if (!record) continue;
      expect([...record.elementKeys].sort(), id).toEqual([...entry.keys].sort());
      expect([...record.apparatus].sort(), id).toEqual([...entry.apparatus].sort());
    }
    for (const record of batches) {
      expect(byBatch.has(`${record.edition}#${record.batch}`), `elementos de la tanda ${record.batch}`).toBe(true);
    }
  });
});

describe("sin URL de terceros ni marcas ajenas", () => {
  it("ni en los datos ni en las semillas (salvo el enlace oficial de la edición)", () => {
    const paths = [
      ...listFiles(join(ROOT, ELEMENT_DATA_DIR)),
      ...seedFiles.map((name) => join(ROOT, CANDIDATES_DIR, name)),
    ];
    for (const path of paths) {
      let text = readFileSync(path, "utf8");
      for (const edition of editions) text = text.split(edition.documentUrl).join("");
      const lower = text.toLowerCase();
      for (const word of FORBIDDEN) {
        expect(lower.includes(word), `${path} contiene «${word}»`).toBe(false);
      }
    }
  });
});

describe("lectura de archivos", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  const element = (overrides: Partial<ElementRecord> = {}): ElementRecord => ({
    elementKey: "vt_test_one",
    group: "1",
    valuePoints: 2.4,
    name: "Elemento de prueba",
    shortName: "Prueba",
    sourcePage: 1,
    sourceCheckedOn: "2026-11-19",
    draftedBy: "Claude",
    draftedOn: "2026-11-19",
    batch: 1,
    reviewStatus: "draft",
    ...overrides,
  });

  function fixture(dataFiles: Record<string, unknown>): string {
    const root = mkdtempSync(join(tmpdir(), "element-library-"));
    roots.push(root);
    const dataDir = join(root, ELEMENT_DATA_DIR);
    mkdirSync(join(dataDir, "fig-wag-2025-2028"), { recursive: true });
    writeFileSync(join(dataDir, "editions.json"), readFileSync(join(ROOT, ELEMENT_DATA_DIR, "editions.json")));
    for (const [name, content] of Object.entries(dataFiles)) {
      writeFileSync(join(dataDir, "fig-wag-2025-2028", name), JSON.stringify(content));
    }
    return root;
  }

  const vault = (elements: ElementRecord[]) => ({
    aviso: ELEMENT_DATA_NOTICE,
    edition: "fig-wag-2025-2028",
    apparatus: "vault",
    elements,
  });

  it("lee un archivo válido y una carpeta sin elementos", () => {
    expect(loadElementDataFiles(fixture({}))).toEqual([]);
    expect(loadElementDataFiles(fixture({ "vault.json": vault([element()]) }))).toHaveLength(1);
  });

  it("falla con un grupo que no está en editions.json", () => {
    expect(() => loadElementDataFiles(fixture({ "vault.json": vault([element({ group: "9" })]) }))).toThrow(/grupo 9/);
  });

  it("falla con una clave repetida en la edición", () => {
    expect(() => loadElementDataFiles(fixture({ "vault.json": vault([element(), element()]) }))).toThrow();
  });

  it("falla si el archivo no se llama como su aparato o la carpeta no es una edición", () => {
    expect(() => loadElementDataFiles(fixture({ "salto.json": vault([element()]) }))).toThrow(/vault\.json/);
    const withUnknownEdition = fixture({});
    mkdirSync(join(withUnknownEdition, ELEMENT_DATA_DIR, "fig-xyz-2025-2028"));
    expect(() => loadElementDataFiles(withUnknownEdition)).toThrow(/editions\.json/);
  });
});
