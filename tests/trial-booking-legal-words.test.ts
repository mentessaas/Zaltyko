import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("the legal texts say what a trial booking keeps, and whose it is", () => {
  const policy = readFileSync("src/app/politica-privacidad/page.tsx", "utf8");
  const booking = policy.split("\n").find((line) => line.includes("Si pides una clase de prueba en la página de un club"))!;
  for (const words of ["ese club recibe", "año de nacimiento", "si ha hecho gimnasia antes", "la disciplina", "lista de espera", "pídeselo al club"]) expect(booking).toContain(words);
  expect(readFileSync("src/app/contrato-datos/page.tsx", "utf8")).toContain("la disciplina, el día reservado y su lugar en la lista de espera");
});
