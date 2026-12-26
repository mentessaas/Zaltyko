import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CLUB_COLORS } from "@/lib/club-ui/design";

const root = fileURLToPath(new URL("..", import.meta.url));

function pngSize(relativePath: string) {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  const file = readFileSync(path);
  expect(file.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return {
    width: file.readUInt32BE(16),
    height: file.readUInt32BE(20),
    bytes: file.byteLength,
  };
}

describe("brand asset contract", () => {
  it("keeps mobile and PWA assets branded, sized, and non-placeholder", () => {
    expect(pngSize("mobile/assets/icon.png")).toMatchObject({ width: 1024, height: 1024 });
    expect(pngSize("mobile/assets/adaptive-icon.png")).toMatchObject({ width: 1024, height: 1024 });
    // Only the mark: the phone paints the ground, by day and at night.
    expect(pngSize("mobile/assets/splash.png")).toMatchObject({ width: 512, height: 512 });
    expect(pngSize("mobile/assets/splash-dark.png")).toMatchObject({ width: 512, height: 512 });
    expect(pngSize("mobile/assets/notification-icon.png")).toMatchObject({ width: 96, height: 96 });

    for (const asset of [
      "mobile/assets/icon.png",
      "mobile/assets/adaptive-icon.png",
      "mobile/assets/splash.png",
      "mobile/assets/notification-icon.png",
    ]) {
      expect(statSync(`${root}${asset}`).size, asset).toBeGreaterThan(1000);
    }
  });

  it("uses real asset paths in the manifest and push fallbacks", () => {
    const manifest = JSON.parse(readFileSync(`${root}public/manifest.json`, "utf8")) as {
      background_color: string;
      theme_color: string;
      start_url: string;
      icons: Array<{ src: string }>;
    };
    // The blue of the brand (the same as `viewport.themeColor` of the root layout) on white (DESIGN.md).
    expect(manifest.background_color).toBe(CLUB_COLORS.light.bg);
    expect(manifest.theme_color).toBe(CLUB_COLORS.light.go);
    expect(readFileSync(`${root}src/app/layout.tsx`, "utf8")).toContain(`themeColor: "${CLUB_COLORS.light.go}"`);
    // From the home screen each person goes to her own place, not to the public site.
    expect(manifest.start_url).toBe("/auth/redirect");
    for (const icon of manifest.icons) {
      expect(statSync(`${root}public${icon.src}`)).toBeTruthy();
    }

    const source = readFileSync(`${root}src/hooks/use-push-notifications.ts`, "utf8");
    expect(source).toContain('/icons/icon-192.png');
    expect(source).not.toContain("icon-192x192.png");
  });
});
