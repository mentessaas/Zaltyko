import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** A tag can be moved to other code by whoever takes over an action; a commit cannot. Dependabot keeps them up to date. */
describe("the actions of the workflows", () => {
  const folder = join(process.cwd(), ".github/workflows");
  const used = readdirSync(folder)
    .filter((name) => /\.ya?ml$/.test(name))
    .flatMap((name) => [...readFileSync(join(folder, name), "utf8").matchAll(/^\s*(?:-\s*)?uses:\s*(.+)$/gm)].map(([, action]) => `${name}: ${action.trim()}`));

  it("are fixed to a commit, with the version it was", () => {
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter((line) => !/: (?:\.\/\S+|[\w./-]+@[0-9a-f]{40} # v\d\S*)$/.test(line))).toEqual([]);
  });
});
