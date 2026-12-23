import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getClubHome } from "@/modules/owner-dashboard/application/club-home";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { createCanonicalTeamInvitation } from "@/modules/staff/application/canonical-team-access";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, commandKey, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;
const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));

describe.skipIf(!disposablePgEnabled)("Club on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let north: string;
  let south: string;
  const undo: Array<() => Promise<unknown>> = [];

  /** Somebody of the team, with or without an account. */
  const record = async (givenName: string, familyName: string, memberId: string | null = null) => {
    const [person, profile] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${person}::uuid, ${academy.organizationId}::uuid, ${givenName}, ${familyName})`);
    await db.execute(sql`insert into zaltyko.staff_profiles (id, organization_id, person_id, member_id)
      values (${profile}::uuid, ${academy.organizationId}::uuid, ${person}::uuid, ${memberId}::uuid)`);
    return profile;
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_TEAM_ACCESS_ENABLED", "true");
    // The disposable replay has a minimal Auth. Only what is missing is added, and taken away at the end.
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if (!(await exists("auth.identities"))) {
      await db.execute(sql`create table auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
        user_id uuid not null, identity_data jsonb not null, provider text not null, unique (provider_id, provider))`);
      undo.push(() => db.execute(sql`drop table auth.identities`));
    }
    if (!(await exists("zaltyko.organization_member_invitations"))) await candidate("20261105120000_canonical_team_access_candidate.sql");
    if (!(await exists("zaltyko.class_template_staff"))) {
      await candidate("20261111180000_coach_assignment_candidate.sql");
      // As coach-assignment-pg.test.ts leaves the shared database.
      undo.push(() =>
        db.transaction(async (tx) => {
          await tx.execute(sql`drop table zaltyko.session_staff_overrides, zaltyko.class_template_staff`);
          await tx.execute(sql`grant select on table zaltyko.session_staff to authenticated`);
          await tx.execute(sql`alter table zaltyko.session_staff drop constraint if exists session_staff_profile_fk`);
          await tx.execute(sql`alter table zaltyko.session_staff add constraint session_staff_profile_fk
            foreign key (organization_id, staff_profile_id) references zaltyko.staff_profiles (organization_id, id) on delete restrict`);
        })
      );
    }

    academy = await seedAcademy("CLUB", 2);
    [north, south] = academy.locationIds as [string, string];
    await db.execute(sql`update zaltyko.organization_entitlements set plan_code = 'growth', source = 'contract', source_reference = 'ci-club'
      where organization_id = ${academy.organizationId}::uuid`);
    const base = await academy.group("Base", { locationId: north });
    await academy.group("Sur", { locationId: south });
    await academy.existingMembership(base, await academy.athlete("Alma"));

    const coach = await academy.member("coach", north);
    const marta = await record("Marta", "Gil", coach.memberId);
    const luz = await academy.member("coach", south);
    await record("Luz", "Rey", luz.memberId);
    await record("Eva", "Sanz");
    const monday = await academy.classTemplate("Lunes", { locationId: north });
    await academy.link(base, monday);
    await db.execute(sql`insert into zaltyko.class_template_staff (organization_id, class_template_id, staff_profile_id)
      values (${academy.organizationId}::uuid, ${monday}::uuid, ${marta}::uuid)`);
    for (const [locationId, familyName] of [[north, "Norte"], [south, "Sur"]] as const) {
      await createCanonicalTeamInvitation({
        organizationId: academy.organizationId,
        email: `ci-club-${randomUUID()}@example.invalid`,
        role: "coach",
        locationIds: [locationId],
        givenName: "Invitada",
        familyName,
        staffProfileId: null,
        actor: academy.owner,
        idempotencyKey: commandKey(),
      });
    }
  });
  afterAll(async () => {
    for (const step of undo.reverse()) await step();
    vi.unstubAllEnvs();
  });
  const home = async (actor: Actor) =>
    getClubHome(await resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId }), actor.userId);

  it("gives the owner her groups, her team, her plan and the data of the club", async () => {
    const seen = await home(academy.owner);
    expect(seen.missing).toEqual([]);
    expect(seen.groups.map(({ name, memberCount }) => [name, memberCount])).toEqual([["Base", 1], ["Sur", 0]]);
    // Nothing is said to be chosen until somebody chooses it.
    expect(seen.groups.every(({ look, chosen }) => look.color && look.cut && !chosen)).toBe(true);
    expect(seen.team!.people.map(({ name, role, you, account, groupIds }) => [name, role, you, account, groupIds.length])).toEqual([
      ["", "owner", true, true, 0],
      ["Marta Gil", "coach", false, true, 1],
      ["Luz Rey", "coach", false, true, 0],
      ["Eva Sanz", null, false, false, 0],
    ]);
    expect(seen.team!.invitations.map(({ name }) => name).sort()).toEqual(["Invitada Norte", "Invitada Sur"]);
    expect(seen.plan).toMatchObject({ name: "Club", gymnasts: 1 });
    expect(seen.academy?.locations).toHaveLength(2);
    // The screen does not need whom it was sent to.
    expect(JSON.stringify(seen)).not.toContain("example.invalid");
  });

  it("keeps a manager of one site to her groups and her team, without plan or data", async () => {
    const seen = await home(await academy.member("manager", south));
    expect(seen.missing).toEqual([]);
    expect(seen.groups.map(({ name }) => name)).toEqual(["Sur"]);
    expect(seen.sites.map(({ id }) => id)).toEqual([south]);
    expect(seen.team!.people.map(({ name }) => name)).toEqual(["Luz Rey"]);
    expect(seen.team!.invitations.map(({ name }) => name)).toEqual(["Invitada Sur"]);
    expect([seen.plan, seen.academy]).toEqual([null, null]);
  });

  it("does not offer a closed site for a new group", async () => {
    await db.execute(sql`update zaltyko.locations set is_active = false where id = ${south}::uuid`);
    try {
      expect((await home(academy.owner)).sites.map(({ id }) => id)).toEqual([north]);
    } finally {
      await db.execute(sql`update zaltyko.locations set is_active = true where id = ${south}::uuid`);
    }
  });

  it("lets no coach through the door of the direction", async () => {
    await expect(
      resolveOwnerScope({ userId: (await academy.member("coach", north)).userId, organizationId: academy.organizationId })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
