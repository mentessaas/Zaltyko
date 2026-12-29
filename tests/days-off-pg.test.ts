import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as Array<{ to: string; subject: string }> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/email-service", () => ({
  sendEmailWithLogging: vi.fn(async (message: { to: string; subject: string }) => (mail.sent.push(message), true)),
}));

import { db } from "@/db";
import { leaveFutureClasses, setClassCoaches } from "@/modules/coach-assignment/application/coach-assignment-service";
import { changeDaysOff, lookDaysOff } from "@/modules/family-access/application/days-off";
import { listFamilyNotices } from "@/modules/family-access/application/family-notice-reads";
import { changeClassSlot } from "@/modules/scheduling/application/class-slot-service";
import { closeClass } from "@/modules/scheduling/application/class-closing-service";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";


describe.skipIf(!disposablePgEnabled)("closing the club some days, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  let north: string;
  let south: string;
  let base: string;
  let tops: string;
  let sur: string;
  let rosa: { userId: string; email: string };
  const undo: Array<() => Promise<unknown>> = [];

  const account = async (athleteIds: string[], name: string) => {
    const userId = randomUUID();
    const email = `ci-off-${userId}@example.invalid`;
    await db.execute(sql`insert into auth.users (id, email, email_confirmed_at) values (${userId}::uuid, ${email}, now())`);
    const { familyId } = await family(club, athleteIds, { name, email, phone: "+34600000000" });
    await db.execute(sql`update zaltyko.family_guardians set can_view_athletes = true where family_id = ${familyId}::uuid`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid
      where id = (select guardian_id from zaltyko.family_guardians where family_id = ${familyId}::uuid)`);
    return { userId, email };
  };
  /** Every day at 17:00, for the thirty days ahead. */
  const daily = async (name: string, locationId: string, athleteIds: string[]) => {
    const id = await club.classTemplate(name, { locationId });
    await db.execute(sql`insert into zaltyko.class_template_weekdays (organization_id, class_template_id, iso_weekday, starts_at_local, ends_at_local)
      select ${club.organizationId}::uuid, ${id}::uuid, d, '17:00', '18:30' from generate_series(1, 7) d`);
    await db.execute(sql`insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
      select ${club.organizationId}::uuid, ${locationId}::uuid, ${id}::uuid, 'scheduled', (d + time '17:00') at time zone 'Europe/Madrid', (d + time '18:30') at time zone 'Europe/Madrid'
      from (select (${club.today}::date + n) as d from generate_series(1, 30) n) days`);
    for (const athleteId of athleteIds) {
      await db.execute(sql`insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
        values (${club.organizationId}::uuid, ${locationId}::uuid, ${athleteId}::uuid, ${id}::uuid, 'active', '2026-01-01', 'owner')`);
    }
    return id;
  };
  const on = (n: number) => addDays(club.today, n);
  const run = (action: "close" | "reopen", days: [number, number], extra: { sites?: string[]; actor?: Actor; key?: string; name?: string } = {}) =>
    changeDaysOff({
      actor: extra.actor ?? club.owner,
      idempotencyKey: extra.key ?? `days-off-${randomUUID()}`,
      command: { organizationId: club.organizationId, locationIds: extra.sites ?? [north, south], action, from: on(days[0]), to: on(days[1]), name: extra.name ?? "Navidad" },
    });
  const look = (days: [number, number], actor = club.owner, sites = [north, south]) =>
    lookDaysOff({ actor, command: { organizationId: club.organizationId, locationIds: sites, action: "look", from: on(days[0]), to: on(days[1]) } });
  const cancelled = async (templateId: string) =>
    (await db.execute(sql`select ((starts_at at time zone 'Europe/Madrid')::date - ${club.today}::date)::int as n from zaltyko.sessions
      where class_template_id = ${templateId}::uuid and status = 'cancelled' order by 1`)).rows.map(({ n }) => n);
  const titles = async (userId: string) => (await listFamilyNotices({ userId })).flatMap(({ notices }) => notices).map(({ title }) => title);

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["ZALTYKO_FAMILY_ACCESS_ENABLED", "ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED"]) vi.stubEnv(flag, "true");
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if ((await db.execute(sql`select to_regclass('zaltyko.family_notices') is null as missing`)).rows[0]!.missing) {
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261114121500_family_access_notices_candidate.sql"), "utf8")));
      undo.push(() => db.execute(sql`drop table zaltyko.guardian_notification_preferences, zaltyko.family_notice_recipients, zaltyko.family_notices, zaltyko.guardian_access_invitations`));
    }
    if ((await db.execute(sql`select to_regclass('zaltyko.class_template_staff') is null as missing`)).rows[0]!.missing) {
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261111180000_coach_assignment_candidate.sql"), "utf8")));
      // As it was, for the suites that share this database (coach-assignment-pg.test.ts).
      undo.push(() =>
        db.transaction(async (tx) => {
          await tx.execute(sql`drop table zaltyko.session_staff_overrides, zaltyko.class_template_staff`);
          await tx.execute(sql`grant select on table zaltyko.session_staff to authenticated`);
          await tx.execute(sql`alter table zaltyko.session_staff drop constraint session_staff_profile_fk`);
          await tx.execute(sql`alter table zaltyko.session_staff add constraint session_staff_profile_fk
            foreign key (organization_id, staff_profile_id) references zaltyko.staff_profiles (organization_id, id) on delete restrict`);
        })
      );
    }
  });
  beforeEach(async () => {
    mail.sent = [];
    club = await seedAcademy(`OFF ${randomUUID().slice(0, 6)}`, 2);
    [north, south] = club.locationIds as [string, string];
    const [alma, triana, noa] = [await club.athlete("Alma"), await club.athlete("Triana"), await club.athlete("Noa")];
    [base, tops, sur] = [await daily("Base", north, [alma]), await daily("Tops", north, [alma, triana]), await daily("Sur", south, [noa])];
    rosa = await account([alma, triana], "Rosa");
    await account([noa], "Pilar");
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    for (const step of undo.reverse()) await step();
  });

  it("cancels every class of those days, in every site, with one notice for each family", async () => {
    expect(await look([5, 9])).toEqual({ classes: 15, families: 2, untold: 0, closed: [] });
    // One more girl, whose family has no account.
    await db.execute(sql`insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
      values (${club.organizationId}::uuid, ${north}::uuid, ${await club.athlete("Sola")}::uuid, ${base}::uuid, 'active', '2026-01-01', 'owner')`);
    expect(await look([5, 9])).toMatchObject({ families: 2, untold: 1 });
    expect(await run("close", [5, 9])).toMatchObject({ classes: 15, families: 2, replayed: false });
    for (const id of [base, tops, sur]) expect(await cancelled(id)).toEqual([5, 6, 7, 8, 9]);
    // Two daughters, two classes, five days: one notice and one mail.
    expect(await titles(rosa.userId)).toEqual([expect.stringMatching(/^Sin clase del /)]);
    expect(mail.sent.filter(({ to }) => to === rosa.email)).toHaveLength(1);
    expect(await look([5, 9])).toEqual({ classes: 0, families: 0, untold: 0, closed: [{ from: on(5), to: on(9), name: "Navidad", classes: 15 }] });
  });

  it("asked twice with the same key is done once, and with other days is refused", async () => {
    const key = `days-off-${randomUUID()}`;
    await run("close", [5, 6], { key });
    expect(await run("close", [5, 6], { key })).toMatchObject({ classes: 6, replayed: true });
    await expect(run("close", [5, 7], { key })).rejects.toMatchObject({ status: 409 });
    expect(mail.sent.filter(({ to }) => to === rosa.email)).toHaveLength(1);
  });

  it("opens again only what those days closed, and says so", async () => {
    // One the club had cancelled by itself stays cancelled.
    await db.execute(sql`update zaltyko.sessions set status = 'cancelled', cancellation_reason = 'Fiebre' where class_template_id = ${base}::uuid
      and (starts_at at time zone 'Europe/Madrid')::date = ${on(6)}::date`);
    await run("close", [5, 7]);
    await run("close", [20, 20], { name: "" });
    expect((await look([1, 1])).closed.map(({ name, classes }) => [name, classes])).toEqual([["Navidad", 8], ["", 3]]);
    expect(await run("reopen", [5, 7])).toMatchObject({ classes: 8, families: 2 });
    expect(await cancelled(base)).toEqual([6, 20]);
    expect(await cancelled(tops)).toEqual([20]);
    expect((await titles(rosa.userId)).sort()).toEqual([expect.stringMatching(/^Sin clase del /), expect.stringMatching(/^Sin clase el /), expect.stringMatching(/^Vuelve a haber clase del /)]);
    await expect(run("reopen", [5, 7])).rejects.toMatchObject({ status: 409 });
  });

  /** Weekday of a day, as the calendar counts them. */
  const weekdayOf = (n: number) => ((new Date(`${on(n)}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const slot = (templateId: string, isoWeekday: number, next: { isoWeekday: number; startsAtLocal: string; endsAtLocal: string }) =>
    changeClassSlot({ organizationId: club.organizationId, classTemplateId: templateId, slot: { isoWeekday, startsAtLocal: "17:00" }, next, idempotencyKey: `slot-${randomUUID()}`, actor: club.owner });
  const timetable = async (templateId: string, from: number, to: number) =>
    (await db.execute(sql`select ((starts_at at time zone 'Europe/Madrid')::date - ${club.today}::date)::int as n, to_char(starts_at at time zone 'Europe/Madrid', 'HH24:MI') as at, to_char(ends_at at time zone 'Europe/Madrid', 'HH24:MI') as until
      from zaltyko.sessions where class_template_id = ${templateId}::uuid and status = 'scheduled'
        and (starts_at at time zone 'Europe/Madrid')::date between ${on(from)}::date and ${on(to)}::date order by starts_at`)).rows.map(({ n, at, until }) => `${n} ${at}-${until}`);

  it("a class that changes its hour while the club is closed comes back at the new one", async () => {
    await run("close", [8, 14], { sites: [north] });
    await slot(base, weekdayOf(9), { isoWeekday: weekdayOf(9), startsAtLocal: "18:00", endsAtLocal: "19:00" });
    expect(await timetable(base, 9, 9)).toEqual([]);
    await run("reopen", [8, 14], { sites: [north] });
    expect(await timetable(base, 8, 10)).toEqual(["8 17:00-18:30", "9 18:00-19:00", "10 17:00-18:30"]);
  });

  it("a class that moves to another day is given if that day is open, and off if it is closed", async () => {
    // Only one day a week: Monday.
    await db.execute(sql`delete from zaltyko.class_template_weekdays where class_template_id = ${base}::uuid and iso_weekday <> 1`);
    await db.execute(sql`delete from zaltyko.sessions where class_template_id = ${base}::uuid and extract(isodow from starts_at at time zone 'Europe/Madrid') <> 1`);
    const monday = Array.from({ length: 7 }, (_, n) => n + 8).find((n) => weekdayOf(n) === 1)!;
    await run("close", [monday, monday + 1], { sites: [north] });
    // To Friday, which is open: that week has its class.
    const changed = await slot(base, 1, { isoWeekday: 5, startsAtLocal: "17:00", endsAtLocal: "18:30" });
    expect(await timetable(base, monday, monday + 6)).toEqual([`${monday + 4} 17:00-18:30`]);
    expect(changed.firstOn).not.toBeNull();
    // And back to Tuesday, which is closed.
    await slot(base, 5, { isoWeekday: 2, startsAtLocal: "17:00", endsAtLocal: "18:30" });
    expect(await timetable(base, monday, monday + 6)).toEqual([]);
    await run("reopen", [monday, monday + 1], { sites: [north] });
    expect(await timetable(base, monday, monday + 6)).toEqual([`${monday + 1} 17:00-18:30`]);
  });

  it("a class that ends while the club is closed does not come back", async () => {
    await run("close", [5, 6], { sites: [north] });
    await closeClass({ organizationId: club.organizationId, classTemplateId: base, lastDay: club.today, idempotencyKey: `end-${randomUUID()}`, actor: club.owner });
    expect((await look([1, 1])).closed).toEqual([{ from: on(5), to: on(6), name: "Navidad", classes: 2 }]);
    expect(await run("reopen", [5, 6], { sites: [north] })).toMatchObject({ classes: 2, stillCancelled: 0 });
    expect(await timetable(base, 1, 30)).toEqual([]);
  });

  it("comes back with the coaches of now, not with who left meanwhile", async () => {
    const coach = async (name: string) => {
      const [{ memberId }, personId, id] = [await club.member("coach"), randomUUID(), randomUUID()];
      await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${personId}::uuid, ${club.organizationId}::uuid, ${name}, 'Prueba')`);
      await db.execute(sql`insert into zaltyko.staff_profiles (id, organization_id, person_id, member_id, is_active) values (${id}::uuid, ${club.organizationId}::uuid, ${personId}::uuid, ${memberId}::uuid, true)`);
      return id;
    };
    const [ana, eva] = [await coach("Ana"), await coach("Eva")];
    const name = (templateId: string, staffProfileIds: string[], expectedStaffProfileIds: string[]) =>
      setClassCoaches({ actor: club.owner, classTemplateId: templateId, command: { organizationId: club.organizationId, clientRequestId: randomUUID(), staffProfileIds, expectedStaffProfileIds } });
    await name(base, [ana], []);
    await name(tops, [ana], []);
    await run("close", [5, 6], { sites: [north] });
    await name(base, [eva], [ana]);
    await db.transaction((tx) => leaveFutureClasses(tx, { organizationId: club.organizationId, staffProfileIds: [ana] } as never));
    await run("reopen", [5, 6], { sites: [north] });
    const who = async (templateId: string) =>
      (await db.execute(sql`select distinct staff.staff_profile_id::text as id from zaltyko.sessions s join zaltyko.session_staff staff on staff.session_id = s.id
        where s.class_template_id = ${templateId}::uuid and (s.starts_at at time zone 'Europe/Madrid')::date between ${on(5)}::date and ${on(6)}::date`)).rows.map(({ id }) => id);
    expect([await who(base), await who(tops)]).toEqual([[eva], []]);
  });

  it("when some class stays cancelled, the notice does not say that everything is open", async () => {
    await run("close", [6, 6], { name: "Nochebuena" });
    await run("close", [5, 7]);
    expect(await run("reopen", [5, 7])).toMatchObject({ classes: 6, stillCancelled: 3 });
    expect((await titles(rosa.userId)).filter((title) => !title.startsWith("Sin clase"))).toEqual([expect.stringMatching(/^Vuelve a haber clase del /)]);
    expect(await cancelled(base)).toEqual([6]);
  });

  it("closes one site and leaves the other", async () => {
    await run("close", [5, 5], { sites: [south] });
    expect([await cancelled(base), await cancelled(sur)]).toEqual([[], [5]]);
    expect(await titles(rosa.userId)).toEqual([]);
  });

  it("is not for coaches, nor for a manager of another site, nor for another club", async () => {
    const [coach, manager, other] = [await club.member("coach"), await club.member("manager", south), await seedAcademy("OFF OTHER")];
    for (const actor of [coach, manager, other.owner]) {
      await expect(run("close", [5, 5], { actor })).rejects.toMatchObject({ status: expect.any(Number) });
      await expect(look([5, 5], actor)).rejects.toMatchObject({ status: expect.any(Number) });
    }
    await expect(run("close", [5, 5], { sites: [other.locationIds[0]!] })).rejects.toMatchObject({ status: expect.any(Number) });
    expect([await cancelled(base), await cancelled(sur)]).toEqual([[], []]);
    expect(await run("close", [5, 5], { actor: manager, sites: [south] })).toMatchObject({ classes: 1 });
  });

  it("refuses days that passed, days too far away and days without class", async () => {
    await expect(run("close", [-1, 2])).rejects.toMatchObject({ status: 422 });
    await expect(run("close", [5, 61])).rejects.toMatchObject({ status: 422 });
    await expect(run("close", [40, 41])).rejects.toMatchObject({ status: 409 });
  });

  it("two people closing the same days at once do it once", async () => {
    const both = await Promise.allSettled([run("close", [5, 6]), run("close", [5, 6])]);
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(mail.sent.filter(({ to }) => to === rosa.email)).toHaveLength(1);
  });
});
