import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { afterEach, describe, expect, it, vi } from "vitest";

/** Zaltyko on a server of our own (docs/deployment/self-hosting.md). */
async function config(selfHosted: string | undefined) {
  vi.resetModules();
  vi.stubEnv("ZALTYKO_SELF_HOSTED", selfHosted ?? "");
  const loaded = (await import("../next.config.mjs")).default as { output?: string; experimental?: { trustHostHeader?: boolean } };
  return { output: loaded.output, trusts: loaded.experimental?.trustHostHeader };
}

afterEach(() => vi.unstubAllEnvs());

describe("a server of our own", () => {
  it("changes the build only when it is asked for, so that Vercel stays as it was", async () => {
    expect(await config(undefined)).toEqual({ output: undefined, trusts: undefined });
    expect(await config("1")).toEqual({ output: undefined, trusts: undefined });
    expect(await config("true")).toEqual({ output: "standalone", trusts: true });
  });

  it("keeps the patch that tells a request its real address", () => {
    // Without it every change is refused with «Origen de la solicitud no válido». A new version of Next needs the patch again.
    const server = readFileSync(createRequire(import.meta.url).resolve("next/dist/server/next-server.js"), "utf8");
    expect(server).toContain("const initUrl = this.nextConfig.experimental.trustHostHeader ? `https://${req.headers.host");
    // middleware.ts gets its address by another road.
    expect(server).toContain("url = `${this.nextConfig.experimental.trustHostHeader ? `https://${params.request.headers.host");
    // And the build does not drop the setting on its way to the packaged server.
    const build = readFileSync(createRequire(import.meta.url).resolve("next/dist/build/index.js"), "utf8");
    expect(build).toContain("trustHostHeader: _ciinfo.hasNextSupport || config.experimental.trustHostHeader === true");
  });

  it("leaves every file of keys out of the image", () => {
    expect(readFileSync(".dockerignore", "utf8").split("\n")).toEqual(expect.arrayContaining([".env*", "**/.env*", ".git", ".vercel"]));
    expect(readFileSync("docker/prod/Dockerfile", "utf8")).not.toMatch(/ARG (?!NEXT_PUBLIC_)/);
  });
});
