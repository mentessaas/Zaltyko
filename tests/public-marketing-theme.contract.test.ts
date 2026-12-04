import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("public marketing dark mode", () => {
  it("keeps module pages readable in dark mode", () => {
    const files = [
      "src/app/(site)/modules/components/ModuleHero.tsx",
      "src/app/(site)/modules/components/ModuleSections.tsx",
      "src/components/motion/Marquee.tsx",
    ];
    for (const file of files) expect(readFileSync(file, "utf8")).toContain("dark:");
    // La barra pública es siempre de tapiz oscuro con texto blanco, en claro y
    // en oscuro, así que no necesita variante dark: propia.
    const navbar = readFileSync("src/app/(site)/Navbar.tsx", "utf8");
    expect(navbar).toContain("mat-field-deep");
    expect(navbar).toContain("text-white");
  });
});
