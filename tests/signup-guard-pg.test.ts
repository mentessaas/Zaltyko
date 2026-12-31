import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/db";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));
const exists = async (name: string) =>
  Boolean((await db.execute(sql`select to_regclass(${name}) as found`)).rows[0]!.found);
let familyInstalledHere = false;

const REFUSED = { error: { http_code: 429, message: "signup_limit_reached" } };

/** What Supabase sends, asked with its own role. */
async function ask(ip: string | null, email = `ci-${randomUUID()}@example.invalid`, provider = "email") {
  const event = JSON.stringify({ metadata: { ip_address: ip }, user: { email, app_metadata: { provider } } });
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role supabase_auth_admin`);
    return (await tx.execute(sql`select zaltyko.before_user_created(${event}::jsonb) as answer`)).rows[0]!.answer;
  });
}
const times = async (n: number, ip: string) => {
  const answers = [];
  for (let i = 0; i < n; i += 1) answers.push(await ask(ip));
  return answers;
};

describe.skipIf(!disposablePgEnabled)("the brake for robots at sign-up, on disposable PostgreSQL", () => {
  beforeAll(async () => {
    assertDisposablePostgres();
    if (!(await exists("zaltyko.organization_member_invitations"))) await candidate("20261105120000_canonical_team_access_candidate.sql");
    if (!(await exists("zaltyko.family_notices"))) {
      await candidate("20261114121500_family_access_notices_candidate.sql");
      familyInstalledHere = true;
    }
    await candidate("20261231160000_signup_guard_candidate.sql");
  });
  afterAll(async () => {
    if (!disposablePgEnabled) return;
    await db.execute(sql`drop function if exists zaltyko.before_user_created(jsonb)`);
    await db.execute(sql`drop table if exists zaltyko.signup_attempts`);
    if (familyInstalledHere)
      await db.execute(sql`drop table zaltyko.guardian_notification_preferences, zaltyko.family_notice_recipients,
        zaltyko.family_notices, zaltyko.guardian_access_invitations`);
  });

  it("lets ten in from one connection, refuses the next and leaves the others alone", async () => {
    expect(await times(10, "203.0.113.1")).toEqual(Array(10).fill({}));
    expect(await ask("203.0.113.1")).toEqual(REFUSED);
    expect(await ask("203.0.113.2")).toEqual({});
    await db.execute(sql`update zaltyko.signup_attempts set attempted_at = now() - interval '61 minutes'`);
    expect(await ask("203.0.113.1")).toEqual({});
  });

  it("counts right when they all come at once", async () => {
    const answers = await Promise.all(Array.from({ length: 25 }, () => ask("203.0.113.3")));
    expect(answers.filter((answer) => JSON.stringify(answer) === "{}")).toHaveLength(10);
  });

  it("takes a house with IPv6 as one connection", async () => {
    for (let i = 1; i <= 10; i += 1) expect(await ask(`2001:db8:1:2::${i}`)).toEqual({});
    expect(await ask("2001:db8:1:2:ffff::1")).toEqual(REFUSED);
    expect(await ask("2001:db8:1:3::1")).toEqual({});
  });

  it("always lets in whoever a club invited, and whoever comes from Google", async () => {
    const club = await seedAcademy("FRENO");
    const invited = `ci-invited-${randomUUID()}@example.invalid`;
    const hash = randomUUID().replaceAll("-", "").repeat(2);
    await db.execute(sql`
      insert into zaltyko.organization_member_invitations
        (organization_id, normalized_email, role, status, invitee_given_name, invitee_family_name, token_sha256, invited_by_member_id, expires_at)
      values (${club.organizationId}::uuid, ${invited}, 'coach', 'pending', 'Prueba', 'Prueba', ${hash}, ${club.owner.memberId}::uuid, now() + interval '1 day')
    `);
    await times(10, "203.0.113.4");
    expect(await ask("203.0.113.4")).toEqual(REFUSED);
    expect(await ask("203.0.113.4", ` ${invited.toUpperCase()} `)).toEqual({});
    expect(await ask("203.0.113.4", undefined, "google")).toEqual({});
    await db.execute(sql`update zaltyko.organization_member_invitations set expires_at = now() - interval '1 minute' where normalized_email = ${invited}`);
    expect(await ask("203.0.113.4", invited)).toEqual(REFUSED);
  });

  it("lets somebody in when it does not understand the question, and keeps no address", async () => {
    expect(await ask("not an address")).toEqual({});
    expect(await ask(null)).toEqual({});
    await ask("203.0.113.5");
    const rows = JSON.stringify((await db.execute(sql`select * from zaltyko.signup_attempts`)).rows);
    expect(rows).not.toContain("203.0.113");
    await db.execute(sql`update zaltyko.signup_attempts set attempted_at = now() - interval '25 hours'`);
    await ask("203.0.113.6");
    expect((await db.execute(sql`select count(*)::int as n from zaltyko.signup_attempts`)).rows[0]!.n).toBe(1);
  });

  it("is closed to whoever is not Supabase", async () => {
    for (const role of ["anon", "authenticated"]) {
      const { rows } = await db.execute(sql`
        select has_function_privilege(${role}, 'zaltyko.before_user_created(jsonb)', 'execute') as asks,
          has_table_privilege(${role}, 'zaltyko.signup_attempts', 'select') as reads`);
      expect(rows[0]).toEqual({ asks: false, reads: false });
    }
  });
});
