import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { newAdmissionLinkToken } from "@/modules/admissions/application/admission-requests";
import { getBusinessWeek } from "@/modules/business-week/application/business-week";
import { readMarks, saveMark, undoMark } from "@/modules/business-week/application/marks";
import { readClubFacts } from "@/modules/business-week/application/read-facts";
import { weekday } from "@/modules/group-season/domain/dates";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { addDays, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(statement)).rows ?? [];
  } finally {
    await client.end();
  }
}
/** What this suite has to take away when it ends: the next ones find the database as it was. */
const added: string[] = [];
/** Runs a candidate file as it is, with its own begin and commit, if it is not there yet. */
async function install(file: string, there: string, away: string) {
  if ((await run(there)).length) return;
  await run(readFileSync(resolve(process.cwd(), `docs/deployment/candidates/${file}`), "utf8"));
  added.push(away);
}

describe.skipIf(!disposablePgEnabled)("what the week of a club is worked out from, on disposable PostgreSQL", () => {
  let academy: Academy;
  let other: Academy;
  let group: string;
  let classId: string;
  const ids: Record<string, string> = {};
  const now = new Date();
  const day = (n: number) => addDays(academy.today, n);
  const facts = async (of = academy) => readClubFacts(await resolveOwnerScope({ userId: of.owner.userId, organizationId: of.organizationId }), now);
  const session = async (n: number, marks: Record<string, string>, status = "scheduled") => {
    const id = randomUUID();
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${id}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, ${status},
        (${day(n)}::timestamp + time '17:00') at time zone 'Europe/Madrid', (${day(n)}::timestamp + time '18:30') at time zone 'Europe/Madrid')`);
    for (const [name, mark] of Object.entries(marks)) {
      await db.execute(sql`insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
        select organization_id, location_id, ${id}::uuid, id, athlete_id, ${mark}, ${academy.owner.memberId}::uuid from zaltyko.enrollments where athlete_id = ${ids[name]}::uuid`);
    }
    return id;
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("WEEK", 2);
    other = await seedAcademy("WEEK OTHER");
    group = await academy.group("Iniciación", { capacity: 6 });
    classId = await academy.classTemplate("Iniciación", { capacity: 9 });
    await academy.link(group, classId);
    for (const one of [1, 3]) {
      await db.execute(sql`insert into zaltyko.class_template_weekdays (organization_id, class_template_id, iso_weekday, starts_at_local, ends_at_local)
        values (${academy.organizationId}::uuid, ${classId}::uuid, ${one}, '17:00', '18:30')`);
    }
    const money = fees(academy);
    for (const [name, born] of [["Luna", "2018-03-01"], ["Vera", "2018-05-01"], ["Noa", "2019-02-01"], ["Fuera", "2018-01-01"]] as const) {
      ids[name] = await academy.athlete(name);
      await db.execute(sql`update zaltyko.people set date_of_birth = ${born} where id = (select person_id from zaltyko.athletes where id = ${ids[name]}::uuid)`);
      await academy.existingMembership(group, ids[name]!);
      await money.enroll(ids[name]!, classId);
    }
    const { familyId } = await money.family([ids.Luna!, ids.Vera!]);
    ids.family = familyId;
    await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
      select organization_id, guardian_id, 'phone', '600 123 123', '+34600123123', true from zaltyko.family_guardians where family_id = ${familyId}::uuid`);
    // She left: her place in the group and in the class are over, and she is archived.
    await db.execute(sql`update zaltyko.group_memberships set status = 'ended', ends_on = ${day(-10)} where athlete_id = ${ids.Fuera}::uuid`);
    await db.execute(sql`update zaltyko.enrollments set status = 'cancelled', ends_on = ${day(-10)} where athlete_id = ${ids.Fuera}::uuid`);
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${ids.Fuera}::uuid`);
    await session(-24, { Luna: "present", Vera: "late", Noa: "present" });
    await session(-20, { Luna: "absent", Vera: "present", Noa: "present" });
    await session(-16, { Luna: "excused", Vera: "present", Noa: "present" });
    await session(-15, { Luna: "absent" }, "cancelled");
    ids.missing = await session(-2, {});
    await session(-9, { Luna: "absent", Vera: "present", Noa: "present" });
    await session(3, {});
    // The other club has the same and must not be seen.
    const foreign = await other.group("Ajeno");
    await other.existingMembership(foreign, await other.athlete("Ajena"));
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    for (const away of added.reverse()) await run(away);
  });

  it("reads the group, who is in it, who left and what the lists say, and nothing of another club", async () => {
    const read = await facts();
    expect(read).toMatchObject({ today: academy.today, club: "CI group classes WEEK", director: null, country: "ES", currency: "EUR", open: true, link: null, debts: [], marks: [] });
    expect(read.groups).toHaveLength(1);
    expect(read.groups[0]).toMatchObject({ id: group, name: "Iniciación", capacity: 6, taken: 3, fee: null, slots: [{ day: 1, time: "17:00" }, { day: 3, time: "17:00" }], next: { day: day(3), time: "17:00" }, coaches: [], competes: false });
    const of = (name: string) => read.gymnasts.find(({ id }) => id === ids[name]);
    expect(read.gymnasts).toHaveLength(4);
    expect(of("Luna")).toMatchObject({ name: "Luna", born: "2018-03-01", family: ids.family, guardian: "Marta", phone: "600 123 123", group, from: "2026-09-01", to: null });
    expect(of("Luna")!.seen).toEqual([
      { day: day(-24), here: true, excused: false }, { day: day(-20), here: false, excused: false }, { day: day(-16), here: false, excused: true }, { day: day(-9), here: false, excused: false },
    ]);
    expect(of("Noa")).toMatchObject({ family: null, guardian: null, phone: null });
    expect(of("Fuera")).toMatchObject({ to: day(-10), group });
    expect(read.lists).toEqual({ count: 1, id: ids.missing, name: "Iniciación" });
    expect(JSON.stringify(read)).not.toMatch(/Ajen/);
    expect(weekday(read.groups[0]!.next!.day)).toBeGreaterThan(0);
  });

  it("gives the screen the advice and not the club", async () => {
    const week = await getBusinessWeek(await resolveOwnerScope({ userId: academy.owner.userId, organizationId: academy.organizationId }), now);
    const call = [...week.tasks, ...week.others].find(({ id }) => id === "ausentes")!;
    expect(call).toMatchObject({ title: "Llama a la familia de Luna", about: [ids.Luna], people: [{ name: "Marta", phone: "600 123 123" }] });
    expect(call.people[0]!.text).toContain("Hola, Marta. Te escribo de CI group classes WEEK. Gracias por avisarnos de las faltas. Luna no ha venido a las últimas tres clases");
    const list = [...week.tasks, ...week.others].find(({ id }) => id === "listas")!;
    expect(list.open).toEqual({ href: `/owner?organizationId=${academy.organizationId}&sessionId=${ids.missing}`, label: "Pasarla ahora", main: true });
    // No birth date, and nobody the advice does not speak of.
    expect(JSON.stringify(week)).not.toMatch(/2018-|2019-|Noa|born|capacity/);
  });

  it("does not see what the club cannot have yet, and sees it once it can", async () => {
    // Another suite may have left the table there.
    const there = (await db.execute(sql`select to_regclass('zaltyko.admission_requests') is not null as there`)).rows[0]!.there;
    if (!there) expect((await facts()).requests).toBeNull();
    await install("20261110120000_admission_requests_candidate.sql", "select 1 where to_regclass('zaltyko.admission_requests') is not null", "drop table zaltyko.admission_requests, zaltyko.admission_links");
    expect(await facts()).toMatchObject({ requests: [], link: null });
    const link = randomUUID();
    const token = newAdmissionLinkToken();
    await db.execute(sql`insert into zaltyko.admission_links (id, organization_id, location_id, token, enabled, created_by_member_id)
      values (${link}::uuid, ${academy.organizationId}::uuid, null, ${token}, true, ${academy.owner.memberId}::uuid)`);
    for (const [name, status, ago] of [["Nueva", "new", 2], ["Contestada", "contacted", 9], ["Cerrada", "declined", 9]] as const) {
      await db.execute(sql`insert into zaltyko.admission_requests (organization_id, location_id, link_id, submission_id, contact_name, contact_email, contact_phone, athlete_given_name, athlete_birth_year,
          privacy_consent_version, privacy_consent_at, status, created_at, handled_at, handled_by_member_id)
        values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${link}::uuid, ${randomUUID()}::uuid, 'Raquel Soler', 'r@example.invalid', ${status === "new" ? "655 44 33 22" : "llamar tarde"}, ${name}, 2018, '2026-11-10', now(), ${status},
          ${day(-ago)}::timestamp at time zone 'Europe/Madrid', ${status === "new" ? null : `${day(-ago + 1)}T10:00:00Z`}::timestamptz, ${status === "new" ? null : academy.owner.memberId}::uuid)`);
    }
    const read = await facts();
    expect(read.requests!.map(({ gymnast, on, answered }) => [gymnast, on, answered])).toEqual([["Contestada", day(-9), day(-8)], ["Nueva", day(-2), null]]);
    // As a family writes it, WhatsApp would not open; what is not a telephone stays as it was written.
    expect(read.requests!.map(({ phone }) => phone)).toEqual(["llamar tarde", "+34655443322"]);
    expect(read.link).toMatch(new RegExp(`/solicitar-prueba/${token}$`));
    // Another club with the same tables has none of it.
    expect(await facts(other)).toMatchObject({ requests: [], link: null });
  });

  it("knows the fee of a group and who owes one", async () => {
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "true");
    await install("20261223130000_group_monthly_fee_candidate.sql", "select 1 from information_schema.columns where table_schema = 'zaltyko' and table_name = 'groups' and column_name = 'monthly_price_plan_id'", "alter table zaltyko.groups drop column monthly_price_plan_id");
    const money = fees(academy);
    const plan = await money.plan("Iniciación", 4000, [classId]);
    await db.execute(sql`update zaltyko.groups set monthly_price_plan_id = ${plan}::uuid where id = ${group}::uuid`);
    const { rows } = await db.execute(sql`select id::text from zaltyko.enrollments where athlete_id in (${ids.Vera}::uuid, ${ids.Luna}::uuid)`);
    for (const { id } of rows) await money.pay(String(id), plan);
    const payer = (await db.execute(sql`select id::text from zaltyko.family_payers where family_id = ${ids.family}::uuid`)).rows[0]!;
    await money.issue({ familyId: ids.family!, familyPayerId: String(payer.id) }, "2026-10");
    const read = await facts();
    expect(read.groups[0]!.fee).toBe(4000);
    expect(read.debts).toEqual([{ family: ids.family, payer: "Marta", phone: "600 123 123", gymnasts: expect.arrayContaining(["Luna", "Vera"]), cents: 8000, since: expect.stringMatching(/^2026-10-2[89]$/), months: ["2026-10", "2026-10"], group }]);
  });

  it("never puts the telephone of one adult next to the name of another", async () => {
    // The father pays now, he left no telephone, and the mother was written down first.
    const [person, guardian] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${academy.organizationId}::uuid, 'Juan Carlos', 'Paga')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardian}::uuid, ${academy.organizationId}::uuid, ${person}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship) values (${academy.organizationId}::uuid, ${ids.family}::uuid, ${guardian}::uuid, 'parent')`);
    await db.execute(sql`update zaltyko.family_payers set guardian_id = ${guardian}::uuid where family_id = ${ids.family}::uuid`);
    expect((await facts()).debts[0]).toMatchObject({ payer: "Juan Carlos", phone: null });
    await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
      values (${academy.organizationId}::uuid, ${guardian}::uuid, 'phone', '600 999 999', '+34600999999', true)`);
    expect((await facts()).debts[0]).toMatchObject({ payer: "Juan Carlos", phone: "600 999 999" });
    // The call about the gymnast is still for the first one.
    expect((await facts()).gymnasts.find(({ id }) => id === ids.Luna)).toMatchObject({ guardian: "Marta", phone: "600 123 123" });
  });

  it("does not take a trial for somebody who joined, or who left, nor a kept place for an absence", async () => {
    const money = fees(academy);
    for (const [name, status] of [["Prueba", "trial"], ["Desiste", "cancelled"]] as const) {
      ids[name] = await academy.athlete(name);
      const enrollment = await money.enroll(ids[name]!, classId, { status });
      await db.execute(sql`insert into zaltyko.trials (organization_id, location_id, athlete_id, session_id, trial_enrollment_id)
        values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${ids[name]}::uuid, ${ids.missing}::uuid, ${enrollment}::uuid)`);
    }
    const { gymnasts } = await facts();
    expect(gymnasts.filter(({ id }) => id === ids.Prueba || id === ids.Desiste)).toEqual([]);
    expect(gymnasts.find(({ id }) => id === ids.Noa)).toMatchObject({ paused: false, to: null });
    await db.execute(sql`update zaltyko.group_memberships set status = 'paused' where athlete_id = ${ids.Noa}::uuid`);
    expect((await facts()).gymnasts.find(({ id }) => id === ids.Noa)).toMatchObject({ paused: true, to: null });
    await db.execute(sql`update zaltyko.group_memberships set status = 'active' where athlete_id = ${ids.Noa}::uuid`);
  });

  it("does not promise twice what fits in a class of two groups, nor what a class of next year will have", async () => {
    const [one, two] = [await academy.group("Mitad A"), await academy.group("Mitad B")];
    const shared = await academy.classTemplate("Compartida", { capacity: 20 });
    await academy.link(one, shared);
    await academy.link(two, shared);
    const later = await academy.classTemplate("Del curso que viene", { capacity: 30, from: day(60) });
    const next = await academy.group("Nuevo");
    await academy.link(next, later);
    const read = await facts();
    expect([one, two, next].map((id) => read.groups.find((each) => each.id === id)!.capacity)).toEqual([null, null, null]);
  });

  it("keeps what she marks, once, lets her undo it and does not mix clubs", async () => {
    const zone = "Europe/Madrid";
    const mark = randomUUID();
    const command = { organizationId: academy.organizationId, mark, advice: "ausentes", state: "done" as const, about: [ids.Luna!] };
    await saveMark(academy.owner.userId, command);
    await saveMark(academy.owner.userId, command);
    expect(await readMarks(academy.organizationId, new Date(), zone)).toEqual([{ advice: "ausentes", state: "done", about: [ids.Luna], on: academy.today }]);
    expect(await readMarks(other.organizationId, new Date(), zone)).toEqual([]);
    const all = async () => { const week = await getBusinessWeek(await resolveOwnerScope({ userId: academy.owner.userId, organizationId: academy.organizationId })); return [...week.tasks, ...week.others].map(({ id }) => id); };
    expect(await all()).not.toContain("ausentes");
    // From another club nothing is undone here.
    await undoMark(other.owner.userId, { organizationId: other.organizationId, mark });
    expect(await all()).not.toContain("ausentes");
    await undoMark(academy.owner.userId, { organizationId: academy.organizationId, mark });
    await undoMark(academy.owner.userId, { organizationId: academy.organizationId, mark });
    expect(await all()).toContain("ausentes");
  });

  it("opens for a club with nothing in it", async () => {
    const empty = await seedAcademy("WEEK EMPTY");
    const week = await getBusinessWeek(await resolveOwnerScope({ userId: empty.owner.userId, organizationId: empty.organizationId }));
    expect(week).toMatchObject({ started: false, tasks: [], others: [], health: { gymnasts: 0, fill: null } });
  });
});
