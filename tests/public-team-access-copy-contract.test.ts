import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const classesCopy = readFileSync(
  join(root, "src/app/(site)/modules/clases-horarios/page.tsx"),
  "utf8"
);

describe("public team access copy", () => {
  it("keeps coach assignment and attendance attributed honestly", () => {
    expect(classesCopy).toContain(
      "Cada clase tiene sus entrenadoras titulares y sus sesiones las heredan."
    );
    expect(classesCopy).toContain("queda marcada como sustitución");
    expect(classesCopy).toContain("Entrenadora titular por clase y sustituciones por sesión");
    expect(classesCopy).not.toContain("en preparación");
    expect(classesCopy).toContain(
      "La dirección registra la asistencia de cada sesión y consulta las marcas guardadas."
    );
    expect(classesCopy).not.toContain("Los entrenadores marcan presencias");
    expect(classesCopy).not.toContain("Consulta tu programación diaria");
    expect(classesCopy).not.toContain("lista de espera");
    expect(classesCopy).not.toMatch(/notifica al siguiente/i);
    expect(classesCopy).not.toContain("Los padres pueden justificar ausencias");
    expect(classesCopy).not.toContain("alerta sobre patrones de inasistencia");
    expect(classesCopy).not.toContain("Notificaciones automáticas de cambios");
    expect(classesCopy).not.toContain("disponibilidad real de cada horario");
    expect(classesCopy).not.toContain("Analiza qué horarios tienen mayor demanda");
    expect(classesCopy).not.toContain("inscripciones automáticas");
    expect(classesCopy).not.toContain("Calendario visual");
    expect(classesCopy).not.toContain("calendario visual intuitivo");
    expect(classesCopy).not.toContain("vistas diaria, semanal y mensual");
  });
});
