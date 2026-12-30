/**
 * O4 · Importación de gimnastas: columnas, mapeo y validación fila a fila.
 * Todos los datos son sintéticos.
 */
import { describe, expect, it } from "vitest";

import {
  ATHLETE_IMPORT_TEMPLATE_HEADERS,
  athleteDuplicateKey,
  athleteImportIssuesCsv,
  athleteImportTemplateCsv,
  deriveImportMapping,
  monthlyFeeColumn,
  escapeCsvCell,
  mappingProblems,
  nameKey,
  parseImportDate,
  parseImportEmail,
  parseImportPhone,
  parseRelationship,
  validateImportRow,
} from "@/modules/athlete-import/domain/athlete-import-rows";

const TODAY = "2026-11-11";
const TEMPLATE_HEADERS = [
  "Nombre",
  "Apellidos",
  "Fecha de nacimiento",
  "Grupo",
  "Nombre del tutor",
  "Apellidos del tutor",
  "Email del tutor",
  "Teléfono del tutor",
  "Parentesco",
];

describe("mapeo de columnas", () => {
  it("reconoce la plantilla tal cual", () => {
    expect(deriveImportMapping(TEMPLATE_HEADERS)).toEqual({
      givenName: 0,
      familyName: 1,
      dateOfBirth: 2,
      group: 3,
      guardianGivenName: 4,
      guardianFamilyName: 5,
      guardianEmail: 6,
      guardianPhone: 7,
      guardianRelationship: 8,
    });
  });

  it("reconoce variantes sin tildes, en mayúsculas y en otro orden, y deja fuera lo desconocido", () => {
    const mapping = deriveImportMapping(["APELLIDOS", "  nombre ", "F. Nacimiento", "Observaciones", "Móvil", "Correo"]);
    expect(mapping).toMatchObject({
      givenName: 1,
      familyName: 0,
      dateOfBirth: 2,
      group: null,
      guardianPhone: 4,
      guardianEmail: 5,
    });
  });

  it("entiende las columnas del adulto como las titula un club", () => {
    for (const adult of ["Madre/padre", "Madre o padre", "Padre / Madre", "MADRE", "Nombre de la madre", "Persona de contacto", "Tutor/a", "Responsable"]) {
      const mapping = deriveImportMapping(["Nombre", "Grupo", adult, "Teléfono madre", "Correo de contacto", "Cuota"]);
      expect([mapping.guardianGivenName, mapping.guardianPhone, mapping.guardianEmail], adult).toEqual([2, 3, 4]);
    }
    for (const phone of ["Tlf.", "Móvil", "WhatsApp", "Celular", "Tfno"]) expect(deriveImportMapping(["Nombre", phone]).guardianPhone, phone).toBe(1);
  });

  it("con una columna para cada uno, no mezcla a la madre con el teléfono o el correo del padre", () => {
    const pick = (...headers: string[]) => {
      const { guardianGivenName, guardianFamilyName, guardianEmail, guardianPhone } = deriveImportMapping(["Nombre", ...headers]);
      return [guardianGivenName, guardianFamilyName, guardianEmail, guardianPhone].map((at) => (at ? headers[at - 1] : null));
    };
    expect(pick("Madre", "Padre", "Teléfono padre", "Teléfono madre", "Correo padre")).toEqual(["Madre", null, null, "Teléfono madre"]);
    expect(pick("Padre", "Apellidos madre", "Móvil madre", "Email del padre", "Teléfono")).toEqual(["Padre", null, "Email del padre", "Teléfono"]);
    // Sin decir de quién es el nombre, el correo y el teléfono son de la misma persona.
    expect(pick("Tutor", "Correo padre", "Teléfono madre", "Teléfono padre")).toEqual(["Tutor", null, "Correo padre", "Teléfono padre"]);
    expect(pick("Madre/padre", "Teléfono madre", "Correo padre")).toEqual(["Madre/padre", null, "Correo padre", null]);
  });

  it("explica las columnas obligatorias que faltan y las repetidas", () => {
    const mapping = deriveImportMapping(["Nombre", "Grupo"]);
    // Como en el alta manual, solo el nombre y los apellidos son obligatorios.
    expect(mappingProblems(mapping, 2)).toEqual(["Falta la columna obligatoria «Apellidos»."]);
    expect(mappingProblems({ ...mapping, familyName: 0, dateOfBirth: 1 }, 2)).toEqual([
      "La misma columna no puede ser «Nombre» y «Apellidos».",
      "La misma columna no puede ser «Fecha de nacimiento» y «Grupo».",
    ]);
    expect(mappingProblems({ ...mapping, familyName: 7, dateOfBirth: 1, group: null }, 2)).toEqual([
      "La columna elegida para «Apellidos» no existe en el fichero.",
    ]);
  });
});

describe("the column with what each one pays", () => {
  const at = (...headers: string[]) => monthlyFeeColumn(headers, deriveImportMapping(headers));
  it("is found by its title, and what is not each month is not taken for it", () => {
    expect([at("Nombre", "Apellidos", "Cuota"), at("Nombre", "Mensualidad (€)"), at("Nombre", "Cuota mensual"), at("Nombre", "Cuota", "Mensualidad")]).toEqual([2, 1, 1, 2]);
    expect([at("Nombre", "Matrícula"), at("Nombre", "Cuota anual"), at("Nombre", "Cuota pagada"), at("Nombre", "Grupo"), at("Cuota inscripción", "Precio maillot", "Cuota federación")]).toEqual([null, null, null, null, null]);
  });
});

describe("fechas, emails, teléfonos y parentesco", () => {
  it.each([
    ["15/03/2016", "2016-03-15"],
    ["5/3/2016", "2016-03-05"],
    ["05-03-2016", "2016-03-05"],
    ["05.03.2016", "2016-03-05"],
    ["2016-03-05", "2016-03-05"],
  ])("acepta %s", (value, expected) => {
    expect(parseImportDate(value, TODAY)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ["05/03/16", "DATE_YEAR_AMBIGUOUS"],
    ["31/02/2016", "DATE_INVALID"],
    ["marzo 2016", "DATE_INVALID"],
    ["01/01/1899", "DATE_OUT_OF_RANGE"],
    ["12/11/2026", "DATE_IN_FUTURE"],
  ])("rechaza %s con %s", (value, code) => {
    expect(parseImportDate(value, TODAY)).toMatchObject({ ok: false, code });
  });

  it("normaliza el email y rechaza los inválidos o con prefijo de fórmula", () => {
    expect(parseImportEmail("  Tutora@Example.INVALID ")).toBe("tutora@example.invalid");
    expect(parseImportEmail("sin-arroba")).toBeNull();
    expect(parseImportEmail("=cmd@example.invalid")).toBeNull();
  });

  it("lee el teléfono como lo escribe un club, con el país del club, y lo guarda con su prefijo", () => {
    for (const written of ["612345678", "612 345 678", "612-34-56-78", "612.345.678", "(612) 345 678", "+34 612 345 678", "0034612345678", "34612345678", " +34612345678 "]) {
      expect(parseImportPhone(written, "ES"), written).toBe("+34612345678");
    }
    expect(parseImportPhone("952 12 34 56", "ES")).toBe("+34952123456");
    expect(parseImportPhone("55 1234 5678", "MX")).toBe("+525512345678");
    expect(parseImportPhone("+33 6 12 34 56 78", "ES")).toBe("+33612345678");
    // Dos números en la misma casilla: vale el primero que se entienda.
    expect(parseImportPhone("612345678 / 623456789", "ES")).toBe("+34612345678");
  });

  it("no inventa un prefijo cuando no lo puede saber", () => {
    expect(parseImportPhone("612345678", "AR")).toBeNull();
    expect(parseImportPhone("612345678", null)).toBeNull();
    expect(parseImportPhone("600", "ES")).toBeNull();
    expect(parseImportPhone("123456789", "ES")).toBeNull();
    expect(parseImportPhone("llamar a la abuela", "ES")).toBeNull();
    expect(parseImportPhone("+34 12", "ES")).toBeNull();
  });

  it("traduce el parentesco escrito en español", () => {
    expect(parseRelationship("Madre")).toBe("parent");
    expect(parseRelationship("PADRE")).toBe("parent");
    expect(parseRelationship("Tutora legal")).toBe("legal_guardian");
    expect(parseRelationship("Familia de acogida")).toBe("foster_guardian");
    expect(parseRelationship("Abuela")).toBe("other");
    expect(parseRelationship("Vecina")).toBeNull();
  });
});

describe("validación de una fila", () => {
  const mapping = deriveImportMapping(TEMPLATE_HEADERS);

  it("normaliza una fila completa sin avisos", () => {
    const row = validateImportRow(
      ["  Lucía ", "Sintética  Prueba", "15/03/2016", "Iniciación", "Marta", "Prueba", "Marta@Example.invalid", "+34600111222", "Madre"],
      mapping,
      2,
      TODAY
    );
    expect(row).toEqual({
      row: 2,
      givenName: "Lucía",
      familyName: "Sintética Prueba",
      dateOfBirth: "2016-03-15",
      group: "Iniciación",
      guardian: {
        givenName: "Marta",
        familyName: "Prueba",
        email: "marta@example.invalid",
        phone: "+34600111222",
        relationship: "parent",
      },
      issues: [],
    });
  });

  it("señala cada campo que falta o no es válido, con mensajes en español", () => {
    const row = validateImportRow(["", "=HYPERLINK(\"x\")", "32/01/2016", "", "", "", "no-es-email", "600", ""], mapping, 7, TODAY);
    expect(row.issues.map((item) => [item.severity, item.field, item.code])).toEqual([
      ["error", "givenName", "REQUIRED"],
      ["error", "familyName", "FORMULA_LIKE"],
      ["error", "dateOfBirth", "DATE_INVALID"],
      ["error", "guardianGivenName", "REQUIRED"],
      ["error", "guardianFamilyName", "REQUIRED"],
      ["warning", "guardianEmail", "EMAIL_NOT_READ"],
      ["warning", "guardianPhone", "PHONE_NOT_READ"],
      ["warning", "guardianRelationship", "RELATIONSHIP_DEFAULT"],
    ]);
    expect(row.issues[0]!.message).toBe("Falta el nombre.");
  });

  it("un teléfono o un correo mal escritos no dejan fuera a la gimnasta: se dice cuál no se guarda", () => {
    const row = validateImportRow(["Ana", "Prueba", "2015-01-20", "", "Marta", "Prueba", "marta@", "61234", "Madre"], mapping, 3, TODAY, "ES");
    expect(row.guardian).toMatchObject({ givenName: "Marta", familyName: "Prueba", email: null, phone: null });
    expect(row.issues.map(({ severity, code }) => [severity, code])).toEqual([["warning", "EMAIL_NOT_READ"], ["warning", "PHONE_NOT_READ"]]);
    expect(row.issues[0]!.message).toBe("El correo «marta@» no está completo: no se guarda. Ponlo después en su ficha.");
    expect(row.issues[1]!.message).toBe("El teléfono «61234» no está completo: no se guarda. Ponlo después en su ficha.");
  });

  it("parte el nombre completo del tutor si no hay columna de apellidos, con aviso", () => {
    const row = validateImportRow(
      ["Ana", "Prueba", "2015-01-20", "", "Marta Prueba Sintética", "", "", "", "Vecina"],
      mapping,
      3,
      TODAY
    );
    expect(row.guardian).toMatchObject({ givenName: "Marta", familyName: "Prueba Sintética", relationship: "other" });
    expect(row.issues.map((item) => item.code)).toEqual(["GUARDIAN_NAME_SPLIT", "RELATIONSHIP_OTHER"]);
    expect(row.issues.every((item) => item.severity === "warning")).toBe(true);
  });

  it("la fecha de nacimiento es opcional, como en el alta manual, con aviso", () => {
    const row = validateImportRow(["Ana", "Prueba", "", "", "", "", "", "", ""], mapping, 5, TODAY);
    expect(row.dateOfBirth).toBeNull();
    expect(row.issues).toEqual([
      expect.objectContaining({ severity: "warning", field: "dateOfBirth", code: "DATE_MISSING" }),
    ]);
  });

  it("rechaza nombres con prefijos de fórmula, también de ancho completo o tubería", () => {
    for (const name of ["=1+1", "+cmd", "@SUM(A1)", "-2", "|calc", "\uFF1D1+1", "\uFF0Bcmd"]) {
      const row = validateImportRow([name, "Prueba", "", "", "", "", "", "", ""], mapping, 6, TODAY);
      expect(row.issues.map((item) => item.code), name).toContain("FORMULA_LIKE");
    }
  });

  it("sin datos de tutor no crea tutor", () => {
    const row = validateImportRow(["Ana", "Prueba", "2015-01-20", "", "", "", "", "", ""], mapping, 4, TODAY);
    expect(row.guardian).toBeNull();
    expect(row.issues).toEqual([]);
  });

  it("no deja vacía la clave de nombres en otros alfabetos", () => {
    expect(nameKey("Анна")).toBe("анна");
    expect(nameKey("李 小龍")).toBe("李 小龍");
    expect(athleteDuplicateKey({ givenName: "Анна", familyName: "Петрова", dateOfBirth: "2016-03-15" })).not.toBe(
      athleteDuplicateKey({ givenName: "Мария", familyName: "Петрова", dateOfBirth: "2016-03-15" })
    );
    expect(nameKey("ＬＵＣÍＡ")).toBe("lucia");
  });

  it("compara duplicados sin mayúsculas, tildes ni signos", () => {
    expect(athleteDuplicateKey({ givenName: "Lucía", familyName: "Sintética-Prueba", dateOfBirth: "2016-03-15" })).toBe(
      athleteDuplicateKey({ givenName: "LUCIA", familyName: "sintetica prueba", dateOfBirth: "2016-03-15" })
    );
    expect(athleteDuplicateKey({ givenName: "Lucía", familyName: "Prueba", dateOfBirth: "2016-03-15" })).not.toBe(
      athleteDuplicateKey({ givenName: "Lucía", familyName: "Prueba", dateOfBirth: "2016-03-16" })
    );
  });
});

describe("ficheros que genera la pantalla", () => {
  it("la plantilla solo trae los títulos, con el formato de la fecha, BOM y punto y coma", () => {
    expect(athleteImportTemplateCsv()).toBe(
      "\uFEFFNombre;Apellidos;Fecha de nacimiento (DD/MM/AAAA);Grupo;Nombre del tutor;Apellidos del tutor;" +
        'Email del tutor;Teléfono del tutor;Parentesco\r\n'
    );
  });

  it("los títulos de la plantilla, con su texto entre paréntesis, se reconocen al importar", () => {
    expect(deriveImportMapping(Object.values(ATHLETE_IMPORT_TEMPLATE_HEADERS))).toEqual(deriveImportMapping(TEMPLATE_HEADERS));
    expect(deriveImportMapping(["Nombre", "Apellidos", "Teléfono (móvil)"]).guardianPhone).toBe(2);
  });

  it("neutraliza las fórmulas al reexportar y entrecomilla separadores", () => {
    expect(escapeCsvCell("=1+1")).toBe("'=1+1");
    expect(escapeCsvCell("+34600000000")).toBe("'+34600000000");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("|calc")).toBe("'|calc");
    expect(escapeCsvCell("\uFF1D1+1")).toBe("'\uFF1D1+1");
    expect(escapeCsvCell("Pérez; García")).toBe('"Pérez; García"');
    expect(escapeCsvCell('Dice "hola"')).toBe('"Dice ""hola"""');
    const report = athleteImportIssuesCsv([
      { row: 5, values: { givenName: "=cmd", familyName: "Prueba", dateOfBirth: null, group: null }, messages: ["Error"] },
    ]);
    expect(report).toContain("5;'=cmd;Prueba;;;Error");
  });
});
