import { statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DEMO_GUIDES, guideFile, type DemoGuideId } from "@/components/demo/club/guides";

describe("the videos of the demo", () => {
  it.each(Object.keys(DEMO_GUIDES) as DemoGuideId[])("%s has its film and its cover", (id) => {
    for (const kind of ["mp4", "jpg"] as const) {
      expect(statSync(join(process.cwd(), "public", guideFile(id, kind))).size).toBeGreaterThan(10_000);
    }
  });
});
