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
import { changeDaysOff, lookDaysOff } from "@/modules/family-access/application/days-off";
import { listFamilyNotices } from "@/modules/family-access/application/family-notice-reads";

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
  let undo: (() => Promise<unknown>) | null = null;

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
    vi.stubEnv("ZALTYKO_FAMILY_ACCESS_ENABLED", "true");
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if ((await db.execute(sql`select to_regclass('zaltyko.family_notices') is null as missing`)).rows[0]!.missing) {
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261114121500_family_access_notices_candidate.sql"), "utf8")));
      undo = () => db.execute(sql`drop table zaltyko.guardian_notification_preferences, zaltyko.family_notice_recipients, zaltyko.family_notices, zaltyko.guardian_access_invitations`);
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
    await undo?.();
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
    expect((await titles(rosa.userId)).sort()).toEqual([expect.stringMatching(/^Sin clase del /), expect.stringMatching(/^Sin clase el /), expect.stringMatching(/^Sí hay clase del /)]);
    await expect(run("reopen", [5, 7])).rejects.toMatchObject({ status: 409 });
  });

  it("does not bring back a class that has ended or that changed its hour", async () => {
    await run("close", [5, 6], { sites: [north] });
    await db.execute(sql`update zaltyko.class_templates set status = 'archived' where id = ${base}::uuid`);
    await db.execute(sql`update zaltyko.class_template_weekdays set starts_at_local = '16:00', ends_at_local = '17:00' where class_template_id = ${tops}::uuid
      and iso_weekday = extract(isodow from ${on(5)}::date)::int`);
    expect(await run("reopen", [5, 6], { sites: [north] })).toMatchObject({ classes: 1 });
    expect([await cancelled(base), await cancelled(tops)]).toEqual([[5, 6], [5]]);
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
