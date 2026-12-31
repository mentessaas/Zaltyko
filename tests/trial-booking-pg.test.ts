import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as Array<{ to: string; subject: string; text: string; key: string }>, fail: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/send-once", () => ({
  sendOnce: async (message: { to: string; subject: string; text: string; key: string }) => {
    if (mail.fail) return false;
    mail.sent.push(message);
    return true;
  },
  hasGoneOut: async () => false,
}));

import { db } from "@/db";
import { countNewTrialRequests } from "@/modules/admissions/application/admission-attention";
import { anonymizeTrialRequest, changeTrialRequestStatus, convertTrialRequest, listOwnerTrialRequests, newAdmissionLinkToken } from "@/modules/admissions/application/admission-requests";
import { getClubRules, saveClubRules } from "@/modules/club-rules/application/club-rules";
import type { TrialRules } from "@/modules/club-rules/domain/trials";
import { readClubFacts } from "@/modules/business-week/application/read-facts";
import { getClubPending } from "@/modules/owner-dashboard/application/club-pending";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { actOnBooking, confirmBooking, createBooking as write, passPlaces, readBooking, readVisitors } from "@/modules/trial-booking/application/bookings";
import { readTrialOffer } from "@/modules/trial-booking/application/offer";
import { deliverBookingMail, runTrialBookings } from "@/modules/trial-booking/application/rounds";
import { forgetTrialBookingInstalled, isTrialBookingInstalled } from "@/modules/trial-booking/application/storage";
import type { CreateBooking } from "@/modules/trial-booking/domain/booking";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { addDays, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;
const HOUR = 3_600_000;

async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(statement)).rows ?? [];
  } finally {
    await client.end();
  }
}
const candidate = (file: string) => readFileSync(resolve(process.cwd(), `docs/deployment/candidates/${file}`), "utf8");

describe.skipIf(!disposablePgEnabled)("a trial that a family books, on disposable PostgreSQL", () => {
  const added: string[] = [];
  let academy: Academy;
  let other: Academy;
  let token: string;
  let group: string;
  let full: string;
  let sessions: string[];
  const now = new Date();
  const year = now.getUTCFullYear();

  /** A club with a group of rhythmic that has places, and another one that is full. */
  async function club(label: string) {
    const made = await seedAcademy(label);
    const link = newAdmissionLinkToken();
    await db.execute(sql`insert into zaltyko.admission_links (organization_id, location_id, token, created_by_member_id) values (${made.organizationId}::uuid, null, ${link}, ${made.owner.memberId}::uuid)`);
    return { made, link };
  }
  async function groupWith(name: string, capacity: number, gymnasts: number) {
    const id = await academy.group(name, { capacity });
    const classId = await academy.classTemplate(name, { capacity: 20 });
    await academy.link(id, classId);
    const ids: string[] = [];
    for (let day = 2; day <= 8; day += 2) {
      const session = randomUUID();
      ids.push(session);
      await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${session}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, 'scheduled',
          (${addDays(academy.today, day)}::timestamp + time '17:00') at time zone 'Europe/Madrid', (${addDays(academy.today, day)}::timestamp + time '18:30') at time zone 'Europe/Madrid')`);
    }
    for (let n = 0; n < gymnasts; n += 1) {
      const athlete = await academy.athlete(`Vega ${n}`);
      await db.execute(sql`update zaltyko.people set date_of_birth = ${`${year - 8}-05-01`} where id = (select person_id from zaltyko.athletes where id = ${athlete}::uuid)`);
      await academy.existingMembership(id, athlete);
    }
    return { id, ids };
  }
  const rules = async (trials: TrialRules, of = academy) => {
    const { seen, rules: before } = await getClubRules(of.organizationId);
    await saveClubRules(of.owner.userId, { organizationId: of.organizationId, seen, rules: { ...before, sports: of === academy ? { [group]: "gr", [full]: "gaf" } : {}, trials } });
  };
  const ask = (want: CreateBooking["want"], more: Partial<CreateBooking> = {}): CreateBooking => ({
    linkToken: token, submissionId: randomUUID(), contactName: "Marta", contactEmail: `f-${randomUUID()}@example.invalid`, contactPhone: null, athleteGivenName: "Mía",
    athleteBirthYear: year - 8, privacyConsent: true, website: null, sport: "gr", experience: "none", want, ...more,
  });
  /** As a family does: it books, and presses in the email that comes. */
  const createBooking = async (organizationId: string, booking: CreateBooking, at = new Date()) => {
    const made = await write(organizationId, booking, at);
    const key = String((await db.execute(sql`select key from zaltyko.trial_bookings where id = ${made.bookingId}::uuid`)).rows[0]!.key);
    if (made.state !== "sent") return { ...made, key };
    const { state } = await actOnBooking(key, booking.want.kind === "book" ? { action: "move", sessionId: booking.want.sessionId } : { action: "wait" }, at);
    return { ...made, key, state };
  };
  const versionOf = async (requestId: string) => Number((await db.execute(sql`select version from zaltyko.trial_bookings where request_id = ${requestId}::uuid`)).rows[0]!.version);
  const scope = () => resolveOwnerScope({ userId: academy.owner.userId, organizationId: academy.organizationId });
  const state = async (key: string) => (await readBooking(key))?.state;
  const leave = async (id: string) => {
    await db.execute(sql`update zaltyko.group_memberships set status = 'ended', ends_on = ${academy.today}::date where id = (select id from zaltyko.group_memberships where group_id = ${id}::uuid and status = 'active' limit 1)`);
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    if (!(await run("select 1 where to_regclass('zaltyko.admission_requests') is not null")).length) {
      await run(candidate("20261110120000_admission_requests_candidate.sql"));
      added.unshift("drop table zaltyko.admission_requests, zaltyko.admission_links");
    }
    await run(candidate("20261231150000_trial_bookings_candidate.sql"));
    added.unshift("drop table zaltyko.trial_bookings");
    forgetTrialBookingInstalled();
    ({ made: academy, link: token } = await club("TRIALS"));
    ({ made: other } = await club("TRIALS OTHER"));
    ({ id: group, ids: sessions } = await groupWith("Escuela", 6, 3));
    ({ id: full } = await groupWith("Lleno", 5, 5));
  }, 60_000);
  beforeEach(async () => {
    vi.stubEnv("ZALTYKO_TRIAL_BOOKING_ENABLED", "true");
    vi.stubEnv("ZALTYKO_CLUB_RULES_ENABLED", "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    mail.sent = [];
    mail.fail = false;
    await rules({});
  });
  afterEach(async () => {
    await db.execute(sql`delete from zaltyko.trial_bookings`);
    await db.execute(sql`delete from zaltyko.admission_requests where organization_id = ${academy.organizationId}::uuid`);
    await db.execute(sql`update zaltyko.sessions set status = 'scheduled' where organization_id = ${academy.organizationId}::uuid`);
    await db.execute(sql`update zaltyko.group_memberships set status = 'active', ends_on = null where organization_id = ${academy.organizationId}::uuid`);
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    for (const away of added) await run(away);
    forgetTrialBookingInstalled();
  });

  it("is as reviewed, and nobody but the server reaches it", async () => {
    expect(await isTrialBookingInstalled()).toBe(true);
  });

  it("offers the days of a group with places and the line of a full one, by age and with the sport the club has said", async () => {
    const offer = (await readTrialOffer(token))!;
    expect(offer).toMatchObject({ year, price: null, hold: 48, auto: true });
    const [one, two] = [group, full].map((id) => offer.options.find((option) => option.id === id)!);
    expect(one).toMatchObject({ sport: "gr", ages: [8, 8], full: false, competes: false, place: null });
    expect(one!.days.map(({ sessionId }) => sessionId)).toEqual(sessions.slice(0, 3));
    expect(one!.days[0]).toMatchObject({ time: "17:00", away: 2 });
    expect(two).toMatchObject({ sport: "gaf", full: true, days: [] });
    await rules({ groups: { [group]: { on: false }, [full]: { ages: [4, 6] } }, cents: 500 });
    expect(await readTrialOffer(token)).toMatchObject({ price: expect.stringMatching(/^5\s€$/), options: [{ id: full, ages: [4, 6] }] });
    expect(await readTrialOffer("0".repeat(32))).toBeNull();
  });

  it("holds nothing until somebody presses in the email, and then counts and fills the class", async () => {
    const asked = ask({ kind: "book", groupId: group, sessionId: sessions[0]! });
    const made = await write(academy.organizationId, asked);
    expect(made).toMatchObject({ state: "sent", replayed: false });
    expect(JSON.stringify(made)).not.toMatch(/[0-9a-f]{32}/);
    expect(await write(academy.organizationId, asked)).toMatchObject({ bookingId: made.bookingId, replayed: true });
    await deliverBookingMail(made.bookingId);
    await deliverBookingMail(made.bookingId);
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: asked.contactEmail, subject: expect.stringContaining("Confirma la clase de prueba") });
    expect(mail.sent[0]!.text).not.toContain("Marta");
    const key = /\/prueba\/([0-9a-f]{32})/.exec(mail.sent[0]!.text)![1]!;
    // Somebody quicker takes it meanwhile: in rhythmic one at a time, unless the club says more.
    const quick = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    expect(quick.state).toBe("booked");
    expect(await readBooking(key)).toMatchObject({ state: "sent", open: false, others: [{ sessionId: sessions[1] }, { sessionId: sessions[2] }, { sessionId: sessions[3] }] });
    await expect(actOnBooking(key, { action: "move", sessionId: sessions[0]! })).rejects.toMatchObject({ code: "CAPACITY_FULL" });
    expect(await actOnBooking(key, { action: "move", sessionId: sessions[1]! })).toMatchObject({ state: "booked", proved: true });
    // The same day again is nothing, and changing sends no email: it cannot be used to fill the mailbox of anybody.
    await expect(actOnBooking(key, { action: "move", sessionId: sessions[1]! })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await actOnBooking(key, { action: "move", sessionId: sessions[2]! })).toMatchObject({ proved: false });
    expect((await runTrialBookings()).sent).toBe(0);
    await rules({ groups: { [group]: { most: 2 } } });
    await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    expect((await readVisitors(academy.organizationId, sessions)).get(sessions[0]!)).toEqual(["Mía", "Mía"]);
    // Nobody has to answer them.
    expect(await countNewTrialRequests(db, academy.organizationId, academy.locationIds)).toBe(0);
  });

  it("gives one place to one of two that arrive at once", async () => {
    const both = await Promise.allSettled([1, 2].map(() => createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[1]! }))));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("refuses what is not offered: a group of another club, a day of another group, a full one, one that the club closed", async () => {
    const no = async (want: CreateBooking["want"], organizationId = academy.organizationId) => expect(createBooking(organizationId, ask(want))).rejects.toMatchObject({ code: "CAPACITY_FULL" });
    await no({ kind: "book", groupId: group, sessionId: sessions[0]! }, other.organizationId);
    await no({ kind: "book", groupId: group, sessionId: randomUUID() });
    await no({ kind: "book", groupId: full, sessionId: sessions[0]! });
    await expect(createBooking(academy.organizationId, ask({ kind: "wait", groupId: group }))).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    await rules({ groups: { [group]: { on: false } } });
    await no({ kind: "book", groupId: group, sessionId: sessions[0]! });
    const contactEmail = `many-${randomUUID()}@example.invalid`;
    for (let n = 0; n < 3; n += 1) await createBooking(academy.organizationId, ask({ kind: "talk" }, { contactEmail }));
    await expect(createBooking(academy.organizationId, ask({ kind: "talk" }, { contactEmail }))).rejects.toMatchObject({ code: "ASKED_TOO_OFTEN" });
  });

  it("changes day or leaves, and what it leaves is free", async () => {
    const { key } = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    const before = (await readBooking(key))!;
    expect(before.others.map(({ sessionId }) => sessionId)).toEqual(sessions.slice(1, 4));
    await actOnBooking(key, { action: "move", sessionId: sessions[2]! });
    expect((await readBooking(key))!.day!.sessionId).toBe(sessions[2]);
    await expect(actOnBooking(key, { action: "accept" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await actOnBooking(key, { action: "cancel" });
    expect(await state(key)).toBe("cancelled");
    await expect(actOnBooking(key, { action: "cancel" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[2]! }))).state).toBe("booked");
    await expect(actOnBooking("f".repeat(32), { action: "cancel" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await readBooking("no")).toBeNull();
  });

  it("passes a place down the line in order, once each, and on when nobody answers", async () => {
    const line = [];
    for (let n = 0; n < 3; n += 1) line.push(await createBooking(academy.organizationId, ask({ kind: "wait", groupId: full }), new Date(now.getTime() + n * 1000)));
    expect(await passPlaces(academy.organizationId, full)).toBe(0);
    await leave(full);
    // The place is for who waits, not for who arrives now.
    expect((await readTrialOffer(token))!.options.find(({ id }) => id === full)!.full).toBe(true);
    expect((await runTrialBookings()).offered).toBe(1);
    expect(await Promise.all(line.map(({ key }) => state(key)))).toEqual(["offered", "waiting", "waiting"]);
    expect(await passPlaces(academy.organizationId, full)).toBe(0);
    expect(mail.sent.filter(({ subject }) => subject.startsWith("Hay una plaza"))).toHaveLength(1);
    const later = new Date(Date.now() + 49 * HOUR);
    expect((await readBooking(line[0]!.key, later))!.state).toBe("passed");
    await expect(actOnBooking(line[0]!.key, { action: "accept" }, later)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    expect((await runTrialBookings(later)).offered).toBe(1);
    expect(await Promise.all(line.map(({ key }) => state(key)))).toEqual(["passed", "offered", "waiting"]);
    await actOnBooking(line[1]!.key, { action: "accept" }, later);
    expect(await passPlaces(academy.organizationId, full, later)).toBe(0);
    // Whoever was late goes to the end, and a no gives the place to the next one at once.
    await actOnBooking(line[0]!.key, { action: "wait" }, later);
    await actOnBooking(line[1]!.key, { action: "cancel" }, later);
    expect(await Promise.all(line.map(({ key }) => state(key)))).toEqual(["waiting", "cancelled", "offered"]);
  });

  it("keeps the place of who said yes until its record is in the group, and nobody is offered a group the club has closed", async () => {
    const first = await createBooking(academy.organizationId, ask({ kind: "wait", groupId: full }));
    const second = await createBooking(academy.organizationId, ask({ kind: "wait", groupId: full }));
    await leave(full);
    await passPlaces(academy.organizationId, full);
    await actOnBooking(first.key, { action: "accept" });
    const requests = await listOwnerTrialRequests({ scope: await scope(), view: "open", page: 1, pageSize: 25 });
    expect(requests.items.find(({ id }) => id === first.requestId)!.booking).toMatchObject({ state: "accepted", group: "Lleno" });
    expect(await countNewTrialRequests(db, academy.organizationId, academy.locationIds)).toBe(1);
    // «Hoy» names who waits for the club, not whoever wrote last, and «Tu semana» does not give away the place of the line.
    expect((await getClubPending(await scope()))!.request!.line).toMatch(/quiere la plaza en Lleno/);
    expect((await readClubFacts(await scope(), new Date())).groups.find(({ id }) => id === full)!.kept).toBe(2);
    const made = await convertTrialRequest({ scope: await scope(), userId: academy.owner.userId, requestId: first.requestId, command: { organizationId: academy.organizationId, expectedRevision: 1, familyName: "Ruiz", contactName: "Marta Gil", relationship: "parent", destination: "enrollment", classTemplateId: null } });
    expect(await passPlaces(academy.organizationId, full)).toBe(0);
    await academy.existingMembership(full, made.convertedAthleteId!);
    expect(await passPlaces(academy.organizationId, full)).toBe(0);
    // Too few are left to say their age, and the line goes on all the same; not when the club closes the group.
    await leave(full);
    await rules({ groups: { [full]: { on: false } } });
    expect(await passPlaces(academy.organizationId, full)).toBe(0);
    expect(await state(second.key)).toBe("waiting");
    await db.execute(sql`delete from zaltyko.group_memberships where athlete_id = ${made.convertedAthleteId}::uuid`);
  });

  it("waits for the yes of the club when it wants to decide, and only of who runs that club", async () => {
    await rules({ auto: false });
    const made = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    expect(made.state).toBe("asked");
    expect(await countNewTrialRequests(db, academy.organizationId, academy.locationIds)).toBe(1);
    const theirs = await resolveOwnerScope({ userId: other.owner.userId, organizationId: other.organizationId });
    await expect(confirmBooking({ scope: theirs, userId: other.owner.userId, requestId: made.requestId, version: await versionOf(made.requestId) })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(confirmBooking({ scope: await scope(), userId: academy.owner.userId, requestId: made.requestId, version: 99 })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await confirmBooking({ scope: await scope(), userId: academy.owner.userId, requestId: made.requestId, version: await versionOf(made.requestId) });
    expect(await state(made.key)).toBe("booked");
    await expect(confirmBooking({ scope: await scope(), userId: academy.owner.userId, requestId: made.requestId, version: await versionOf(made.requestId) })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("tells the family when its class is off or the club discards it, and frees what it had", async () => {
    const off = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    const discarded = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[1]! }));
    await db.execute(sql`update zaltyko.trial_bookings set mail = null`);
    await db.execute(sql`update zaltyko.sessions set status = 'cancelled' where id = ${sessions[0]}::uuid`);
    await changeTrialRequestStatus({ scope: await scope(), userId: academy.owner.userId, requestId: discarded.requestId, expectedRevision: 1, status: "declined" });
    expect(await runTrialBookings()).toMatchObject({ dropped: 1, sent: 2 });
    expect([await state(off.key), await state(discarded.key)]).toEqual(["dropped", "dropped"]);
    expect(mail.sent.map(({ subject }) => subject.replace(/ en .*/, "")).sort()).toEqual(["Se ha cancelado la clase de prueba", "Tu reserva"]);
    expect((await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[1]! }))).state).toBe("booked");
  });

  it("does not let whoever the club has discarded come back to the line, and forgets its address with its data", async () => {
    const { key, requestId, bookingId } = await createBooking(academy.organizationId, ask({ kind: "wait", groupId: full }));
    await db.execute(sql`update zaltyko.trial_bookings set state = 'passed' where id = ${bookingId}::uuid`);
    await changeTrialRequestStatus({ scope: await scope(), userId: academy.owner.userId, requestId, expectedRevision: 1, status: "declined" });
    expect(await state(key)).toBe("dropped");
    await expect(actOnBooking(key, { action: "wait" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const log = (id: string) => sql`insert into public.email_logs (to_email, subject, template, status, idempotency_key) values ('x@example.invalid', 'x', 'x', 'sent', ${`email:trial-booking:${id}:prove:1:2027-01-01`})`;
    const other_ = randomUUID();
    await db.execute(log(bookingId));
    await db.execute(log(other_));
    await anonymizeTrialRequest({ scope: await scope(), userId: academy.owner.userId, requestId, expectedRevision: 2 });
    expect((await db.execute(sql`select idempotency_key as key from public.email_logs where to_email = 'x@example.invalid'`)).rows).toEqual([{ key: expect.stringContaining(other_) }]);
    await db.execute(sql`delete from public.email_logs where to_email = 'x@example.invalid'`);
    expect(await readBooking(key)).toBeNull();
  });

  it("reminds the day before, once, from nine in the morning, and not if the club does not want", async () => {
    const made = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[1]! }));
    expect(made.state).toBe("booked");
    await db.execute(sql`update zaltyko.trial_bookings set updated_at = now() - interval '3 days'`);
    const at = async (hour: number) => new Date(String((await db.execute(sql`select ((${addDays(academy.today, 3)}::timestamp + make_interval(hours => ${hour}::int)) at time zone 'Europe/Madrid')::text as at`)).rows[0]!.at));
    mail.sent = [];
    expect((await runTrialBookings(await at(8))).reminded).toBe(0);
    await rules({ remind: false });
    expect((await runTrialBookings(await at(10))).reminded).toBe(0);
    await rules({});
    // It did not go out: the next round tries again.
    mail.fail = true;
    expect(await runTrialBookings(await at(10))).toMatchObject({ reminded: 1, sent: 0 });
    mail.fail = false;
    expect(await runTrialBookings(await at(11))).toMatchObject({ reminded: 0, sent: 1 });
    expect(mail.sent.map(({ subject }) => subject)).toEqual([expect.stringContaining("Mañana, clase de prueba")]);
  });

  it("does nothing at all with the switch off", async () => {
    const { key } = await createBooking(academy.organizationId, ask({ kind: "book", groupId: group, sessionId: sessions[0]! }));
    vi.stubEnv("ZALTYKO_TRIAL_BOOKING_ENABLED", "false");
    expect(await runTrialBookings()).toMatchObject({ off: true });
    expect(await readBooking(key)).toBeNull();
    await expect(actOnBooking(key, { action: "cancel" })).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE" });
    await expect(createBooking(academy.organizationId, ask({ kind: "talk" }))).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE" });
    expect((await listOwnerTrialRequests({ scope: await scope(), view: "open", page: 1, pageSize: 25 })).items.some(({ booking }) => booking)).toBe(false);
  });
});
