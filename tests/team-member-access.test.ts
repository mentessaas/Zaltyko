import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { canChangeMemberAccess, type TeamInviterAuthority } from "@/modules/staff/domain/team-access-contract";

const viewer = (role: TeamInviterAuthority["role"], locationIds: string[] | null = null) => ({ memberId: "me", role, locationIds });
const member = (role: "owner" | "admin" | "manager" | "coach", locationIds: string[] | null = ["north"], id = "her") => ({ id, role, locationIds });

describe("whose access somebody may take away and give back", () => {
  it("is whoever she could invite, and an administrator only for the owner", () => {
    const allowed = (who: ReturnType<typeof viewer>) =>
      (["owner", "admin", "manager", "coach"] as const).filter((role) => canChangeMemberAccess(who, member(role)));
    expect(allowed(viewer("owner"))).toEqual(["admin", "manager", "coach"]);
    expect(allowed(viewer("admin"))).toEqual(["manager", "coach"]);
    expect(allowed(viewer("manager"))).toEqual(["coach"]);
    expect(allowed(viewer("manager", ["north"]))).toEqual(["coach"]);
  });

  it("is never her own, whatever she is", () => {
    for (const role of ["owner", "admin", "manager"] as const)
      expect(canChangeMemberAccess(viewer(role), member(role, null, "me"))).toBe(false);
  });

  it("asks coordination for every site of the coach, not for one of them", () => {
    const north = viewer("manager", ["north"]);
    expect(canChangeMemberAccess(north, member("coach", ["north"]))).toBe(true);
    for (const sites of [["south"], ["north", "south"], [], null]) expect(canChangeMemberAccess(north, member("coach", sites))).toBe(false);
  });
});

/**
 * Taking the access away is one word in one column, so every read of the team
 * has to ask for it. One that does not is counted here with why it lets nobody
 * in: a new one fails this test until somebody has looked at it.
 */
const WITHOUT_ASKING: Record<string, [reads: number, why: string]> = {
  "src/app/owner/subscription/page.tsx": [1, "asks in the list of conditions written above the query"],
  "src/modules/athlete-progress/application/athlete-progress/reads.ts": [1, "names of who wrote something, also of who left"],
  "src/modules/skill-levels/application/skill-levels/access.ts": [1, "names of who wrote something, also of who left"],
  "src/modules/coach-assignment/application/coach-assignment/queries.ts": [1, "the name of who changed a class, also of who left"],
  "src/modules/coach-assignment/application/coach-assignment/access.ts": [1, "turns a refusal that has already happened into a 404"],
  "src/modules/coach-assignment/application/coach-assignment/warnings.ts": [1, "the sites of who was authorized in the same transaction"],
  "src/modules/assistant/application/people.ts": [1, "names to hide before a notice leaves, also of who left"],
  "src/modules/habitual-use/application/academy-journeys.ts": [1, "counts accounts that never had a club, for the super admin"],
  "src/modules/saas-billing/application/first-clubs.ts": [2, "whether a person has had her free months, also in a club she has left: it opens nothing"],
  "src/modules/saas-billing/application/contract-confirmation-email.ts": [1, "the email of who signed that contract"],
  "src/modules/coach-account/application/coach-profile.ts": [2, "where she coaches or did, for her own curriculum: it opens nothing, and who answers has to be active"],
  "src/modules/data-rights/application/account-erasure.ts": [2, "erases an account, in whatever state it is"],
  "src/modules/data-rights/application/canonical-academy-return.ts": [1, "the copy of everything the academy has"],
  "src/modules/staff/application/canonical-team-access.ts": [4, "the list of the team, the seats of the plan, who already has one, and one that asks after a condition"],
  "src/modules/staff/application/member-access.ts": [3, "the access that is being taken away or given back"],
};

describe("every read of the team", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : /\.tsx?$/u.test(name) ? [path] : [];
    });
  /** From the name of the table to the end of its query. */
  const reads = (text: string) =>
    [...text.matchAll(/(?:from|join|update)\s+zaltyko\.organization_members\b|(?:from|[jJ]oin)\(\s*organizationMembers\b/gu)].map(
      ({ 0: found, index }) => text.slice(index, index + 700).split(found.includes("zaltyko") ? "`" : ".limit(")[0]!
    );

  it("asks for an active access", () => {
    const silent = files("src").flatMap((path) => {
      const count = reads(readFileSync(path, "utf8")).filter(
        (query) => !/status\s*=\s*'active'|organizationMembers\.status,\s*"active"/u.test(query)
      ).length;
      return count ? [[path, count]] : [];
    });
    expect(Object.fromEntries(silent)).toEqual(
      Object.fromEntries(Object.entries(WITHOUT_ASKING).map(([path, [count]]) => [path, count]))
    );
  });
});
