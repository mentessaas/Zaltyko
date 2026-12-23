import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), skills: vi.fn() }));
vi.mock("@/db", () => ({ db: { execute: mocks.execute } }));
vi.mock("@/modules/skill-levels/application/skill-level-service", () => ({ getAthleteSkills: mocks.skills }));

import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
vi.mock("@/modules/owner-directory/application/looks", () => ({ getAcademyLooks: async () => new Map() }));

import { getAthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import { directoryAccess, searchTerms } from "@/modules/owner-directory/application/access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const scope = (role: "owner" | "admin" | "manager" | "coach", mode: "all" | "selected", selected: string | null): OwnerScope => ({
  organization: { id: "org", name: "Club", defaultCurrency: "EUR" },
  member: { id: "member", role, locationScopeMode: mode },
  locations: [{ id: "north", name: "Norte" }, { id: "south", name: "Sur" }],
  selectedLocationId: selected,
  canViewOrganizationAggregate: role !== "coach" && mode === "all",
});
const coach = scope("coach", "selected", "north");
const row = (locationId: string | null) => ({
  athleteId: "a1",
  name: "Lucía",
  givenName: "Lucía",
  familyName: "Pérez",
  dateOfBirth: "2016-03-15",
  isActive: true,
  groups: locationId ? [{ groupId: "g1", locationId }] : [],
  classes: [],
  attendance: [],
});

beforeEach(() => {
  mocks.execute.mockReset().mockResolvedValue({ rows: [row("north")] });
  mocks.skills.mockReset();
});

describe("who sees what", () => {
  it.each([
    [scope("owner", "all", null), { wholeAcademy: true, canSeeFamily: true, canSeeMoney: true }],
    [scope("owner", "all", "north"), { wholeAcademy: false, canSeeFamily: true, canSeeMoney: true }],
    [scope("admin", "selected", "north"), { wholeAcademy: false, canSeeFamily: false, canSeeMoney: true }],
    [scope("manager", "all", null), { wholeAcademy: true, canSeeFamily: true, canSeeMoney: false }],
    [scope("coach", "all", "north"), { wholeAcademy: false, canSeeFamily: false, canSeeMoney: false }],
  ])("case %#", (input, expected) => {
    expect(directoryAccess(input)).toMatchObject(expected);
  });

  it("folds the search like the database does", () => {
    expect(searchTerms("  Núñez   LUCÍA ")).toEqual(["nunez", "lucia"]);
    expect(searchTerms("a b c d e f g")).toHaveLength(6);
  });
});

describe("levels in the record", () => {
  it("summarises each track from the site where she trains", async () => {
    mocks.skills.mockResolvedValue({
      templates: [
        {
          template: { id: "t1", name: "Base", discipline: "artistic_female" },
          levels: [{ id: "l1", name: "Nivel 1" }, { id: "l2", name: "Nivel 2" }],
          currentLevelId: "l2",
          overallPercent: 60,
          readyToPass: true,
          finished: false,
        },
      ],
    });
    const record = await getAthleteRecord(coach, { athleteId: "a1", userId: "u1" });
    expect(mocks.skills).toHaveBeenCalledWith({
      actor: { userId: "u1", memberId: "member" },
      athleteId: "a1",
      query: { organizationId: "org", locationId: "north" },
    });
    expect(record.levels).toEqual([
      { templateId: "t1", name: "Base", discipline: "artistic_female", currentLevel: "Nivel 2", overallPercent: 60, readyToPass: true, finished: false },
    ]);
    expect(record.athlete).not.toHaveProperty("dateOfBirth");
    // A coach's record never even asks for families or money.
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it("opens without levels when they are off or she trains nowhere, and hides no other failure", async () => {
    mocks.skills.mockRejectedValueOnce(new OperationalError("FEATURE_NOT_AVAILABLE", "Niveles apagados", 503));
    expect((await getAthleteRecord(coach, { athleteId: "a1", userId: "u1" })).levels).toBeNull();
    mocks.skills.mockRejectedValueOnce(new Error("connection lost"));
    await expect(getAthleteRecord(coach, { athleteId: "a1", userId: "u1" })).rejects.toThrow("connection lost");
    mocks.skills.mockClear();
    mocks.execute.mockResolvedValue({ rows: [row(null)] });
    expect((await getAthleteRecord(coach, { athleteId: "a1", userId: "u1" })).levels).toBeNull();
    expect(mocks.skills).not.toHaveBeenCalled();
  });
});
