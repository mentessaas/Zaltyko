import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as Array<{ to: string; subject: string; text?: string; dedupeKey?: string }> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/email-service", () => ({
  sendEmailWithLogging: vi.fn(async (message: { to: string; subject: string; dedupeKey?: string }) => {
    // As the real one: the same key never leaves twice.
    if (!mail.sent.some(({ dedupeKey }) => dedupeKey === message.dedupeKey)) mail.sent.push(message);
    return true;
  }),
}));

import { db } from "@/db";
import { answerNotice, questionClosesAt } from "@/modules/family-answers/application/family-answers";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { isFamilyAccessStorageAvailable } from "@/modules/family-access/application/family-access-storage";
import { listFamilyNotices, markFamilyNoticesRead } from "@/modules/family-access/application/family-notice-reads";
import {
  deliverNoticeEmails,
  getOwnerNoticesBundle,
  notifyLevelPassed,
  remindFamilies,
  sendManualNotice,
} from "@/modules/family-access/application/family-notices";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;
const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));

describe.skipIf(!disposablePgEnabled)("Families answer, on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let owner: Actor;
  let north: string;
  let south: string;
  let base: string;
  let alma: string;
  let triana: string;
  let vera: string;
  let noa: string;
  let rosa: { userId: string; email: string; familyId: string };
  /** The family of Vera, without an account yet. */
  let later: { userId: string; familyId: string };
  let pilar: { userId: string; email: string };
  const undo: Array<() => Promise<unknown>> = [];
  /** Eleven in the morning in Madrid: no hour of silence, whenever this runs. */
  let morning: Date;

  const account = async (athleteIds: string[], name: string, linked = true) => {
    const userId = randomUUID();
    const email = `ci-answers-${userId}@example.invalid`;
    await db.execute(sql`insert into auth.users (id, email, email_confirmed_at) values (${userId}::uuid, ${email}, now())`);
    const { familyId } = await family(academy, athleteIds, { name, email, phone: "+34600000000" });
    await db.execute(sql`update zaltyko.family_guardians set can_view_athletes = true where family_id = ${familyId}::uuid`);
    if (linked) {
      await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid
        where id = (select guardian_id from zaltyko.family_guardians where family_id = ${familyId}::uuid)`);
    }
    return { userId, email, familyId };
  };
  const send = (extra: Record<string, unknown> = {}, key = commandKey()) =>
    sendManualNotice({
      actor: owner,
      idempotencyKey: key,
      command: {
        organizationId: academy.organizationId, locationId: north, target: { kind: "group", groupId: base },
        title: "Exhibición de Navidad", body: "El sábado a las 11:00 en el pabellón.", question: { lastDay: addDays(academy.today, 3) }, ...extra,
      },
    });
  const seenBy = async (userId: string, noticeId: string) =>
    (await listFamilyNotices({ userId })).flatMap(({ notices }) => notices).find(({ id }) => id === noticeId);
  const seenByClub = async (noticeId: string) =>
    (await getOwnerNoticesBundle({ organizationId: academy.organizationId, locationId: north, actor: owner })).notices.find(({ id }) => id === noticeId);
  const answers = async (noticeId: string) =>
    Object.fromEntries((await seenByClub(noticeId))!.question!.gymnasts.map(({ name, answer, reachable }) => [name.split(" ")[0], reachable ? answer : "sin acceso"]));
  const say = (userId: string, noticeId: string, athleteId: string, answer: "yes" | "no") => answerNotice({ userId, body: { noticeId, athleteId, answer } });

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["ZALTYKO_FAMILY_ACCESS_ENABLED", "ZALTYKO_FAMILY_ANSWERS_ENABLED"]) vi.stubEnv(flag, "true");
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    if (!(await exists("zaltyko.family_notices"))) {
      await candidate("20261114121500_family_access_notices_candidate.sql");
      undo.push(() => db.execute(sql`drop table zaltyko.guardian_notification_preferences, zaltyko.family_notice_recipients,
        zaltyko.family_notices, zaltyko.guardian_access_invitations`));
    }
    expect(await areFamilyAnswersAvailable()).toBe(false);
    await candidate("20261224130000_family_answers_candidate.sql");
    undo.push(async () => {
      await db.execute(sql`drop table zaltyko.family_notice_athletes, zaltyko.family_notice_questions`);
      // As the first candidate leaves it, for the suites that share this database.
      await db.execute(sql`delete from zaltyko.family_notices where kind = 'level_passed' or (kind = 'manual' and class_template_id is null and group_id is null)`);
      await db.execute(sql`alter table zaltyko.family_notices drop constraint family_notices_kind_check, drop constraint family_notices_check,
        add constraint family_notices_kind_check check (kind in ('session_cancelled', 'session_rescheduled', 'session_substitution', 'manual')),
        add constraint family_notices_check check (
          (kind = 'manual' and session_id is null and ((class_template_id is not null and group_id is null) or (class_template_id is null and group_id is not null)))
          or (kind <> 'manual' and session_id is not null and class_template_id is not null and group_id is null))`);
    });
    expect(await areFamilyAnswersAvailable()).toBe(true);
    // What was there before still recognises its own tables.
    expect(await isFamilyAccessStorageAvailable(db)).toBe(true);

    academy = await seedAcademy("ANSWERS", 2);
    [north, south] = academy.locationIds as [string, string];
    owner = await academy.member("owner");
    base = await academy.group("Base 3", { locationId: north });
    const sur = await academy.group("Sur", { locationId: south });
    [alma, triana, vera, noa] = [await academy.athlete("Alma"), await academy.athlete("Triana"), await academy.athlete("Vera"), await academy.athlete("Noa")];
    for (const id of [alma, triana, vera]) await academy.existingMembership(base, id);
    await academy.existingMembership(sur, noa);
    [rosa, pilar] = [await account([alma, triana], "Rosa"), await account([noa], "Pilar")];
    later = await account([vera], "Sin cuenta", false);
    morning = new Date(`${academy.today}T10:00:00Z`);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled) for (const step of undo.reverse()) await step();
  });

  it("asks for each gymnast, and the club sees who said what and who cannot be asked", async () => {
    const { noticeId } = await send();
    const asked = await seenBy(rosa.userId, noticeId);
    expect(asked!.question).toMatchObject({ open: true, kids: [{ athleteId: alma, name: "Alma", answer: null }, { athleteId: triana, name: "Triana", answer: null }] });
    expect(await answers(noticeId)).toEqual({ Alma: null, Triana: null, Vera: "sin acceso" });
    await say(rosa.userId, noticeId, alma, "yes");
    await say(rosa.userId, noticeId, triana, "yes");
    await say(rosa.userId, noticeId, triana, "no");
    expect(await answers(noticeId)).toEqual({ Alma: "yes", Triana: "no", Vera: "sin acceso" });
    expect((await seenBy(rosa.userId, noticeId))!.question!.kids.map(({ answer }) => answer)).toEqual(["yes", "no"]);
  });

  it("another family neither sees it nor answers it, nor a gymnast who was not asked", async () => {
    const { noticeId } = await send();
    expect(await seenBy(pilar.userId, noticeId)).toBeUndefined();
    for (const [userId, athleteId] of [[pilar.userId, alma], [pilar.userId, noa], [rosa.userId, vera], [rosa.userId, noa], [owner.userId, alma]] as const) {
      await expect(say(userId, noticeId, athleteId, "yes")).rejects.toMatchObject({ status: 404 });
    }
    // Losing the permission to see her takes the question away too.
    await db.execute(sql`update zaltyko.family_guardians set can_view_athletes = false where family_id in (select family_id from zaltyko.family_members where athlete_id = ${alma}::uuid)`);
    await expect(say(rosa.userId, noticeId, alma, "yes")).rejects.toMatchObject({ status: 404 });
    await db.execute(sql`update zaltyko.family_guardians set can_view_athletes = true where family_id in (select family_id from zaltyko.family_members where athlete_id = ${alma}::uuid)`);
    expect(await answers(noticeId)).toEqual({ Alma: null, Triana: null, Vera: "sin acceso" });
  });

  it("closes at the end of its last day, and a last day has to make sense", async () => {
    const { noticeId } = await send();
    await db.execute(sql`update zaltyko.family_notice_questions set created_at = now() - interval '2 days', closes_at = now() - interval '1 minute' where notice_id = ${noticeId}::uuid`);
    await expect(say(rosa.userId, noticeId, alma, "yes")).rejects.toMatchObject({ status: 409 });
    expect((await seenBy(rosa.userId, noticeId))!.question!.open).toBe(false);
    for (const days of [-1, 90]) {
      await expect(send({ question: { lastDay: addDays(academy.today, days) } })).rejects.toMatchObject({ status: 422 });
    }
  });

  it("sent twice with the same key is one notice with one question", async () => {
    const key = commandKey();
    const [first, second] = [await send({}, key), await send({}, key)];
    expect(second).toMatchObject({ noticeId: first.noticeId, replayed: true });
    expect((await db.execute(sql`select count(*)::int as n from zaltyko.family_notice_questions where notice_id = ${first.noticeId}::uuid`)).rows[0]!.n).toBe(1);
  });

  it("goes to everybody who trains at the site, and nobody of the other one", async () => {
    const { noticeId, recipients } = await send({ target: { kind: "site" }, question: null, title: "Cerramos el lunes" });
    // Rosa. The family of Vera is on the list, but has no account to read it with.
    expect(recipients).toBe(1);
    expect(await seenBy(rosa.userId, noticeId)).toMatchObject({ title: "Cerramos el lunes", question: null });
    expect(await seenBy(pilar.userId, noticeId)).toBeUndefined();
    expect(await seenByClub(noticeId)).toMatchObject({ targetName: null, question: null });
  });

  it("reminds only who has not answered, once a day, and says it is a reminder", async () => {
    const { noticeId } = await send();
    const mine = () => mail.sent.filter(({ to, dedupeKey }) => to === rosa.email && dedupeKey?.includes(noticeId));
    await deliverNoticeEmails({ noticeId }, { now: morning });
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ subject: expect.stringContaining("te pregunta algo"), text: expect.stringContaining("Tienes hasta el") });
    const command = { organizationId: academy.organizationId, locationId: north, noticeId };
    await expect(remindFamilies({ actor: owner, command })).rejects.toMatchObject({ status: 409 });
    await expect(remindFamilies({ actor: owner, command: { ...command, locationId: south } })).rejects.toMatchObject({ status: 404 });

    await db.execute(sql`update zaltyko.family_notice_questions set created_at = now() - interval '1 day' where notice_id = ${noticeId}::uuid`);
    await say(rosa.userId, noticeId, alma, "yes");
    expect((await seenByClub(noticeId))!.question!.canRemind).toBe(true);
    expect(await remindFamilies({ actor: owner, command })).toMatchObject({ people: 1 });
    await deliverNoticeEmails({ noticeId }, { now: morning });
    expect(mine().map(({ subject }) => subject.split(": ")[1])).toEqual(["te pregunta algo", "falta tu respuesta"]);
    await expect(remindFamilies({ actor: owner, command })).rejects.toMatchObject({ status: 409 });

    await db.execute(sql`update zaltyko.family_notice_questions set reminded_at = now() - interval '1 day' where notice_id = ${noticeId}::uuid`);
    await say(rosa.userId, noticeId, triana, "no");
    expect(await remindFamilies({ actor: owner, command })).toMatchObject({ people: 0 });
    expect(mine()).toHaveLength(2);
  });

  it("a reminder goes to whoever can answer today, not to whoever could when it was written", async () => {
    const { noticeId } = await send();
    const command = { organizationId: academy.organizationId, locationId: north, noticeId };
    const dayAgo = () => db.execute(sql`update zaltyko.family_notice_questions set created_at = now() - interval '3 days', reminded_at = null where notice_id = ${noticeId}::uuid`);
    const people = async () => {
      await dayAgo();
      return (await remindFamilies({ actor: owner, command })).people;
    };
    const guardian = (who: { familyId: string }) => sql`(select guardian_id from zaltyko.family_guardians where family_id = ${who.familyId}::uuid)`;
    const wants = (value: boolean) => db.execute(sql`insert into zaltyko.guardian_notification_preferences (organization_id, guardian_id, email_manual_notices)
      values (${academy.organizationId}::uuid, ${guardian(rosa)}, ${value}) on conflict (organization_id, guardian_id) do update set email_manual_notices = excluded.email_manual_notices`);
    expect(await people()).toBe(1);
    await wants(false);
    expect(await people()).toBe(0);
    await wants(true);
    // The family of Vera accepts its invitation after the notice was sent.
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${later.userId}::uuid where id = ${guardian(later)}`);
    expect(await people()).toBe(2);
    // A gymnast who left is not asked about any more.
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${vera}::uuid`);
    expect(await people()).toBe(1);
    expect(Object.keys(await answers(noticeId))).toEqual(["Alma", "Triana"]);
    await db.execute(sql`update zaltyko.athletes set is_active = true where id = ${vera}::uuid`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = null where id = ${guardian(later)}`);
  });

  it("an e-mail that waited all night is checked again before it leaves", async () => {
    const status = async (noticeId: string) =>
      (await db.execute(sql`select r.email_status from zaltyko.family_notice_recipients r join zaltyko.guardians g on g.id = r.guardian_id
        where r.notice_id = ${noticeId}::uuid and g.auth_user_id = ${rosa.userId}::uuid`)).rows[0]!.email_status;
    const waiting = async (question: Record<string, string> = {}) => {
      const { noticeId } = await send();
      await db.execute(sql`update zaltyko.family_notice_recipients set email_status = 'pending', email_attempts = 0, email_attempted_at = null
        where notice_id = ${noticeId}::uuid and email_status <> 'skipped_no_account'`);
      if (question.closes) await db.execute(sql`update zaltyko.family_notice_questions set created_at = now() - interval '2 days', closes_at = now() - interval '1 day' where notice_id = ${noticeId}::uuid`);
      if (question.reminded) await db.execute(sql`update zaltyko.family_notice_questions set reminded_at = now() where notice_id = ${noticeId}::uuid`);
      return noticeId;
    };
    const leaves = async (noticeId: string) => ({ ...(await deliverNoticeEmails({ noticeId }, { now: morning })), status: await status(noticeId) });

    // The one who answered at eleven at night does not hear at eight that her answer is missing.
    const answered = await waiting({ reminded: "yes" });
    for (const id of [alma, triana]) await say(rosa.userId, answered, id, "yes");
    expect(await leaves(answered)).toEqual({ sent: 0, failed: 0, pending: 0, status: "sent" });

    expect(await leaves(await waiting({ closes: "yes" }))).toMatchObject({ sent: 0, status: "failed" });

    const permission = (value: boolean) => db.execute(sql`update zaltyko.family_guardians set can_view_athletes = ${value} where family_id = ${rosa.familyId}::uuid`);
    const [asked, told] = [await waiting(), (await send({ question: null })).noticeId];
    await db.execute(sql`update zaltyko.family_notice_recipients set email_status = 'pending', email_attempted_at = null where notice_id = ${told}::uuid and email_status <> 'skipped_no_account'`);
    await permission(false);
    for (const noticeId of [asked, told]) expect(await leaves(noticeId)).toMatchObject({ sent: 0, status: "skipped_no_account" });
    await permission(true);

    expect(await leaves(await waiting())).toMatchObject({ sent: 1, status: "sent" });
  });

  it("late at night, today is no longer a day to answer", () => {
    const at = (time: string) => new Date(`2026-12-28T${time}:00Z`);
    expect(questionClosesAt("2026-12-28", "Europe/Madrid", at("20:30")).toISOString()).toBe("2026-12-28T22:59:00.000Z");
    expect(() => questionClosesAt("2026-12-28", "Europe/Madrid", at("21:30"))).toThrow("a partir de mañana");
    expect(() => questionClosesAt("2026-12-29", "Europe/Madrid", at("21:30"))).not.toThrow();
  });

  it("what can wait does not arrive at night", async () => {
    const [night, dawn] = [new Date(`${academy.today}T02:00:00Z`), new Date(`${academy.today}T05:00:00Z`)];
    const { noticeId } = await send({ question: null });
    await db.execute(sql`update zaltyko.family_notice_recipients set email_status = 'pending', email_attempts = 0, email_attempted_at = null where notice_id = ${noticeId}::uuid and email_status <> 'skipped_no_account'`);
    for (const now of [night, dawn]) expect(await deliverNoticeEmails({ noticeId }, { now })).toEqual({ sent: 0, failed: 0, pending: 0 });
    expect(await deliverNoticeEmails({ noticeId }, { now: morning })).toMatchObject({ sent: 1 });
  });

  it("without the candidate or the flag, notices are what they were", async () => {
    vi.stubEnv("ZALTYKO_FAMILY_ANSWERS_ENABLED", "false");
    try {
      await expect(send()).rejects.toMatchObject({ status: 503 });
      await expect(send({ question: null, target: { kind: "site" } })).rejects.toMatchObject({ status: 503 });
      const { noticeId } = await send({ question: null });
      expect(await seenBy(rosa.userId, noticeId)).not.toHaveProperty("question");
      expect((await seenByClub(noticeId))!.question).toBeNull();
    } finally {
      vi.stubEnv("ZALTYKO_FAMILY_ANSWERS_ENABLED", "true");
    }
  });

  it("her family hears that she passed a level, with her name only for who may see her", async () => {
    let created = false;
    if (!(await exists("zaltyko.athlete_level_passes"))) {
      if (!(await exists("zaltyko.athlete_objectives"))) return;
      await candidate("20261114121000_skill_levels_candidate.sql");
      created = true;
    }
    const [template, level, next, pass, old, second] = Array.from({ length: 6 }, () => randomUUID()) as [string, string, string, string, string, string];
    const columns = async (table: string) =>
      new Set((await db.execute(sql`select column_name from information_schema.columns where table_schema = 'zaltyko' and table_name = ${table} and is_nullable = 'NO' and column_default is null`)).rows.map(({ column_name }) => column_name));
    expect([...(await columns("athlete_level_passes"))]).toEqual(expect.arrayContaining(["athlete_id", "level_id", "passed_on"]));
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`);
      await tx.execute(sql`insert into zaltyko.skill_levels (id, organization_id, template_id, name, position)
        values (${level}::uuid, ${academy.organizationId}::uuid, ${template}::uuid, 'Base 3', 1), (${next}::uuid, ${academy.organizationId}::uuid, ${template}::uuid, 'Base 4', 2)`);
    });
    const write = (id: string, athleteId: string, levelId: string, daysAgo: number) =>
      db.transaction(async (tx) => {
        await tx.execute(sql`set local session_replication_role = replica`);
        await tx.execute(sql`insert into zaltyko.athlete_level_passes (id, organization_id, athlete_id, template_id, level_id, location_id, client_request_id, passed_on, passed_by_member_id)
          values (${id}::uuid, ${academy.organizationId}::uuid, ${athleteId}::uuid, ${template}::uuid, ${levelId}::uuid, ${north}::uuid, gen_random_uuid(), current_date - ${daysAgo}::int, ${owner.memberId}::uuid)`);
      });
    await write(pass, alma, level, 0);
    await write(old, triana, level, 200);
    const tell = (passId: string) => notifyLevelPassed({ organizationId: academy.organizationId, locationId: north, passId });
    const notice = await tell(pass);
    expect(notice).toMatchObject({ recipients: 1, replayed: false });
    expect(await tell(pass)).toMatchObject({ replayed: true });
    expect(await tell(old)).toBeNull();
    expect(await seenBy(rosa.userId, notice!.noticeId)).toMatchObject({ kind: "level_passed", title: "Nivel superado: Base 3", names: ["Alma"], question: null });
    expect(await seenByClub(notice!.noticeId)).toBeUndefined();

    // Bringing her up to date is one notice that says them all, and one e-mail, when the coach is done.
    // At noon of the site, whatever the time is here.
    const ahead = 12 - new Date().getUTCHours();
    await db.execute(sql`update zaltyko.locations set timezone = ${ahead ? `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead)}` : "Etc/UTC"} where id = ${north}::uuid`);
    const leaveIn = async (minutes: number) => (await deliverNoticeEmails({ noticeId: notice!.noticeId }, { now: new Date(Date.now() + minutes * 60_000) })).sent;
    expect(await leaveIn(5)).toBe(0);
    await markFamilyNoticesRead({ userId: rosa.userId, body: { noticeIds: [notice!.noticeId] } });
    await write(second, alma, next, 0);
    expect(await tell(second)).toMatchObject({ noticeId: notice!.noticeId, replayed: true });
    expect(await seenBy(rosa.userId, notice!.noticeId)).toMatchObject({ title: "Niveles superados: Base 3 y Base 4", readAt: null });
    expect(await leaveIn(45)).toBe(1);
    expect(mail.sent.at(-1)).toMatchObject({ to: rosa.email, subject: expect.stringContaining("Niveles superados: Base 3 y Base 4") });
    await db.execute(sql`update zaltyko.locations set timezone = 'Europe/Madrid' where id = ${north}::uuid`);
    await db.execute(sql`delete from zaltyko.athlete_level_passes where organization_id = ${academy.organizationId}::uuid`);
    await db.execute(sql`delete from zaltyko.skill_levels where template_id = ${template}::uuid`);
    if (created) expect(await exists("zaltyko.skill_levels")).toBe(true);
  });
});
