import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/**
 * This repository is public. A real password or key written in any tracked file
 * (notes in `vault/` too) is a leaked one: redacting it is not enough, it has to
 * be changed. The failure names the place and never prints the value.
 */
const MADE_UP = /^(?:\[.*\]|<.*>|\$.*|x+|\*+|p|pass|password|secret|placeholder|synthetic)$/i;

function matches(pattern: string) {
  const { status, stdout, stderr } = spawnSync("git", ["grep", "-InoE", "-e", pattern], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  // 1 is «nothing found»; anything above means that the search itself failed.
  if (status !== 0 && status !== 1) throw new Error(`git grep failed: ${stderr}`);
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [, place, value] = /^(.+?:\d+):(.*)$/.exec(line)!;
      return { place, value };
    });
}

const role = (jwt: string) => {
  try {
    return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString()).role;
  } catch {
    return null;
  }
};

describe("a public repository", { timeout: 60_000 }, () => {
  it("has no password of a Supabase database", () => {
    const found = matches("postgres(ql)?://[^[:space:]:/@]+:[^[:space:]@]+@[^[:space:]/@]*supabase\\.com?")
      .filter(({ value }) => !MADE_UP.test(/^postgres(?:ql)?:\/\/[^:]+:(.+)@/.exec(value)![1]))
      .map(({ place }) => place);
    expect(found).toEqual([]);
  });

  it("has no key that skips the permissions of the database", () => {
    const jwts = matches("eyJ[A-Za-z0-9_-]{15,}\\.eyJ[A-Za-z0-9_-]{15,}\\.[A-Za-z0-9_-]{15,}")
      .filter(({ value }) => role(value) === "service_role");
    const secrets = matches("(sb_secret_|sk_live_|rk_live_)[A-Za-z0-9_]{20,}");
    expect([...jwts, ...secrets].map(({ place }) => place)).toEqual([]);
  });
});
