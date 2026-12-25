import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: vi.fn(async () => true) }));

import { db } from "@/db";
import { newAdmissionLinkToken, submitPublicTrialRequest } from "@/modules/admissions/application/admission-requests";
import { changeSessionAndNotify } from "@/modules/family-access/application/family-notices";
import { acceptCanonicalTeamInvitation, createCanonicalTeamInvitation } from "@/modules/staff/application/canonical-team-access";
import {
  announceSessionChange,
  announceSessionCoaches,
  announceTeamJoined,
  announceTrialRequest,
} from "@/modules/user-notices/application/club-notices";
import { isUserNoticesStorageAvailable, listUserNotices, markUserNoticesRead } from "@/modules/user-notices/application/user-notices";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, commandKey, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;
const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));
const titles = async (userId: string) => (await listUserNotices(userId)).notices.map(({ title }) => title);

describe.skipIf(!disposablePgEnabled)("The bell on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let north: string;
  let south: string;
  let owner: Actor;
  let northManager: Actor;
  let southManager: Actor;
  let marta: Actor & { profileId: string };
  let ivan: Actor & { profileId: string };
  let classId: string;
  const undo: Array<() => Promise<unknown>> = [];

  const coach = async (name: string) => {
    const account = await academy.member("coach", north);
    const [person, profileId] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${person}::uuid, ${academy.organizationId}::uuid, ${name}, 'Prueba')`);
    await db.execute(sql`insert into zaltyko.staff_profiles (id, organization_id, person_id, member_id)
      values (${profileId}::uuid, ${academy.organizationId}::uuid, ${person}::uuid, ${account.memberId}::uuid)`);
    return { ...account, profileId };
  };
  /** A session given by somebody, `days` from now. */
  const session = async (days: number, profileId: string) => {
    const id = randomUUID();
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${id}::uuid, ${academy.organizationId}::uuid, ${north}::uuid, ${classId}::uuid, 'scheduled',
        date_trunc('hour', now()) + make_interval(days => ${days}), date_trunc('hour', now()) + make_interval(days => ${days}, hours => 1))`);
    await db.execute(sql`insert into zaltyko.session_staff (organization_id, session_id, staff_profile_id, assignment_role)
      values (${academy.organizationId}::uuid, ${id}::uuid, ${profileId}::uuid, 'coach')`);
    return id;
  };
  const cancel = async (sessionId: string, actor: Actor) => {
    const { noticeId } = await changeSessionAndNotify({
      actor,
      sessionId,
      command: { organizationId: academy.organizationId, locationId: north, action: "cancel", reason: "Pabellón cerrado" },
      idempotencyKey: commandKey(),
    });
    return () => announceSessionChange({ organizationId: academy.organizationId, actorUserId: actor.userId, familyNoticeId: noticeId });
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["ZALTYKO_USER_NOTICES_ENABLED", "ZALTYKO_FAMILY_ACCESS_ENABLED", "ZALTYKO_TEAM_ACCESS_ENABLED"]) vi.stubEnv(flag, "true");
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if (!(await exists("auth.identities"))) {
      await db.execute(sql`create table auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
        user_id uuid not null, identity_data jsonb not null, provider text not null, unique (provider_id, provider))`);
      undo.push(() => db.execute(sql`drop table auth.identities`));
    }
    if (!(await exists("zaltyko.organization_member_invitations"))) await candidate("20261105120000_canonical_team_access_candidate.sql");
    if (!(await exists("zaltyko.admission_requests"))) {
      await candidate("20261110120000_admission_requests_candidate.sql");
      undo.push(() => db.execute(sql`drop table zaltyko.admission_requests, zaltyko.admission_links`));
    }
    if (!(await exists("zaltyko.family_notices"))) {
      await candidate("20261114121500_family_access_notices_candidate.sql");
      undo.push(() =>
        db.execute(sql`drop table zaltyko.guardian_notification_preferences, zaltyko.family_notice_recipients,
          zaltyko.family_notices, zaltyko.guardian_access_invitations`)
      );
    }
    expect(await isUserNoticesStorageAvailable()).toBe(false);
    await candidate("20261224120000_user_notices_candidate.sql");
    undo.push(() => db.execute(sql`drop table zaltyko.user_notices`));
    expect(await isUserNoticesStorageAvailable()).toBe(true);

    academy = await seedAcademy("BELL", 2);
    [north, south] = academy.locationIds as [string, string];
    await db.execute(sql`update zaltyko.organization_entitlements set plan_code = 'growth', source = 'contract', source_reference = 'ci-bell'
      where organization_id = ${academy.organizationId}::uuid`);
    [owner, northManager, southManager] = [await academy.member("owner"), await academy.member("manager", north), await academy.member("manager", south)];
    [marta, ivan] = [await coach("Marta"), await coach("Iván")];
    classId = await academy.classTemplate("Base 3");
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled) for (const step of undo.reverse()) await step();
  });

  it("whoever gives a class hears that it was cancelled, once, in the words of the families but the reason", async () => {
    const tell = await cancel(await session(2, marta.profileId), northManager);
    await tell();
    await tell();
    const { unread, notices } = await listUserNotices(marta.userId);
    expect(unread).toBe(1);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ title: "Clase cancelada: Base 3", isNew: true });
    // The reason is typed by hand and could name somebody: it stays with the families' notice.
    expect(notices[0]!.body).toContain("Se cancela la clase de Base 3");
    expect(notices[0]!.body).not.toContain("Pabellón cerrado");
    expect(notices[0]!.href).toBe(`/owner/attendance?organizationId=${academy.organizationId}&locationId=${north}`);
    // Nobody else: not the other coach, not who did it, not the direction.
    for (const other of [ivan, northManager, owner]) expect(await titles(other.userId)).toEqual([]);
  });

  it("a substitution tells who comes in and who goes out, and not who did it", async () => {
    const id = await session(3, marta.profileId);
    const change = { organizationId: academy.organizationId, sessionId: id, before: [marta.profileId], after: [ivan.profileId], requestId: randomUUID() };
    await announceSessionCoaches({ ...change, actorUserId: ivan.userId });
    expect((await titles(marta.userId))[0]).toBe("Ya no te toca Base 3");
    expect(await titles(ivan.userId)).toEqual([]);
    await announceSessionCoaches({ ...change, actorUserId: owner.userId });
    await announceSessionCoaches({ ...change, actorUserId: owner.userId });
    expect(await titles(ivan.userId)).toEqual(["Te toca Base 3"]);
    expect((await titles(marta.userId)).filter((title) => title.startsWith("Ya no"))).toHaveLength(1);
    // A class already given needs nobody to be told.
    await announceSessionCoaches({ ...change, sessionId: await session(-2, marta.profileId), requestId: randomUUID(), actorUserId: owner.userId });
    expect(await titles(ivan.userId)).toHaveLength(1);
  });

  it("a trial request reaches who runs that site, without naming anybody", async () => {
    const token = newAdmissionLinkToken();
    await db.execute(sql`insert into zaltyko.admission_links (organization_id, location_id, token, enabled, created_by_member_id)
      values (${academy.organizationId}::uuid, ${north}::uuid, ${token}, true, ${owner.memberId}::uuid)`);
    const { requestId } = await submitPublicTrialRequest({
      linkToken: token,
      submissionId: randomUUID(),
      locationId: north,
      contactName: "Rosa Molina",
      contactEmail: "rosa@example.invalid",
      contactPhone: null,
      athleteGivenName: "Vera",
      athleteBirthYear: 2018,
      message: null,
      privacyConsent: true,
    } as Parameters<typeof submitPublicTrialRequest>[0]);
    await announceTrialRequest(requestId);
    for (const manager of [owner, northManager]) expect((await titles(manager.userId))[0]).toBe("Nueva solicitud de prueba");
    for (const other of [southManager, marta]) expect(await titles(other.userId)).not.toContain("Nueva solicitud de prueba");
    const stored = await db.execute(sql`select title || body as text from zaltyko.user_notices where kind = 'trial_requested'`);
    for (const { text } of stored.rows) expect(String(text)).not.toMatch(/Vera|Rosa|Molina/);
  });

  it("whoever invited hears that the invitation was accepted", async () => {
    const [userId, email] = [randomUUID(), `ci-bell-${randomUUID()}@example.invalid`];
    await db.execute(sql`insert into auth.users (id, email, email_confirmed_at, created_at) values (${userId}::uuid, ${email}, now(), now() + interval '1 hour')`);
    await db.execute(sql`insert into auth.identities (provider_id, user_id, identity_data, provider)
      values (${`email-${userId}`}, ${userId}::uuid, ${JSON.stringify({ sub: userId, email })}::jsonb, 'email')`);
    const { token } = await createCanonicalTeamInvitation({
      organizationId: academy.organizationId, actor: owner, idempotencyKey: commandKey(), email, role: "coach", locationIds: [north],
      givenName: "Lucía", familyName: "Prueba",
    } as Parameters<typeof createCanonicalTeamInvitation>[0]);
    const { membership } = await acceptCanonicalTeamInvitation({ userId, token: token!, idempotencyKey: commandKey() });
    await announceTeamJoined({ memberId: membership.id, userId });
    expect((await titles(owner.userId))[0]).toBe("Han aceptado tu invitación");
    expect(await titles(userId)).toEqual([]);
    // An id that is not hers says nothing to anybody.
    await announceTeamJoined({ memberId: membership.id, userId: marta.userId });
    expect((await titles(owner.userId)).filter((title) => title === "Han aceptado tu invitación")).toHaveLength(1);
  });

  it("a hundred requests are one notice, which comes back as new", async () => {
    const link = await db.execute(sql`select token from zaltyko.admission_links where organization_id = ${academy.organizationId}::uuid`);
    const mine = async () => (await listUserNotices(northManager.userId)).notices.filter(({ title }) => title === "Nueva solicitud de prueba");
    await markUserNoticesRead(northManager.userId, { upTo: (await mine())[0]!.id });
    expect((await mine())[0]!.isNew).toBe(false);
    for (let index = 0; index < 3; index += 1) {
      const { requestId } = await submitPublicTrialRequest({
        linkToken: String(link.rows[0]!.token), submissionId: randomUUID(), locationId: north, contactName: "Rosa Molina",
        contactEmail: `ci-bell-${index}@example.invalid`, contactPhone: null, athleteGivenName: "Vera", athleteBirthYear: null, message: null, privacyConsent: true,
      } as Parameters<typeof submitPublicTrialRequest>[0]);
      await announceTrialRequest(requestId);
    }
    expect(await mine()).toHaveLength(1);
    expect((await mine())[0]!.isNew).toBe(true);
  });

  it("nobody reads what belongs to another account, and reading takes everything up to there", async () => {
    // More than fit in the list: none of them may stay counted for ever.
    await db.execute(sql`insert into zaltyko.user_notices (user_id, organization_id, kind, title, body, href, dedupe_key, created_at)
      select ${marta.userId}::uuid, ${academy.organizationId}::uuid, 'team_joined', 'Antiguo', 'x', '/owner', encode(sha256(n::text::bytea), 'hex'), now() - interval '1 day'
      from generate_series(1, 40) n`);
    const { notices, unread } = await listUserNotices(marta.userId);
    expect(notices).toHaveLength(30);
    expect(unread).toBeGreaterThan(40);
    expect(await markUserNoticesRead(ivan.userId, { upTo: notices[0]!.id })).toEqual({ updated: 0 });
    expect((await listUserNotices(marta.userId)).unread).toBe(unread);
    // One that arrives while she reads is still new.
    expect(await markUserNoticesRead(marta.userId, { upTo: notices[1]!.id })).toEqual({ updated: unread - 1 });
    expect((await listUserNotices(marta.userId)).unread).toBe(1);
    expect(await markUserNoticesRead(marta.userId, { upTo: notices[0]!.id })).toEqual({ updated: 1 });
  });

  it("losing a site takes away what it is about", async () => {
    expect(await titles(northManager.userId)).toContain("Nueva solicitud de prueba");
    await db.execute(sql`update zaltyko.member_location_scopes set location_id = ${south}::uuid where member_id = ${northManager.memberId}::uuid`);
    expect(await titles(northManager.userId)).toEqual([]);
    await db.execute(sql`update zaltyko.member_location_scopes set location_id = ${north}::uuid where member_id = ${northManager.memberId}::uuid`);
  });

  it("leaving the club takes its notices away, and the old ones go by themselves", async () => {
    await db.execute(sql`update zaltyko.organization_members set status = 'revoked' where id = ${ivan.memberId}::uuid`);
    expect(await listUserNotices(ivan.userId)).toEqual({ unread: 0, notices: [] });
    await db.execute(sql`update zaltyko.organization_members set status = 'active' where id = ${ivan.memberId}::uuid`);
    expect(await titles(ivan.userId)).toHaveLength(1);

    await db.execute(sql`update zaltyko.user_notices set created_at = now() - interval '91 days' where user_id = ${ivan.userId}::uuid`);
    expect(await titles(ivan.userId)).toEqual([]);
    await (await cancel(await session(4, ivan.profileId), owner))();
    const rows = await db.execute(sql`select title from zaltyko.user_notices where user_id = ${ivan.userId}::uuid`);
    expect(rows.rows).toEqual([{ title: "Clase cancelada: Base 3" }]);
  });

  it("the table refuses direct clients and addresses of other sites", async () => {
    const access = await db.execute(sql`select has_table_privilege('authenticated', 'zaltyko.user_notices', 'SELECT') as allowed`);
    expect(access.rows[0]!.allowed).toBe(false);
    for (const href of ["https://example.invalid", "//example.invalid", "/\\example.invalid"]) {
      await expect(
        db.execute(sql`insert into zaltyko.user_notices (user_id, kind, title, body, href, dedupe_key)
          values (${marta.userId}::uuid, 'team_joined', 'x', 'x', ${href}, ${"a".repeat(64)})`)
      ).rejects.toThrow();
    }
  });
});
