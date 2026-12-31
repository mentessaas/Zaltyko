import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("the policy says what Brevo counts, and the sender asks for nothing more", () => {
  const policy = readFileSync("src/app/politica-privacidad/page.tsx", "utf8");
  expect(policy).toContain("llevan una imagen invisible y enlaces que pasan por Brevo");
  expect(policy).toContain("No guardamos quién lo hace.");
  // The day this is true, the sentence is not.
  expect(readFileSync("src/lib/brevo.ts", "utf8")).toContain("contactPixelTrackingConsent: false");
});
