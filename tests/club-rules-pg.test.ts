import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getClubRules, readCourse, readRulesFor, saveClubRules } from "@/modules/club-rules/application/club-rules";
import { SPANISH_COURSE } from "@/modules/club-rules/domain/course";
import { NO_RULES } from "@/modules/club-rules/domain/rules";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const MINE = { start: 1, end: 11, ask: 10 };

describe.skipIf(!disposablePgEnabled)("the rules of a club, on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let other: Awaited<ReturnType<typeof seedAcademy>>;
  let group: string;
  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("RULES");
    other = await seedAcademy("RULES OTHER");
    group = await academy.group("Iniciación");
  }, 60_000);
  beforeEach(() => {
    vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());
  const save = (seen: string | null, rules: Parameters<typeof saveClubRules>[1]["rules"], of = academy) => saveClubRules(of.owner.userId, { organizationId: of.organizationId, seen, rules });

  it("begin with what is proposed, keep each change, and stay in their club", async () => {
    const start = await getClubRules(academy.organizationId);
    expect(start).toMatchObject({ seen: null, rules: NO_RULES, proposed: SPANISH_COURSE });
    expect(start.groups.map(({ id }) => id)).toContain(group);
    const rules = { course: MINE, off: ["amiga" as const], sports: { [group]: "gam" as const } };
    await save(null, rules);
    const now = await getClubRules(academy.organizationId);
    expect(now.rules).toEqual(rules);
    expect(await readCourse(db, academy.organizationId)).toEqual(MINE);
    const read = await readRulesFor(academy.organizationId, "ES");
    expect([read.course, read.off, read.sports.get(group)]).toEqual([MINE, ["amiga"], "gam"]);
    expect((await getClubRules(other.organizationId)).rules).toEqual(NO_RULES);
    // The answer that got lost and is sent again is not another change; an old page does not step on a new one.
    await save(null, rules);
    expect((await getClubRules(academy.organizationId)).seen).toBe(now.seen);
    await expect(save(null, NO_RULES)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(save(randomUUID(), NO_RULES)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await save(now.seen, NO_RULES);
    expect(await getClubRules(academy.organizationId)).toMatchObject({ rules: NO_RULES });
    const { rows } = await db.execute(sql`select count(*)::int as n from zaltyko.audit_log where organization_id = ${academy.organizationId}::uuid and target_type = 'club_rules'`);
    expect(rows[0]).toEqual({ n: 2 });
  });
  it("refuse the group of another club", async () => {
    await expect(save(null, { ...NO_RULES, sports: { [group]: "gr" } }, other)).rejects.toMatchObject({ code: "INVALID_RELATION" });
  });
  it("let only one of two that arrive at once in", async () => {
    const { seen } = await getClubRules(other.organizationId);
    const done = await Promise.allSettled([4, 5].map((ask) => save(seen, { ...NO_RULES, course: { ...SPANISH_COURSE, ask: ask + 5 } }, other)));
    expect(done.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });
  it("are as if they did not exist with the switch off", async () => {
    await save((await getClubRules(academy.organizationId)).seen, { ...NO_RULES, course: MINE });
    vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "false");
    expect(await readCourse(db, academy.organizationId)).toEqual(SPANISH_COURSE);
    expect(await readRulesFor(academy.organizationId, "CL")).toEqual({ course: null, off: [], sports: new Map() });
  });
});
