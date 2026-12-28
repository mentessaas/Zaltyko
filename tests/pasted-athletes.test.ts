import { describe, expect, it } from "vitest";

import { ATHLETE_IMPORT_MAX_TEXT_BYTES, parsePastedAthletes } from "@/modules/athlete-import/application/athlete-import-file";
import { splitFullName } from "@/modules/athlete-import/domain/pasted-athletes";

const paste = (text: string, chosenGroup: string | null = null, groupNames: string[] = []) => {
  const file = parsePastedAthletes(new TextEncoder().encode(text), { chosenGroup, groupNames });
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

  it("reads the list of a club as it is: mother or father, an ordinary telephone and what they pay", () => {
    const result = paste("Nombre\tGrupo\tMadre/padre\tTeléfono\tCuota\nVega Moreno Díaz\tPequeñas\tRaquel Díaz\t612 34 56 78\t35 €");
    expect(result.headers).toEqual(["Nombre", "Apellidos", "Grupo", "Madre/padre", "Teléfono", "Cuota"]);
    expect(result.rows).toEqual([[2, "Vega", "Moreno Díaz", "Pequeñas", "Raquel Díaz", "612 34 56 78", "35 €"]]);
    expect(result.codes(2)).toEqual(["NAME_SPLIT"]);
  });

  it("says how to keep a telephone that comes with nobody's name", () => {
    expect(paste("Nombre\tTeléfono\nVega Moreno Díaz\t612345678").messages(2)).toContain(
      "No se guarda «612345678»: falta de quién es. Añade en tu lista una columna «Madre o padre» con su nombre."
    );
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

  it("leaves a lone first name without surname", () => {
    expect(paste("Lucía\nAna López").rows[0]).toEqual([1, "Lucía", "", "", ""]);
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

describe("the lists of the approved design", () => {
  /** [given name, surnames, group] of every line. */
  const read = (text: string, chosen: string | null = null, groups: string[] = []) => {
    const file = parsePastedAthletes(new TextEncoder().encode(text), { chosenGroup: chosen, groupNames: groups });
    const at = (title: string) => file.headers.indexOf(title);
    return file.rows.map(({ cells }) => ["Nombre", "Apellidos", "Grupo"].map((title) => cells[at(title)] ?? ""));
  };

  it("surname first on every line, with no group", () => {
    expect(read("García López, Ana\nPérez Ruiz, Lucía\nSoto, Vera\nGil Mora, María José")).toEqual([
      ["Ana", "García López", ""],
      ["Lucía", "Pérez Ruiz", ""],
      ["Vera", "Soto", ""],
      ["María José", "Gil Mora", ""],
    ]);
  });

  it.each([
    ["Nombre\tApellidos\tGrupo\nAna\tGarcía\tBase 1", [["Ana", "García", "Base 1"]]],
    ["Apellidos\tNombre\tNivel\nGarcía López\tAna\tBase 1", [["Ana", "García López", "Base 1"]]],
    ["Apellidos;Nombre;Nivel\nGarcía López;Ana;Base 1", [["Ana", "García López", "Base 1"]]],
    ["Apellidos, Nombre, Clase\nGarcía López, Ana, Base 1", [["Ana", "García López", "Base 1"]]],
  ])("columns with titles: %j", (text, expected) => {
    expect(read(text)).toEqual(expected);
  });

  it("the same three columns without titles, in either order", () => {
    expect(read("Ana\tGarcía\tBase 1\nLucía\tPérez\tBase 1\nVera\tSoto\tBase 2\nEva\tGil\tBase 1")).toEqual([
      ["Ana", "García", "Base 1"],
      ["Lucía", "Pérez", "Base 1"],
      ["Vera", "Soto", "Base 2"],
      ["Eva", "Gil", "Base 1"],
    ]);
    expect(read("García López\tAna\tBase 1\nPérez Ruiz\tLucía\tBase 1\nSoto Mas\tVera\tBase 2")[0]).toEqual(["Ana", "García López", "Base 1"]);
    expect(read("García López, Ana, Base 1\nPérez Ruiz, Lucía, Base 1\nSoto Mas, Vera, Base 2")[2]).toEqual(["Vera", "Soto Mas", "Base 2"]);
  });

  it("dash, brackets and a title over the list", () => {
    expect(read("Ana García - Base 1\nLuz Mar (Mayores)\nPeques:\n- Ana Gil\n- Eva Mora (Mayores)\n*Tecnificación*\n1. Iris Font")).toEqual([
      ["Ana", "García", "Base 1"],
      ["Luz", "Mar", "Mayores"],
      ["Ana", "Gil", "Peques"],
      ["Eva", "Mora", "Mayores"],
      ["Iris", "Font", "Tecnificación"],
    ]);
  });

  it("three gymnasts in three groups: the second column is still the group", () => {
    const expected = [
      ["Ana", "García", "Base 1"],
      ["Lucía", "Pérez", "Base 2"],
      ["Vera", "Soto", "Rítmica"],
    ];
    expect(read("Ana García, Base 1\nLucía Pérez, Base 2\nVera Soto, Rítmica")).toEqual(expected);
    expect(read("Ana García\tBase 1\nLucía Pérez\tBase 2\nVera Soto\tRítmica")).toEqual(expected);
  });

  it("knows the academy's own group names, however unusual", () => {
    const text = "Ana García, Cometas\nLucía Pérez, Lunas\nVera Soto, Estrellas";
    expect(read(text, null, ["Cometas", "Lunas", "Estrellas"]).map((row) => row[2])).toEqual(["Cometas", "Lunas", "Estrellas"]);
    // A girl called Benjamín or Mini among many does not turn surnames into groups.
    const long = Array.from({ length: 9 }, (_, index) => `Apellido${"abcdefghi"[index]} Dos, Nombre${"abcdefghi"[index]}`).join("\n");
    expect(read(`${long}\nGarcía López, Benjamín`).at(-1)).toEqual(["Benjamín", "García López", ""]);
  });

  it("dates, years and phones between the columns", () => {
    const text = [
      "1. Ana\t15/03/2016\tGarcía\t+34 600 11 22 33\tBase 1",
      "2. Lucía\t2015\tPérez\t555 010 202\tBase 1",
      "3\tVera\t01-02-2014\tSoto\t\tBase 2",
    ].join("\n");
    const result = paste(text);
    expect(result.rows).toEqual([
      [1, "Ana", "García", "15/03/2016", "Base 1"],
      [2, "Lucía", "Pérez", "", "Base 1"],
      [3, "Vera", "Soto", "01-02-2014", "Base 2"],
    ]);
    expect(result.codes(2)).toEqual(["NAME_SPLIT", "CONTACT_NOT_IMPORTED", "BIRTH_YEAR_ONLY"]);
    expect(paste("Ana García 2016, Base 1").rows).toEqual([[1, "Ana", "García", "", "Base 1"]]);
  });

  it("the sample list of the prototype: whole names under «Nombre» and phones with no owner", () => {
    const text = "Nombre\tGrupo\tTeléfono\nAina Bosch\tMini\t555 010 201\nCarlota Riera\tBase A\t555 010 202";
    const result = paste(text);
    expect(result.headers).toEqual(["Nombre", "Apellidos", "Grupo"]);
    expect(result.rows).toEqual([
      [2, "Aina", "Bosch", "Mini"],
      [3, "Carlota", "Riera", "Base A"],
    ]);
    expect(result.messages(2)).toContain("No se guarda «555 010 201»");
  });

  it("a group alone on its line, other separators, and a greeting", () => {
    expect(read("Nivel 1\nAna García\nBase B2\nBenjamín López\nPeques\nEva Mora")).toEqual([
      ["Ana", "García", "Nivel 1"],
      ["Benjamín", "López", "Base B2"],
      ["Eva", "Mora", "Peques"],
    ]);
    expect(read("Cometas\nAna García", null, ["Cometas"])).toEqual([["Ana", "García", "Cometas"]]);
    expect(read("Ana García / Base 1\nLucía Pérez: Base 1")).toEqual([
      ["Ana", "García", "Base 1"],
      ["Lucía", "Pérez", "Base 1"],
    ]);
    const greeting = paste("Buenas, os paso la lista de hoy:\nAna García");
    expect(greeting.rows).toEqual([[2, "Ana", "García", "", ""]]);
    expect(greeting.messages(2)).toContain("No se importa «Buenas, os paso la lista de hoy»");
  });

  it("a chosen group wins over the title of the list, and says so once", () => {
    const result = paste("Peques:\nAna Gil\nEva Mora", "Infantil");
    expect(result.rows.map((row) => row[4])).toEqual(["", ""]);
    expect([result.messages(2).includes("No se importa «Peques»"), result.messages(3).includes("Peques")]).toEqual([true, false]);
  });
});
