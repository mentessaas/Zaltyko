import { createHash, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Both are tested where they live. Their tables may not be in the shared database.
const available = vi.hoisted(() => ({ team: false, families: false }));
vi.mock("@/modules/staff/application/canonical-team-access", () => ({ isCanonicalTeamAccessAvailableCached: async () => available.team }));
vi.mock("@/modules/family-access/application/family-access-storage", () => ({ isFamilyAccessAvailableForPage: async () => available.families }));

import { db } from "@/db";
import { waitingInvitation } from "@/modules/staff/application/waiting-invitation";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) => (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;

describe.skipIf(!disposablePgEnabled)("the club that waits for whoever was invited, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  let name: string;
  const has = { team: false, families: false };
  const address = () => `invited-${randomUUID()}@example.invalid`;
  const hash = () => createHash("sha256").update(randomUUID()).digest("hex");
  const team = (email: string, expires = "1 day", revoked = false) => db.execute(sql`
    insert into zaltyko.organization_member_invitations (organization_id, normalized_email, role, invited_by_member_id, token_sha256, expires_at, invitee_given_name, invitee_family_name, status, revoked_by_member_id, revoked_at)
    values (${club.organizationId}::uuid, ${email}, 'coach', ${club.owner.memberId}::uuid, ${hash()}, now() + ${expires}::interval, 'Noelia', 'Prueba',
      ${revoked ? "revoked" : "pending"}, ${revoked ? club.owner.memberId : null}::uuid, ${revoked ? new Date().toISOString() : null}::timestamptz)`);
  const family = async (email: string) => {
    const [person, guardian] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${club.organizationId}::uuid, 'Raquel', 'Prueba')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardian}::uuid, ${club.organizationId}::uuid, ${person}::uuid)`);
    await db.execute(sql`insert into zaltyko.guardian_access_invitations (organization_id, guardian_id, normalized_email, token_sha256, expires_at) values (${club.organizationId}::uuid, ${guardian}::uuid, ${email}, ${hash()}, now() + interval '1 day')`);
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    has.team = await exists("zaltyko.organization_member_invitations");
    has.families = await exists("zaltyko.guardian_access_invitations");
    Object.assign(available, has);
    club = await seedAcademy("INVITED");
    name = String((await db.execute(sql`select name from zaltyko.organizations where id = ${club.organizationId}::uuid`)).rows[0]!.name);
  });

  it("says nothing to somebody nobody invited", async () => {
    expect(await waitingInvitation(address())).toBeNull();
  });

  // Where a table is not installed its answer is «nobody waits»: that is checked too, instead of skipping.
  it("names the club to a coach, however she wrote her address", async () => {
    const email = address();
    if (has.team) await team(email);
    expect(await waitingInvitation(`  ${email.toUpperCase()} `)).toEqual(has.team ? { club: name, to: "team" } : null);
  });

  it("names it to a mother, and with two waiting it says the last one", async () => {
    const email = address();
    if (has.team) await team(email);
    if (has.families) await family(email);
    expect(await waitingInvitation(email)).toEqual(has.families ? { club: name, to: "family" } : has.team ? { club: name, to: "team" } : null);
  });

  it("does not speak of one that is over or was taken back, nor of what is switched off", async () => {
    const [late, back, off] = [address(), address(), address()];
    if (has.team) await team(late, "-1 minute");
    if (has.team) await team(back, "1 day", true);
    expect([await waitingInvitation(late), await waitingInvitation(back)]).toEqual([null, null]);
    if (has.team) await team(off);
    available.team = false;
    expect(await waitingInvitation(off)).toBeNull();
    available.team = has.team;
  });
});
