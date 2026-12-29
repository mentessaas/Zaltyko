// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { sampleClub } from "../mobile/tools/sync-demo.mjs";

describe("the sample club inside the app", () => {
  it("is the one of the web", async () => {
    // Out of date? `node mobile/tools/sync-demo.mjs` makes it again.
    expect(readFileSync("mobile/lib/demo/sample-club.js", "utf8")).toBe(await sampleClub());
  }, 30_000);
});
