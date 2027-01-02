import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("the legal texts say what a camp keeps, whose it is and until when", () => {
  const policy = readFileSync("src/app/politica-privacidad/page.tsx", "utf8");
  const camp = policy.split("\n").find((line) => line.includes("Si apuntas a alguien a un campus de un club"))!;
  for (const words of ["ese club recibe", "año de nacimiento", "si has pagado", "a los 3 días", "a los 7 días", "30 días después", "pídeselo al club"]) expect(camp).toContain(words);
  expect(readFileSync("src/app/contrato-datos/page.tsx", "utf8")).toContain("Quien se apunta a un campus");
});
