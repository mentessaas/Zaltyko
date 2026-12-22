import { describe, expect, it } from "vitest";

import { ATHLETE_IMPORT_MAX_TEXT_BYTES, parsePastedAthletes } from "@/modules/athlete-import/application/athlete-import-file";
import { splitFullName } from "@/modules/athlete-import/domain/pasted-athletes";

const paste = (text: string, group: string | null = null) => {
  const file = parsePastedAthletes(new TextEncoder().encode(text), group);
  return {
    headers: file.headers,
    rows: file.rows.map((item) => [item.row, ...item.cells]),
    codes: (row: number) => (file.issues?.get(row) ?? []).map((item) => item.code),
    messages: (row: number) => (file.issues?.get(row) ?? []).map((item) => item.message).join(" "),
  };
};

describe("splitting a full name", () => {
  it.each([
    ["Lucía", "Lucía", ""],
    ["Ana López", "Ana", "López"],
    ["Ana López Ruiz", "Ana", "López Ruiz"],
    ["María José López Ruiz", "María José", "López Ruiz"],
    ["María del Mar López Gil", "María del Mar", "López Gil"],
    ["Ana de la Fuente Ruiz", "Ana", "de la Fuente Ruiz"],
  ])("%s", (full, givenName, familyName) => {
    expect(splitFullName(full)).toEqual({ givenName, familyName });
  });
});

describe("cells copied from Excel", () => {
  it("keeps a table with titles as it is", () => {
    const result = paste("Nombre\tApellidos\tFecha de nacimiento\tGrupo\r\nLucía\tPrueba\t15/03/2016\tAlevín\r\n");
    expect(result.headers).toEqual(["Nombre", "Apellidos", "Fecha de nacimiento", "Grupo"]);
    expect(result.rows).toEqual([[2, "Lucía", "Prueba", "15/03/2016", "Alevín"]]);
    expect(result.codes(2)).toEqual([]);
  });

  it("splits a single name column and says how", () => {
    const result = paste("Gimnasta\tGrupo\nLucía Pérez García\tAlevín\nSanz Gil, Bea\tInfantil");
    expect(result.headers).toEqual(["Nombre", "Apellidos", "Grupo"]);
    expect(result.rows).toEqual([
      [2, "Lucía", "Pérez García", "Alevín"],
      [3, "Bea", "Sanz Gil", "Infantil"],
    ]);
    expect(result.messages(2)).toContain("«Lucía» como nombre y «Pérez García» como apellidos");
    expect(paste("Apellidos y nombre\nPérez García María José").rows).toEqual([[2, "María José", "Pérez García"]]);
  });

  it("reads cells without titles, deciding the name columns for the whole table", () => {
    const result = paste(
      "Lucía\tPérez García\t15/03/2016\tAlevín\nMaría José\tSanz\t01/02/2015\tAlevín\nVera\tGil\t\tInfantil"
    );
    expect(result.rows).toEqual([
      [1, "Lucía", "Pérez García", "15/03/2016", "Alevín"],
      [2, "María José", "Sanz", "01/02/2015", "Alevín"],
      [3, "Vera", "Gil", "", "Infantil"],
    ]);
    expect(paste("Lucía Pérez\t15/03/2016\tAlevín").rows).toEqual([[1, "Lucía", "Pérez", "15/03/2016", "Alevín"]]);
  });
});

describe("a list written by hand", () => {
  it("drops chat stamps, bullets and emoji, and keeps the line numbers", () => {
    const result = paste(
      [
        "[12/9/26, 17:32:10] Marta Club: 1. Lucía Pérez García ✅",
        "",
        "12/9/26, 17:33 - Marta Club: 2) Ana López - 20/05/2018",
        "• Bea Sanz, Infantil",
      ].join("\n")
    );
    expect(result.rows).toEqual([
      [1, "Lucía", "Pérez García", "", ""],
      [3, "Ana", "López", "20/05/2018", ""],
      [4, "Bea", "Sanz", "", "Infantil"],
    ]);
  });

  it("does not store a contact without knowing whose it is, and says so", () => {
    const result = paste("Lucía Pérez, 600 11 22 33, marta@example.invalid");
    expect(result.rows).toEqual([[1, "Lucía", "Pérez", "", ""]]);
    expect(result.codes(1)).toEqual(["NAME_SPLIT", "CONTACT_NOT_IMPORTED"]);
    expect(result.messages(1)).toContain("600 11 22 33");
  });

  it("names every piece it leaves out", () => {
    const result = paste("Lucía Pérez, Alevín, talla 8");
    expect(result.rows).toEqual([[1, "Lucía", "Pérez", "", "Alevín"]]);
    expect(result.messages(1)).toContain("No se importa «talla 8»");
  });

  it("reads «surname, name» only when the group is already chosen", () => {
    expect(paste("Pérez García, Lucía", "Alevín").rows).toEqual([[1, "Lucía", "Pérez García", "", ""]]);
    expect(paste("Lucía Pérez, alevin", "Alevín").rows).toEqual([[1, "Lucía", "Pérez", "", "alevin"]]);
    // Without a group it is not guessed: the row will say that group does not exist.
    expect(paste("Pérez García, Lucía").rows).toEqual([[1, "Pérez", "García", "", "Lucía"]]);
  });

  it("stops a line that is a title and leaves a lone first name without surname", () => {
    const result = paste("Grupo Alevín:\nLucía");
    expect(result.codes(1)).toContain("LINE_IS_TITLE");
    expect(result.rows[1]).toEqual([2, "Lucía", "", "", ""]);
  });

  it("accepts titles separated by semicolons", () => {
    expect(paste("Nombre;Apellidos\nLucía;Prueba").rows).toEqual([[2, "Lucía", "Prueba"]]);
  });

  it("refuses nothing, too much and too many lines", () => {
    expect(() => paste("  \n \n")).toThrow("Pega al menos una gimnasta");
    expect(() => paste("a".repeat(ATHLETE_IMPORT_MAX_TEXT_BYTES + 1))).toThrow("demasiado largo");
    expect(() => paste(`Ana López\n${"a".repeat(1001)}`)).toThrow("La línea 2 es demasiado larga");
    expect(() => paste(Array.from({ length: 1001 }, (_, index) => `Ana Prueba${index}`).join("\n"))).toThrow("1001 filas");
  });
});
