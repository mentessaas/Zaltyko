import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { canSetUp, getSetupGroups, getSetupResult, missingSetupStep } from "@/modules/owner-dashboard/application/club-setup";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("setting a club up on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "true");
    academy = await seedAcademy("ALTA", 2);
  });
  afterAll(() => void vi.unstubAllEnvs());
  const scope = (actor: Actor) => resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId });

  it("goes on from the right step by what the club already has", async () => {
    const owner = await scope(academy.owner);
    expect(await missingSetupStep(owner)).toBe("lista");
    expect(await getSetupResult(owner)).toEqual({ gymnasts: 0, groups: 0, without: [], first: null });

    const base = await academy.group("Base 1");
    await academy.group("Mini");
    const alma = await academy.athlete("Alma");
    await academy.existingMembership(base, alma);
    expect(await missingSetupStep(owner)).toBe("horario");
    expect((await getSetupGroups(owner)).groups.map(({ name, memberCount, classIds, waiting, today }) => [name, memberCount, classIds, waiting, today])).toEqual([
      ["Base 1", 1, [], 1, academy.today], ["Mini", 0, [], 0, academy.today],
    ]);

    const monday = await academy.classTemplate("Clase de Base");
    await academy.link(base, monday);
    await db.execute(sql`insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${monday}::uuid, 'cancelled', now() + interval '1 hour', now() + interval '2 hours'),
             (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${monday}::uuid, 'scheduled', now() + interval '3 days', now() + interval '3 days 1 hour')`);
    // The class exists and nobody is in its list yet: it was left halfway.
    expect(await missingSetupStep(owner)).toBe("horario");
    expect((await getSetupGroups(owner)).groups.map(({ classIds, waiting }) => [classIds, waiting])).toEqual([[[monday], 1], [[], 0]]);
    await db.execute(sql`insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
      values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${alma}::uuid, ${monday}::uuid, 'active', '2026-09-01', 'owner')`);
    expect(await missingSetupStep(owner)).toBeNull();
    expect((await getSetupGroups(owner)).groups.map(({ waiting }) => waiting)).toEqual([0, 0]);
    // The cancelled one is not the first list.
    expect(await getSetupResult(owner)).toMatchObject({
      gymnasts: 1, groups: 2, without: ["Mini"], first: { groupName: "Base 1", today: false, look: { cut: expect.anything() } },
    });
  });

  it("puts first what the club trains first, and offers no timetable without its switch", async () => {
    const other = await seedAcademy("ALTA RITMICA");
    const profiles = (await db.execute(sql`select id::text, discipline_key from zaltyko.sport_profiles where country_code = 'ES'`)).rows as Array<{ id: string; discipline_key: string }>;
    for (const { id, discipline_key } of profiles) {
      const role = discipline_key === "rhythmic" ? "primary" : "additional";
      await db.execute(sql`with sport as (
          insert into zaltyko.organization_sports (organization_id, country_code, sport_profile_id, role)
          values (${other.organizationId}::uuid, 'ES', ${id}::uuid, ${role}::zaltyko.organization_sport_role) returning id)
        insert into zaltyko.programs (organization_id, name, status, kind, organization_sport_id)
        select ${other.organizationId}::uuid, ${discipline_key === "rhythmic" ? "Gimnasia rítmica" : "Gimnasia artística"}, 'active', 'gymnastics_sport', id from sport`);
    }
    const seen = await resolveOwnerScope({ userId: other.owner.userId, organizationId: other.organizationId });
    expect((await getSetupGroups(seen)).programs.map(({ name }) => name)).toEqual(["Gimnasia rítmica", "Gimnasia artística"]);
    await other.existingMembership(await other.group("Base"), await other.athlete("Alma"));
    expect(await missingSetupStep(seen)).toBe("horario");
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "false");
    expect(await missingSetupStep(seen)).toBeNull();
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "true");
  });

  it("does not see the club next door", async () => {
    const other = await seedAcademy("ALTA VECINA");
    const seen = await resolveOwnerScope({ userId: other.owner.userId, organizationId: other.organizationId });
    expect(await missingSetupStep(seen)).toBe("lista");
    expect((await getSetupGroups(seen)).groups).toEqual([]);
    await expect(scope(other.owner)).rejects.toMatchObject({ code: expect.any(String) });
  });

  it("is only for the owner or the administration with every site", async () => {
    expect(canSetUp(await scope(academy.owner))).toBe(true);
    expect(canSetUp(await scope(await academy.member("admin")))).toBe(true);
    for (const actor of [await academy.member("manager"), await academy.member("admin", academy.locationIds[1])]) {
      const seen = await scope(actor);
      expect(canSetUp(seen)).toBe(false);
      expect(await missingSetupStep(seen)).toBeNull();
    }
  });
});
