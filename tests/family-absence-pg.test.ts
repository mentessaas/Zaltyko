import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { recordAttendance } from "@/modules/attendance/application/attendance-service";
import { setFamilyAbsence } from "@/modules/attendance/application/family-absence";
import { loadCoachSessionCandidatePage } from "@/modules/habitual-use/application/coach-reminders";
import { getOwnerAttentionItems } from "@/modules/owner-dashboard/application/attention-items";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getOwnerCalendar } from "@/modules/scheduling/application/calendar-sessions";
import { previewClassClosing } from "@/modules/scheduling/application/class-closing-service";
import { announceAbsences } from "@/modules/user-notices/application/club-notices";
import { listUserNotices } from "@/modules/user-notices/application/user-notices";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, commandKey, seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("Hoy no va, on disposable PostgreSQL", { timeout: 20_000 }, () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let owner: Actor;
  let marta: Actor;
  let profileId: string;
  let classId: string;
  let alma: string;
  let vera: string;
  let rosa: string;
  let pilar: string;
  let bell = false;

  const account = async (athleteId: string, name: string, canSee = true) => {
    const userId = randomUUID();
    const email = `ci-absence-${userId}@example.invalid`;
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${email})`);
    const { familyId } = await family(academy, [athleteId], { name, email, phone: "+34600000000" });
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid
      where id = (select guardian_id from zaltyko.family_guardians where family_id = ${familyId}::uuid)`);
    await db.execute(sql`update zaltyko.family_guardians set can_view_athletes = ${canSee} where family_id = ${familyId}::uuid`);
    return userId;
  };
  const session = async (hours: number, status = "scheduled") => {
    const id = randomUUID();
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${id}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, ${status},
        now() + make_interval(hours => ${hours}), now() + make_interval(hours => ${hours}, mins => 90))`);
    await db.execute(sql`insert into zaltyko.session_staff (organization_id, session_id, staff_profile_id, assignment_role)
      values (${academy.organizationId}::uuid, ${id}::uuid, ${profileId}::uuid, 'coach')`);
    return id;
  };
  const marks = async (sessionId: string) =>
    (await db.execute(sql`select status::text as status, recorded_by_member_id is null as "byFamily" from zaltyko.attendance_records
      where session_id = ${sessionId}::uuid order by recorded_at`)).rows;
  const enrollmentOf = async (athleteId: string) =>
    String((await db.execute(sql`select id::text from zaltyko.enrollments where athlete_id = ${athleteId}::uuid`)).rows[0]!.id);
  const byCoach = async (sessionId: string, athleteId: string, status: "present" | "absent" | "excused") =>
    recordAttendance({ organizationId: academy.organizationId, sessionId, enrollmentId: await enrollmentOf(athleteId), status, idempotencyKey: commandKey(), actor: marta });
  const tell = (userId: string, sessionId: string, athleteId: string, absent = true) => setFamilyAbsence({ userId, body: { sessionId, athleteId, absent } });

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_USER_NOTICES_ENABLED", "true");
    if (!(await db.execute(sql`select to_regclass('zaltyko.user_notices') is not null as present`)).rows[0]!.present) {
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261224120000_user_notices_candidate.sql"), "utf8")));
      bell = true;
    }
    academy = await seedAcademy("ABSENCE");
    [owner, marta] = [await academy.member("owner"), await academy.member("coach", academy.locationIds[0])];
    const person = randomUUID();
    profileId = randomUUID();
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${person}::uuid, ${academy.organizationId}::uuid, 'Marta', 'Prueba')`);
    await db.execute(sql`insert into zaltyko.staff_profiles (id, organization_id, person_id, member_id)
      values (${profileId}::uuid, ${academy.organizationId}::uuid, ${person}::uuid, ${marta.memberId}::uuid)`);
    classId = await academy.classTemplate("Base 3");
    [alma, vera] = [await academy.athlete("Alma"), await academy.athlete("Vera")];
    for (const id of [alma, vera]) await academy.pricedEnrollment(id, classId);
    [rosa, pilar] = [await account(alma, "Rosa"), await account(vera, "Pilar")];
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled && bell) await db.execute(sql`drop table zaltyko.user_notices`);
  });

  it("puts her on the list as whoever gave notice, once, and takes it back", async () => {
    const id = await session(5);
    expect(await tell(rosa, id, alma)).toMatchObject({ absent: true, changed: true });
    expect(await tell(rosa, id, alma)).toMatchObject({ absent: true, changed: false });
    expect(await marks(id)).toEqual([{ status: "excused", byFamily: true }]);
    expect(await tell(rosa, id, alma, false)).toMatchObject({ absent: false, changed: true });
    expect(await tell(rosa, id, alma, false)).toMatchObject({ absent: false, changed: false });
    expect(await marks(id)).toEqual([]);
    const audit = await db.execute(sql`select action from zaltyko.audit_log where metadata->>'sessionId' = ${id} order by created_at`);
    expect(audit.rows.map(({ action }) => action)).toEqual(["attendance.family_told", "attendance.family_withdrew"]);
  });

  it("another family, a tutor who may not see her and a class that is not hers all find nothing", async () => {
    const id = await session(6);
    const blind = await account(alma, "Tutor sin permiso", false);
    for (const [userId, athleteId] of [[pilar, alma], [blind, alma], [owner.userId, alma], [rosa, randomUUID()]] as const) {
      await expect(tell(userId, id, athleteId)).rejects.toMatchObject({ status: 404 });
    }
    await expect(tell(rosa, randomUUID(), alma)).rejects.toMatchObject({ status: 404 });
    expect(await marks(id)).toEqual([]);
  });

  it("not for a class that has started, is over or was cancelled", async () => {
    // From its first minute it is the coach's list: a later tap of the family would win over hers.
    for (const hours of [-3, 0]) await expect(tell(rosa, await session(hours), alma)).rejects.toMatchObject({ status: 409 });
    await expect(tell(rosa, await session(7, "cancelled"), alma)).rejects.toMatchObject({ status: 409 });
  });

  it("what the coach wrote wins, and the family does not undo it", async () => {
    const id = await session(1);
    await byCoach(id, alma, "present");
    await expect(tell(rosa, id, alma)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("ya la ha apuntado") });
    await byCoach(id, vera, "excused");
    expect(await tell(pilar, id, vera)).toMatchObject({ changed: false });
    await expect(tell(pilar, id, vera, false)).rejects.toMatchObject({ status: 409 });
    // She came after all: the coach puts her in, and from then on it is the coach's mark.
    const later = await session(8);
    await tell(rosa, later, alma);
    await byCoach(later, alma, "present");
    expect(await marks(later)).toEqual([{ status: "present", byFamily: false }]);
    await expect(tell(rosa, later, alma, false)).resolves.toMatchObject({ changed: false });
  });

  it("a list taken a little early keeps everybody: her notice is not taken back from under it", async () => {
    const id = await session(1);
    await tell(rosa, id, alma);
    await byCoach(id, vera, "present");
    await expect(tell(rosa, id, alma, false)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("Ya han pasado lista") });
    expect(await marks(id)).toHaveLength(2);
    // Another gymnast noted beforehand is not a list taken.
    const other = await session(30);
    await tell(rosa, other, alma);
    await byCoach(other, vera, "excused");
    expect(await tell(rosa, other, alma, false)).toMatchObject({ changed: true });
  });

  it("a family and the club at once never block each other for good", async () => {
    const id = await session(11);
    // What saving a list or cancelling a class does: the organization first, the class after it.
    let telling: Promise<unknown> = Promise.resolve();
    await db.transaction(async (tx) => {
      await tx.execute(sql`select id from zaltyko.organizations where id = ${academy.organizationId}::uuid for update`);
      telling = tell(rosa, id, alma);
      telling.catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 400));
      await tx.execute(sql`select id from zaltyko.sessions where id = ${id}::uuid for update`);
    });
    await expect(telling).resolves.toMatchObject({ changed: true });
  });

  it("two taps at once leave one mark", async () => {
    const id = await session(9);
    const results = await Promise.all([tell(rosa, id, alma), tell(rosa, id, alma), tell(rosa, id, alma)]);
    expect(results.filter(({ changed }) => changed)).toHaveLength(1);
    expect(await marks(id)).toHaveLength(1);
  });

  it("whoever gives the class has one notice that says how many, without names", async () => {
    const id = await session(10);
    const organizationId = academy.organizationId;
    const mine = async () => (await listUserNotices(marta.userId)).notices.filter(({ href }) => href.includes(id));
    await tell(rosa, id, alma);
    await announceAbsences({ organizationId, sessionId: id, change: "told" });
    expect((await mine()).map(({ title }) => title)).toEqual(["Una gimnasta no va a Base 3"]);
    await tell(pilar, id, vera);
    await announceAbsences({ organizationId, sessionId: id, change: "told" });
    expect((await mine()).map(({ title }) => title)).toEqual(["2 gimnastas no van a Base 3"]);
    expect(JSON.stringify(await mine())).not.toMatch(/Alma|Vera/);
    await tell(rosa, id, alma, false);
    await announceAbsences({ organizationId, sessionId: id, change: "withdrawn" });
    expect((await mine()).map(({ title }) => title)).toEqual(["Una gimnasta no va a Base 3"]);
    await tell(pilar, id, vera, false);
    await announceAbsences({ organizationId, sessionId: id, change: "withdrawn" });
    expect(await mine()).toEqual([]);
    expect((await listUserNotices(owner.userId)).notices).toEqual([]);
    // With nobody assigned, whoever runs the site hears it.
    await db.execute(sql`delete from zaltyko.session_staff where session_id = ${id}::uuid`);
    await tell(rosa, id, alma);
    await announceAbsences({ organizationId, sessionId: id, change: "told" });
    expect((await listUserNotices(owner.userId)).notices).toHaveLength(1);
  });

  it("a family's notice is not a list taken: the coach and the direction are still reminded", async () => {
    // Noon in Madrid, so that it is no hour of silence whenever this runs.
    const noon = new Date(`${academy.today}T11:00:00Z`);
    const earlier = async (end: Date) => {
      const id = randomUUID();
      await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${id}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, 'scheduled',
          ${end.toISOString()}::timestamptz - interval '1 hour', ${end.toISOString()}::timestamptz)`);
      await db.execute(sql`insert into zaltyko.session_staff (organization_id, session_id, staff_profile_id, assignment_role)
        values (${academy.organizationId}::uuid, ${id}::uuid, ${profileId}::uuid, 'coach')`);
      return id;
    };
    const markIn = (sessionId: string, athleteId: string, status: string, memberId: string | null) =>
      db.execute(sql`insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
        select organization_id, location_id, ${sessionId}::uuid, id, athlete_id, ${status}, ${memberId}::uuid from zaltyko.enrollments where athlete_id = ${athleteId}::uuid`);

    const lesson = await earlier(new Date(noon.getTime() - 3_600_000));
    const reminded = async () =>
      (await loadCoachSessionCandidatePage({ kind: "missing_attendance", now: noon })).candidates.some(({ sessionId }) => sessionId === lesson);
    await markIn(lesson, alma, "excused", null);
    expect(await reminded()).toBe(true);
    await markIn(lesson, vera, "present", marta.memberId);
    expect(await reminded()).toBe(false);

    const scope = await resolveOwnerScope({ userId: owner.userId, organizationId: academy.organizationId });
    const missing = async () => (await getOwnerAttentionItems({ scope, includeFinancials: false })).unrecordedSessions.count;
    const yesterday = await earlier(new Date(Date.now() - 26 * 3_600_000));
    const before = await missing();
    await markIn(yesterday, alma, "excused", null);
    expect(await missing()).toBe(before);
    await markIn(yesterday, vera, "present", marta.memberId);
    expect(await missing()).toBe(before - 1);

    // Everybody gave notice: nobody is left to mark, and nobody is asked for that list.
    const empty = await earlier(new Date(Date.now() - 50 * 3_600_000));
    expect(await missing()).toBe(before);
    for (const id of [alma, vera]) await markIn(empty, id, "excused", null);
    expect(await missing()).toBe(before - 1);

    // The week says the same as the reminders.
    const day = (date: Date) => date.toISOString().slice(0, 10);
    const lonely = await earlier(new Date(Date.now() - 74 * 3_600_000));
    await markIn(lonely, alma, "excused", null);
    const week = await getOwnerCalendar({ scope, from: day(new Date(Date.now() - 5 * 86_400_000)), to: day(new Date()) } as Parameters<typeof getOwnerCalendar>[0]);
    const recorded = (id: string) => week.sessions.find((item) => item.id === id)!.recordedAttendance;
    expect([recorded(lonely), recorded(yesterday), recorded(empty)]).toEqual([0, 2, 2]);
  });

  it("a notice for next week does not stop the club from closing the class", async () => {
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "true");
    const id = await session(24 * 8);
    await tell(rosa, id, alma);
    const command = { organizationId: academy.organizationId, classTemplateId: classId, lastDay: academy.today, actor: owner };
    // Marks of the club after today, left by other cases, are what does stop it.
    await db.execute(sql`delete from zaltyko.attendance_records where recorded_by_member_id is not null and organization_id = ${academy.organizationId}::uuid`);
    await expect(previewClassClosing(command as Parameters<typeof previewClassClosing>[0])).resolves.toMatchObject({ lastDay: academy.today });
    await byCoach(id, vera, "excused");
    await expect(previewClassClosing(command as Parameters<typeof previewClassClosing>[0])).rejects.toMatchObject({ status: 409 });
  });
});
