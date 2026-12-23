import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Both are tested where they live. Their tables may not be in the shared database.
const available = vi.hoisted(() => ({ team: false, families: false }));
vi.mock("@/modules/staff/application/canonical-team-access", () => ({
  isCanonicalTeamAccessAvailableCached: async () => available.team,
}));
vi.mock("@/modules/family-access/application/family-access-storage", () => ({
  isFamilyAccessAvailableForPage: async () => available.families,
}));

import { db } from "@/db";
import { getClubNextSteps } from "@/modules/owner-dashboard/application/club-next-step";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;

describe.skipIf(!disposablePgEnabled)("what the club has not set up yet, on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  const steps = async (actor: Actor) =>
    getClubNextSteps(await resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId }));
  /** Days of the month without fees on her mind are not the same in every run. */
  const withoutFees = async (actor: Actor) => (await steps(actor)).filter((step) => step !== "cuotas");

  const list = async (daysAgo: number) => {
    const org = sql`${academy.organizationId}::uuid`;
    const site = sql`${academy.locationIds[0]}::uuid`;
    const [athlete, lesson] = [await academy.athlete("Alma"), await academy.classTemplate(`Clase ${daysAgo}`)];
    const [enrollment, session] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.enrollments (id, organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
      values (${enrollment}::uuid, ${org}, ${site}, ${athlete}::uuid, ${lesson}::uuid, 'active', '2026-01-01', 'owner')`);
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${session}::uuid, ${org}, ${site}, ${lesson}::uuid, 'scheduled', now() - make_interval(days => ${daysAgo}, hours => 2), now() - make_interval(days => ${daysAgo}, hours => 1))`);
    await db.execute(sql`insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
      values (${org}, ${site}, ${session}::uuid, ${enrollment}::uuid, ${athlete}::uuid, 'present', ${academy.owner.memberId}::uuid)`);
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    available.team = await exists("zaltyko.organization_member_invitations");
    available.families = await exists("zaltyko.guardian_access_invitations");
    academy = await seedAcademy("SIGUIENTE PASO");
  });

  it("says nothing before the first list, and then offers the team and, in the second week, the families", async () => {
    expect(await steps(academy.owner)).toEqual([]);

    await list(1);
    const team = available.team ? ["equipo"] : [];
    expect(await withoutFees(academy.owner)).toEqual(team);

    await list(9);
    // Nobody has an email yet: there is nobody to invite.
    expect(await withoutFees(academy.owner)).toEqual(team);
    const guardian = randomUUID();
    const person = randomUUID();
    const org = sql`${academy.organizationId}::uuid`;
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${org}, 'Laura', 'Vidal')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardian}::uuid, ${org}, ${person}::uuid)`);
    await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
      values (${org}, ${guardian}::uuid, 'email', 'laura@example.invalid', 'laura@example.invalid', true)`);
    expect(await withoutFees(academy.owner)).toEqual([...team, ...(available.families ? ["familias"] : [])]);

    // A family that is already in, and a coach: nothing left of either.
    const coach = await academy.member("coach");
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${coach.userId}::uuid where id = ${guardian}::uuid`);
    expect(await withoutFees(academy.owner)).toEqual([]);
  });

  it("offers the fees only around the change of month, and until there is one", async () => {
    const day = Number(academy.today.slice(8));
    const now = day >= 20 || day <= 5;
    expect((await steps(academy.owner)).includes("cuotas")).toBe(now);
  });

  it("is only for who sets the club up, and never reads the club next door", async () => {
    for (const actor of [await academy.member("manager"), await academy.member("coach", academy.locationIds[0])]) {
      const seen = await resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId, surface: "coach_operations" });
      expect(await getClubNextSteps(seen)).toEqual([]);
    }
    const other = await seedAcademy("SIGUIENTE PASO VECINA");
    const seen = await resolveOwnerScope({ userId: other.owner.userId, organizationId: other.organizationId });
    expect(await getClubNextSteps(seen)).toEqual([]);
  });
});
