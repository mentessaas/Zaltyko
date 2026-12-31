import { describe, expect, it } from "vitest";

import { mergedScreenHref } from "@/lib/club-ui/merged-screens";

const organizationId = "80000000-0000-4000-8000-000000000001";
const locationId = "80000000-0000-4000-8000-000000000002";
const groupId = "80000000-0000-4000-8000-000000000003";

describe("the screens that repeated others", () => {
  it("lead to where that work is now, in the same club and site", () => {
    expect(mergedScreenHref("groups", { organizationId, locationId })).toBe(`/owner/club?organizationId=${organizationId}&locationId=${locationId}`);
    expect(mergedScreenHref("classes", { organizationId, locationId, groupId })).toBe(`/owner/calendar?organizationId=${organizationId}&locationId=${locationId}`);
    expect(mergedScreenHref("enrollments", { organizationId, status: "pending", page: "2" })).toBe(`/owner/athletes?organizationId=${organizationId}`);
  });

  it("opens the gymnasts of a group that was asked for", () => {
    expect(mergedScreenHref("groups", { organizationId, groupId })).toBe(`/owner/athletes?organizationId=${organizationId}&groupId=${groupId}`);
  });

  it("carries nothing it does not know", () => {
    expect(mergedScreenHref("groups", {})).toBe("/owner/club");
    expect(mergedScreenHref("classes", { organizationId: "x&next=//evil", locationId: [locationId] })).toBe("/owner/calendar");
  });
});
