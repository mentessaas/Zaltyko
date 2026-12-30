import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Only what is outside this database: Supabase says whose the token is, and nobody counts the requests.
vi.mock("@/lib/supabase/bearer-client", () => ({
  createBearerSupabaseClient: () => ({
    auth: {
      getUser: async (token: string) => ({
        data: { user: { id: JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()).sub } },
        error: null,
      }),
    },
  }),
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));

import { GET as appSession } from "@/app/api/v1/app/session/route";
import { GET as appToday } from "@/app/api/v1/app/today/route";
import { GET as appWeek } from "@/app/api/v1/app/week/route";
import { GET as sessionCoachesRoute } from "@/app/api/v1/owner/sessions/[sessionId]/coaches/route";
import { GET as attendanceRoute } from "@/app/api/v1/owner/sessions/[sessionId]/attendance/route";
import { db } from "@/db";
import {
  getClassTitularsByClass,
  setClassCoaches,
  setSessionCoaches,
} from "@/modules/coach-assignment/application/coach-assignment-service";
import { findCanonicalCoachOrFamilyEntry } from "@/modules/organizations/application/resolve-canonical-owner-entry";
import { getClubHome } from "@/modules/owner-dashboard/application/club-home";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import {
  acceptCanonicalTeamInvitation,
  createCanonicalTeamInvitation,
  listCanonicalTeamAccess,
  reissueCanonicalTeamInvitation,
} from "@/modules/staff/application/canonical-team-access";
import {
  previewMemberAccess,
  returnMemberAccess,
  takeMemberAccess,
} from "@/modules/staff/application/member-access";
import { giveInvitedClasses } from "@/modules/staff/application/invited-groups";
import { getClubDay } from "@/modules/owner-dashboard/application/club-day";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;
const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));
const key = () => `ci-member-${randomUUID()}`;
const later = (days: number, hour = 17) =>
  new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + days, hour));

describe.skipIf(!disposablePgEnabled)("taking the access of somebody of the team on disposable PostgreSQL", () => {
  // Each change checks the installed schema first: slow on a busy machine, never wrong.
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
  const undo: Array<() => Promise<unknown>> = [];

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_TEAM_ACCESS_ENABLED", "true");
    vi.stubEnv("ZALTYKO_BEARER_API_ENABLED", "true");
    // As club-home-pg.test.ts: only what the disposable replay lacks is added, and taken away at the end.
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if (!(await exists("auth.identities"))) {
      await db.execute(sql`create table auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
        user_id uuid not null, identity_data jsonb not null, provider text not null, unique (provider_id, provider))`);
      undo.push(() => db.execute(sql`drop table auth.identities`));
    }
    if (!(await exists("zaltyko.organization_member_invitations")))
      await candidate("20261105120000_canonical_team_access_candidate.sql");
    if (!(await exists("zaltyko.class_template_staff"))) {
      await candidate("20261111180000_coach_assignment_candidate.sql");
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
  });
  afterAll(async () => {
    for (const step of undo.reverse()) await step();
    vi.unstubAllEnvs();
  });

  async function club(label: string, plan: "growth" | "free" = "growth") {
    const academy = await seedAcademy(label, 2);
    const { organizationId, owner } = academy;
    const [north, south] = academy.locationIds as [string, string];
    await db.execute(sql`update zaltyko.organization_entitlements set plan_code = ${plan},
      source = ${plan === "free" ? "bootstrap" : "contract"}, source_reference = ${`ci-${organizationId}`}
      where organization_id = ${organizationId}::uuid`);

    const profile = async (givenName: string, memberId: string | null) => {
      const [person, id] = [randomUUID(), randomUUID()];
      await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name)
        values (${person}::uuid, ${organizationId}::uuid, ${givenName}, 'Gil')`);
      await db.execute(sql`insert into zaltyko.staff_profiles (id, organization_id, person_id, member_id)
        values (${id}::uuid, ${organizationId}::uuid, ${person}::uuid, ${memberId}::uuid)`);
      return id;
    };
    /** Somebody of the team with her record, as an accepted invitation leaves her. */
    const person = async (givenName: string, role: string, ...sites: string[]) => {
      const actor = await academy.member(role, sites[0]);
      for (const site of sites.slice(1))
        await db.execute(sql`insert into zaltyko.member_location_scopes (organization_id, member_id, location_id)
          values (${organizationId}::uuid, ${actor.memberId}::uuid, ${site}::uuid)`);
      return { ...actor, profileId: await profile(givenName, actor.memberId) };
    };
    const session = async (classTemplateId: string, startsAt: Date, status = "scheduled", locationId = north) => {
      const id = randomUUID();
      await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${id}::uuid, ${organizationId}::uuid, ${locationId}::uuid, ${classTemplateId}::uuid, ${status},
          ${startsAt.toISOString()}::timestamptz, ${new Date(startsAt.getTime() + 3_600_000).toISOString()}::timestamptz)`);
      return id;
    };
    const name = (sessionId: string, ...profileIds: string[]) =>
      Promise.all(
        profileIds.map((id) =>
          db.execute(sql`insert into zaltyko.session_staff (organization_id, session_id, staff_profile_id, assignment_role)
            values (${organizationId}::uuid, ${sessionId}::uuid, ${id}::uuid, 'coach')`)
        )
      );
    const coachesOf = async (sessionId: string) =>
      (
        await db.execute(sql`select staff_profile_id::text as id from zaltyko.session_staff
          where organization_id = ${organizationId}::uuid and session_id = ${sessionId}::uuid order by 1`)
      ).rows.map((row) => row.id);
    const member = async (memberId: string) =>
      (
        await db.execute(sql`select role::text, status::text, location_scope_mode::text as mode,
            (select count(*)::int from zaltyko.member_location_scopes s where s.member_id = m.id) as sites
          from zaltyko.organization_members m where m.id = ${memberId}::uuid`)
      ).rows[0] as { role: string; status: string; mode: string; sites: number };
    const audit = async (memberId: string) =>
      (
        await db.execute(sql`select action, actor_user_id::text as actor, before, after, metadata from zaltyko.audit_log
          where organization_id = ${organizationId}::uuid and target_type = 'organization_member' and target_id = ${memberId}::uuid
          order by created_at`)
      ).rows as Array<{ action: string; actor: string; before: object; after: object; metadata: object }>;

    const preview = (memberId: string, actor: Actor = owner) => previewMemberAccess({ organizationId, actor, memberId });
    const take = async (memberId: string, actor: Actor = owner, extra: { version?: string; idempotencyKey?: string } = {}) =>
      takeMemberAccess({
        organizationId,
        actor,
        memberId,
        idempotencyKey: key(),
        version: extra.version ?? (await preview(memberId, actor)).version,
        ...extra,
      });
    const giveBack = async (memberId: string, actor: Actor = owner, extra: { version?: string; idempotencyKey?: string } = {}) =>
      returnMemberAccess({
        organizationId,
        actor,
        memberId,
        idempotencyKey: key(),
        version: extra.version ?? (await preview(memberId, actor)).version,
        ...extra,
      });
    return { ...academy, north, south, person, profile, session, name, coachesOf, memberRow: member, audit, preview, take, giveBack };
  }

  /** What the phone sends. */
  const phone = (actor: Actor, path: string) => {
    const claims = { sub: actor.userId, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 };
    const token = ["{}", JSON.stringify(claims), "signature"].map((part) => Buffer.from(part).toString("base64url")).join(".");
    return new Request(`https://ci.invalid/api/v1/${path}`, { headers: { authorization: `Bearer ${token}` } });
  };

  it("refuses her at the next request, on the web, on the phone and straight to the database", async () => {
    const c = await club("DOORS");
    const marta = await c.person("Marta", "coach", c.north);
    const monday = await c.classTemplate("Lunes", { locationId: c.north });
    const today = await c.session(monday, later(1));
    await c.name(today, marta.profileId);
    const org = `organizationId=${c.organizationId}`;
    const at = `${org}&locationId=${c.north}`;
    const params = { params: Promise.resolve({ sessionId: today }) };
    const clubsOnThePhone = async () =>
      ((await (await appSession(phone(marta, "app/session"))).json()) as { data: { clubs: unknown[] } }).data.clubs.length;
    const doors = async () => ({
      today: (await appToday(phone(marta, `app/today?${org}`))).status,
      week: (await appWeek(phone(marta, `app/week?${at}&date=${c.today}`))).status,
      list: (await attendanceRoute(phone(marta, `owner/sessions/${today}/attendance?${at}`), params)).status,
      coaches: (await sessionCoachesRoute(phone(marta, `owner/sessions/${today}/coaches?${at}`), params)).status,
      page: await resolveOwnerScope({ userId: marta.userId, organizationId: c.organizationId, surface: "coach_operations" })
        .then(() => 200)
        .catch((error: { status: number }) => error.status),
    });
    const throughTheDatabase = () =>
      db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('request.jwt.claim.sub', ${marta.userId}, true)`);
        await tx.execute(sql`set local role authenticated`);
        const read = await tx.execute(sql`select (select count(*)::int from zaltyko.sessions) as sessions,
          (select count(*)::int from zaltyko.organization_members) as seats`);
        return read.rows[0];
      });

    expect(await doors()).toEqual({ today: 200, week: 200, list: 200, coaches: 200, page: 200 });
    expect(await clubsOnThePhone()).toBe(1);
    expect(await throughTheDatabase()).toEqual({ sessions: 1, seats: 1 });
    expect(await findCanonicalCoachOrFamilyEntry(marta.userId)).toMatchObject({ profileRole: "coach" });

    await c.take(marta.memberId);

    expect(await doors()).toEqual({ today: 404, week: 404, list: 403, coaches: 403, page: 403 });
    expect(await clubsOnThePhone()).toBe(0);
    expect(await throughTheDatabase()).toEqual({ sessions: 0, seats: 0 });
    expect(await findCanonicalCoachOrFamilyEntry(marta.userId)).toBeNull();
  });

  it("stops naming her in what is to come, says it before, and leaves what she gave", async () => {
    const c = await club("CLASSES");
    const marta = await c.person("Marta", "coach", c.north);
    const luz = await c.person("Luz", "coach", c.north);
    const [monday, friday, hers] = [
      await c.classTemplate("Lunes", { locationId: c.north }),
      await c.classTemplate("Viernes", { locationId: c.north }),
      await c.classTemplate("Sábado", { locationId: c.north }),
    ];
    const given = await c.session(monday, later(-7));
    const alone = await c.session(monday, later(7));
    const off = await c.session(monday, later(14), "cancelled");
    const together = await c.session(friday, later(4));
    const covered = await c.session(friday, later(11));
    const lent = await c.session(hers, later(5));
    for (const id of [given, off]) await c.name(id, marta.profileId);
    const command = (staffProfileIds: string[], expectedStaffProfileIds: string[]) => ({
      organizationId: c.organizationId, locationId: c.north, clientRequestId: randomUUID(), staffProfileIds, expectedStaffProfileIds,
    });
    await setClassCoaches({ actor: c.owner, classTemplateId: monday, command: command([marta.profileId], []) });
    await setClassCoaches({ actor: c.owner, classTemplateId: friday, command: command([marta.profileId, luz.profileId], []) });
    await setClassCoaches({ actor: c.owner, classTemplateId: hers, command: command([luz.profileId], []) });
    // One day Luz gives Friday alone; another, Marta stands in for Luz.
    await setSessionCoaches({ actor: c.owner, sessionId: covered, command: { ...command([luz.profileId], [marta.profileId, luz.profileId]), reason: "absence" } });
    await setSessionCoaches({ actor: c.owner, sessionId: lent, command: { ...command([marta.profileId], [luz.profileId]), reason: "absence" } });
    const substitutions = async () =>
      (await db.execute(sql`select session_id::text as id from zaltyko.session_staff_overrides where organization_id = ${c.organizationId}::uuid`)).rows
        .map((row) => row.id).sort();
    expect(await substitutions()).toEqual([covered, lent].sort());

    // alone, together and lent; nobody else gives alone nor lent.
    const before = await c.preview(marta.memberId);
    expect(before).toMatchObject({ name: "Marta Gil", role: "coach", status: "active", classes: ["Lunes", "Sábado", "Viernes"], sessions: 3, uncovered: 2, invitations: 0 });
    expect(await c.take(marta.memberId)).toEqual({ id: marta.memberId, status: "suspended", sessions: 3, uncovered: 2, replayed: false });

    expect(await getClassTitularsByClass(db, { organizationId: c.organizationId, classTemplateIds: [monday, friday, hers] })).toEqual({
      [friday]: [{ staffProfileId: luz.profileId, name: "Luz Gil" }],
      [hers]: [{ staffProfileId: luz.profileId, name: "Luz Gil" }],
    });
    expect(await Promise.all([given, off, alone, together, covered, lent].map(c.coachesOf))).toEqual([
      [marta.profileId], [marta.profileId], [], [luz.profileId], [luz.profileId], [],
    ]);
    // Friday is Luz's now, so the day she gave it alone is no exception any more. The one Marta was lent for still is.
    expect(await substitutions()).toEqual([lent]);
    const [entry] = await c.audit(marta.memberId);
    expect(entry).toMatchObject({ action: "team.member_suspend", actor: c.owner.userId, before: { status: "active" }, after: { status: "suspended", sessions: 3, uncovered: 2 } });
    expect(entry!.metadata).toMatchObject({ memberId: c.owner.memberId, classTemplateIds: expect.arrayContaining([monday, friday, hers]) });
    expect(JSON.stringify(entry)).not.toContain("Marta");
  });

  it("gives it back as it was, without her classes", async () => {
    const c = await club("BACK");
    const marta = await c.person("Marta", "coach", c.north, c.south);
    const monday = await c.classTemplate("Lunes", { locationId: c.north });
    const next = await c.session(monday, later(3));
    await setClassCoaches({ actor: c.owner, classTemplateId: monday, command: { organizationId: c.organizationId, locationId: c.north, clientRequestId: randomUUID(), staffProfileIds: [marta.profileId], expectedStaffProfileIds: [] } });
    const as = await c.memberRow(marta.memberId);
    await c.take(marta.memberId);
    expect(await c.preview(marta.memberId)).toMatchObject({ status: "suspended", classes: [], sessions: 0, uncovered: 0 });
    expect(await c.giveBack(marta.memberId)).toEqual({ id: marta.memberId, status: "active", sessions: 0, uncovered: 0, replayed: false });
    expect(await c.memberRow(marta.memberId)).toEqual(as);
    expect(await c.coachesOf(next)).toEqual([]);
    await expect(resolveOwnerScope({ userId: marta.userId, organizationId: c.organizationId, surface: "coach_operations" })).resolves.toMatchObject({ member: { id: marta.memberId } });
    expect((await c.audit(marta.memberId)).map(({ action }) => action)).toEqual(["team.member_suspend", "team.member_restore"]);
  });

  it("does it once however many times it is asked, and never over a change nobody saw", async () => {
    const c = await club("ONCE");
    const marta = await c.person("Marta", "coach", c.north);
    const { version } = await c.preview(marta.memberId);
    const idempotencyKey = key();
    const first = await c.take(marta.memberId, c.owner, { version, idempotencyKey });
    expect(await c.take(marta.memberId, c.owner, { version, idempotencyKey })).toEqual({ ...first, replayed: true });
    expect(await c.audit(marta.memberId)).toHaveLength(1);
    // The same key for something else, and an old version.
    await expect(c.giveBack(marta.memberId, c.owner, { idempotencyKey })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 409 });
    await expect(c.giveBack(marta.memberId, c.owner, { version })).rejects.toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    await expect(c.take(marta.memberId)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION", status: 409 });
    await c.giveBack(marta.memberId);
    // The answer that was lost says what happened then: it does not take it away again.
    expect(await c.take(marta.memberId, c.owner, { version, idempotencyKey })).toEqual({ ...first, replayed: true });
    expect((await c.memberRow(marta.memberId)).status).toBe("active");
    // A site added meanwhile is another access.
    const seen = (await c.preview(marta.memberId)).version;
    await db.execute(sql`insert into zaltyko.member_location_scopes (organization_id, member_id, location_id)
      values (${c.organizationId}::uuid, ${marta.memberId}::uuid, ${c.south}::uuid)`);
    await expect(c.take(marta.memberId, c.owner, { version: seen })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("lets only one of two at the same time do it", async () => {
    const c = await club("RACE");
    const admin = await c.person("Ada", "admin");
    const marta = await c.person("Marta", "coach", c.north);
    const { version } = await c.preview(marta.memberId);
    const both = await Promise.allSettled([c.take(marta.memberId, c.owner, { version }), c.take(marta.memberId, admin, { version })]);
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await c.audit(marta.memberId)).toHaveLength(1);
  });

  it("follows who could invite her", async () => {
    const c = await club("WHO");
    const [marta, luz, both, ada, bea, coordinator, other] = [
      await c.person("Marta", "coach", c.north),
      await c.person("Luz", "coach", c.south),
      await c.person("Vera", "coach", c.north, c.south),
      await c.person("Ada", "admin"),
      await c.person("Bea", "admin"),
      await c.person("Nora", "manager", c.north),
      await c.person("Inés", "manager", c.north),
    ];
    const version = `v1_${"0".repeat(64)}`;
    const refused = async (target: { memberId: string }, actor: Actor) =>
      Promise.all([
        c.preview(target.memberId, actor).then(() => 200, (error: { status: number }) => error.status),
        c.take(target.memberId, actor, { version }).then(() => 200, (error: { status: number }) => error.status),
        c.giveBack(target.memberId, actor, { version }).then(() => 200, (error: { status: number }) => error.status),
      ]);
    // Coordination: her coaches. Whom she does not see does not exist for her.
    expect(await refused(luz, coordinator)).toEqual([404, 404, 404]);
    expect(await refused(both, coordinator)).toEqual([404, 404, 404]);
    expect(await refused(other, coordinator)).toEqual([404, 404, 404]);
    expect(await refused(c.owner, coordinator)).toEqual([404, 404, 404]);
    // Nobody acts on an administrator but the owner, nor on the owner.
    expect(await refused(ada, bea)).toEqual([403, 403, 403]);
    expect(await refused(c.owner, ada)).toEqual([403, 403, 403]);
    // A coach does nothing, not even an owner of some sites only.
    expect(await refused(luz, marta)).toEqual([403, 403, 403]);
    const partial = await c.person("Pía", "owner", c.north);
    expect(await refused(marta, partial)).toEqual([403, 403, 403]);

    expect((await c.take(marta.memberId, coordinator)).status).toBe("suspended");
    expect((await c.giveBack(marta.memberId, coordinator)).status).toBe("active");
    expect((await c.take(coordinator.memberId, ada)).status).toBe("suspended");
    await expect(c.take(marta.memberId, coordinator, { version })).rejects.toMatchObject({ status: 403 });
    expect((await c.take(ada.memberId)).status).toBe("suspended");
  });

  it("lets nobody lock herself out, nor leave the club without an owner", async () => {
    const c = await club("LAST");
    const second = await c.person("Olga", "owner");
    const ada = await c.person("Ada", "admin");
    for (const [target, actor] of [[c.owner, c.owner], [second, c.owner], [c.owner, second], [ada, ada]] as const) {
      await expect(c.take(target.memberId, actor, { version: `v1_${"0".repeat(64)}` })).rejects.toMatchObject({ status: 403 });
    }
    expect((await db.execute(sql`select count(*)::int as owners from zaltyko.organization_members
      where organization_id = ${c.organizationId}::uuid and role = 'owner' and status = 'active'`)).rows[0]!.owners).toBe(2);
  });

  it("stays inside one academy", async () => {
    const [a, b] = [await club("A"), await club("B")];
    const marta = await a.person("Marta", "coach", a.north);
    // She coaches in the other one too, with the same account.
    const seat = randomUUID();
    await db.execute(sql`insert into zaltyko.organization_members (id, organization_id, user_id, role, status, location_scope_mode)
      values (${seat}::uuid, ${b.organizationId}::uuid, ${marta.userId}::uuid, 'coach', 'active', 'all')`);
    const { version } = await a.preview(marta.memberId);
    await expect(b.preview(marta.memberId)).rejects.toMatchObject({ status: 404 });
    await expect(b.take(marta.memberId, b.owner, { version })).rejects.toMatchObject({ status: 404 });
    // The owner of one with the number of the other, and the other way round.
    await expect(a.take(marta.memberId, b.owner, { version })).rejects.toMatchObject({ status: 403 });
    await expect(a.preview(seat)).rejects.toMatchObject({ status: 404 });
    await a.take(marta.memberId);
    expect(await Promise.all([marta.memberId, seat].map(async (id) => (await a.memberRow(id)).status))).toEqual(["suspended", "active"]);
    await expect(resolveOwnerScope({ userId: marta.userId, organizationId: b.organizationId, surface: "coach_operations" })).resolves.toBeTruthy();
    expect(((await (await appSession(phone(marta, "app/session"))).json()) as { data: { clubs: Array<{ organizationId: string }> } }).data.clubs.map(({ organizationId }) => organizationId)).toEqual([b.organizationId]);
    expect(await b.audit(marta.memberId)).toEqual([]);
  });

  it("takes it away in a read-only club, and gives it back when there is room", async () => {
    const c = await club("FULL", "free");
    const marta = await c.person("Marta", "coach", c.north);
    // One gymnast more than the free plan has: this club is read-only.
    await db.execute(sql`with born as (
        insert into zaltyko.people (organization_id, given_name, family_name)
        select ${c.organizationId}::uuid, 'Gimnasta', n::text from generate_series(1, 31) as n returning id
      ) insert into zaltyko.athletes (organization_id, person_id) select ${c.organizationId}::uuid, id from born`);
    await c.take(marta.memberId);
    await expect(c.giveBack(marta.memberId)).rejects.toMatchObject({ code: "PLAN_OVER_CAPACITY", status: 409 });
    expect((await c.memberRow(marta.memberId)).status).toBe("suspended");
    await db.execute(sql`update zaltyko.athletes set is_active = false where organization_id = ${c.organizationId}::uuid`);
    // Meanwhile somebody else took the second place of the free plan.
    const luz = await c.person("Luz", "coach", c.north);
    await expect(c.giveBack(marta.memberId)).rejects.toMatchObject({ code: "CAPACITY_FULL", status: 402 });
    await c.take(luz.memberId);
    expect((await c.giveBack(marta.memberId)).status).toBe("active");
  });

  it("never brings back an account that was erased, and an invitation brings back nobody", async () => {
    const c = await club("GONE");
    const [marta, luz] = [await c.person("Marta", "coach", c.north), await c.person("Luz", "coach", c.north)];
    await db.execute(sql`update zaltyko.organization_members set status = 'revoked' where id = ${luz.memberId}::uuid`);
    await expect(c.giveBack(luz.memberId)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION", status: 409 });
    await c.take(marta.memberId);
    const email = `ci-back-${marta.userId}@example.invalid`;
    await db.execute(sql`update auth.users set email = ${email}, email_confirmed_at = now() where id = ${marta.userId}::uuid`);
    await db.execute(sql`insert into auth.identities (provider_id, user_id, identity_data, provider)
      values (${email}, ${marta.userId}::uuid, ${JSON.stringify({ email })}::jsonb, 'email')`);
    const { token } = await createCanonicalTeamInvitation({ organizationId: c.organizationId, actor: c.owner, email, role: "coach", locationIds: [c.north], givenName: "Marta", familyName: "Gil", idempotencyKey: key() });
    await expect(acceptCanonicalTeamInvitation({ userId: marta.userId, token: token!, idempotencyKey: key() })).rejects.toMatchObject({ status: 409, message: expect.stringContaining("te devuelva el acceso") });
    expect((await c.memberRow(marta.memberId)).status).toBe("suspended");
  });

  it("says that the links she sent stop working, and shows it", async () => {
    const c = await club("LINKS");
    const nora = await c.person("Nora", "manager", c.north);
    const invited = randomUUID();
    const { token } = await createCanonicalTeamInvitation({ organizationId: c.organizationId, actor: nora, email: `ci-${invited}@example.invalid`, role: "coach", locationIds: [c.north], givenName: "Eva", familyName: "Sanz", idempotencyKey: key() });
    expect((await listCanonicalTeamAccess({ organizationId: c.organizationId, actor: c.owner })).invitations).toMatchObject([{ expired: false }]);
    expect((await c.preview(nora.memberId)).invitations).toBe(1);
    await c.take(nora.memberId);
    expect((await listCanonicalTeamAccess({ organizationId: c.organizationId, actor: c.owner })).invitations).toMatchObject([{ status: "pending", expired: true }]);
    await db.execute(sql`insert into auth.users (id, email, email_confirmed_at, created_at) values (${invited}::uuid, ${`ci-${invited}@example.invalid`}, now(), now() + interval '1 hour')`);
    await db.execute(sql`insert into auth.identities (provider_id, user_id, identity_data, provider)
      values (${invited}, ${invited}::uuid, ${JSON.stringify({ email: `ci-${invited}@example.invalid` })}::jsonb, 'email')`);
    const accept = () => acceptCanonicalTeamInvitation({ userId: invited, token: token!, idempotencyKey: key() });
    await expect(accept()).rejects.toMatchObject({ status: 404 });
    // Nor does it work again when she comes back: that person needs a new one.
    await c.giveBack(nora.memberId);
    await expect(accept()).rejects.toMatchObject({ status: 404 });
    expect((await c.preview(nora.memberId)).invitations).toBe(0);
  });

  it("shows in Club who can be taken off, and who was, apart from the team", async () => {
    const c = await club("SCREEN");
    const [marta, luz, nora] = [await c.person("Marta", "coach", c.north), await c.person("Luz", "coach", c.south), await c.person("Nora", "manager", c.north)];
    const team = async (actor: Actor) =>
      (await getClubHome(await resolveOwnerScope({ userId: actor.userId, organizationId: c.organizationId }), actor.userId)).team!;
    const seen = (people: Array<{ name: string; accessChange: string | null }>) => people.map(({ name, accessChange }) => [name, accessChange]);
    expect(seen((await team(c.owner)).people)).toEqual([["", null], ["Marta Gil", "take"], ["Luz Gil", "take"], ["Nora Gil", "take"]]);
    expect(seen((await team(nora)).people)).toEqual([["Marta Gil", "take"]]);
    await c.take(marta.memberId);
    await c.take(luz.memberId);
    const after = await team(c.owner);
    expect(seen(after.people)).toEqual([["", null], ["Nora Gil", "take"]]);
    expect(seen(after.withoutAccess)).toEqual([["Marta Gil", "give"], ["Luz Gil", "give"]]);
    // Coordination still sees hers, and nobody else's.
    expect(seen((await team(nora)).withoutAccess)).toEqual([["Marta Gil", "give"]]);
  });

  describe("the groups chosen when she is invited", () => {
    /** Invited in the name of `actor`, with an account that can accept. */
    async function invited(c: Awaited<ReturnType<typeof club>>, groupIds: string[], extra: { actor?: Actor; role?: "coach" | "manager"; locationIds?: string[] } = {}) {
      const userId = randomUUID();
      const email = `ci-${userId}@example.invalid`;
      await db.execute(sql`insert into auth.users (id, email, email_confirmed_at, created_at) values (${userId}::uuid, ${email}, now(), now() + interval '1 hour')`);
      await db.execute(sql`insert into auth.identities (provider_id, user_id, identity_data, provider)
        values (${userId}, ${userId}::uuid, ${JSON.stringify({ sub: userId, email })}::jsonb, 'email')`);
      const created = await createCanonicalTeamInvitation({
        organizationId: c.organizationId, actor: extra.actor ?? c.owner, email, role: extra.role ?? "coach", locationIds: extra.locationIds ?? [c.north],
        givenName: "Eva", familyName: "Sanz", groupIds, idempotencyKey: key(),
      });
      return { userId, created, accept: { userId, token: created.token!, idempotencyKey: key() } };
    }
    async function groups(c: Awaited<ReturnType<typeof club>>) {
      const add = async (name: string, locationId: string) => {
        const [groupId, classId] = [await c.group(name, { locationId }), await c.classTemplate(name, { locationId })];
        await c.link(groupId, classId);
        return { groupId, classId };
      };
      return { base: await add("Base", c.north), mini: await add("Mini", c.north), sur: await add("Sur", c.south) };
    }
    const given = async (organizationId: string) =>
      (await db.execute(sql`select class_template_id::text as id, staff_profile_id::text as who from zaltyko.class_template_staff
        where organization_id = ${organizationId}::uuid`)).rows;

    it("gives her their classes and the days to come when she comes in, and never again", async () => {
      const c = await club("HER GROUPS");
      const { base } = await groups(c);
      const day = await c.session(base.classId, later(3));
      const { accept } = await invited(c, [base.groupId]);
      expect(await given(c.organizationId)).toEqual([]);
      const { membership } = await acceptCanonicalTeamInvitation(accept);
      // As the route does after answering.
      const give = () => giveInvitedClasses({ memberId: membership.id, staffProfileId: membership.staffProfileId });
      await give();
      expect(await given(c.organizationId)).toEqual([{ id: base.classId, who: membership.staffProfileId }]);
      const days = await db.execute(sql`select staff_profile_id::text as who from zaltyko.session_staff where session_id = ${day}::uuid`);
      expect(days.rows).toEqual([{ who: membership.staffProfileId }]);
      // Somebody takes her out: repeating the request does not put her back.
      await db.execute(sql`delete from zaltyko.class_template_staff where organization_id = ${c.organizationId}::uuid`);
      expect((await acceptCanonicalTeamInvitation(accept)).replayed).toBe(true);
      await give();
      expect(await given(c.organizationId)).toEqual([]);
    });

    it("lets her in when a class has gone, beside who already gives it, and keeps them in a new link", async () => {
      const c = await club("HER GROUPS LATER");
      const { base, mini } = await groups(c);
      const marta = await c.person("Marta", "coach", c.north);
      await db.execute(sql`insert into zaltyko.class_template_staff (organization_id, class_template_id, staff_profile_id) values (${c.organizationId}::uuid, ${mini.classId}::uuid, ${marta.profileId}::uuid)`);
      const { userId, created } = await invited(c, [base.groupId, mini.groupId]);
      const again = await reissueCanonicalTeamInvitation({ organizationId: c.organizationId, actor: c.owner, invitationId: created.invitation.id, revision: created.invitation.revision, idempotencyKey: key() });
      await db.execute(sql`update zaltyko.class_templates set status = 'archived' where id = ${base.classId}::uuid`);
      const { membership } = await acceptCanonicalTeamInvitation({ userId, token: again.token!, idempotencyKey: key() });
      await giveInvitedClasses({ memberId: membership.id, staffProfileId: membership.staffProfileId });
      expect((await given(c.organizationId)).map(({ id, who }) => [id, who]).sort()).toEqual([[mini.classId, marta.profileId], [mini.classId, membership.staffProfileId]].sort());
    });

    it("refuses groups of another site and of another academy, and for who coordinates", async () => {
      const c = await club("NOT HER GROUPS");
      const [{ base, sur }, other] = [await groups(c), await groups(await club("STRANGE GROUPS"))];
      for (const id of [sur.groupId, other.base.groupId]) await expect(invited(c, [id])).rejects.toMatchObject({ status: 422 });
      await expect(invited(c, [base.groupId], { role: "manager" })).rejects.toThrow();
    });
  });

  it("tells a coach in Hoy which classes somebody else gives, and only a coach", async () => {
    const c = await club("HERS");
    const [marta, nora] = [await c.person("Marta", "coach", c.north), await c.person("Nora", "coach", c.north)];
    // Around now: a class of today at the site whatever the hour this runs.
    const at = new Date();
    const add = async (title: string, ...who: string[]) => {
      const classId = await c.classTemplate(title);
      await c.link(await c.group(title), classId);
      const id = await c.session(classId, at);
      await c.name(id, ...who);
      return id;
    };
    const [hers, both, others, nobody] = [await add("Suya", marta.profileId), await add("De las dos", marta.profileId, nora.profileId), await add("De Nora", nora.profileId), await add("De nadie")];
    const seen = async (actor: Actor) => {
      const scope = await resolveOwnerScope({ userId: actor.userId, organizationId: c.organizationId, surface: "coach_operations" });
      return Object.fromEntries((await getClubDay({ scope })).map((item) => [item.id, item.ofOthers === true]));
    };
    expect(await seen(marta)).toEqual({ [hers]: false, [both]: false, [others]: true, [nobody]: false });
    expect(Object.values(await seen(c.owner))).toEqual([false, false, false, false]);
  });
});
