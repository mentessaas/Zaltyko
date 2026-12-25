import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { saveCoachAccount } from "@/modules/coach-account/application/coach-account";
import {
  answerJobQuestion,
  askClub,
  deleteCoachEntry,
  getCoachProfile,
  isCoachProfileStorageAvailable,
  leaveCoachSpace,
  listCheckedClubs,
  listJobQuestions,
  saveCoachEntry,
  setClubChecked,
} from "@/modules/coach-account/application/coach-profile";
import { COACH_TERMS_VERSION } from "@/modules/coach-account/domain/coach-account";
import { CLUB_QUESTIONS_MAX, COACH_ENTRIES_MAX } from "@/modules/coach-account/domain/coach-profile";
import { listUserNotices } from "@/modules/user-notices/application/user-notices";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

const exists = async (name: string) =>
  (await db.execute(sql`select to_regclass(${name}) is not null as present`)).rows[0]!.present === true;
const candidate = (name: string) =>
  db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));
const PROFILE = "20261224200000_coach_profile_candidate.sql";
const refused = (code: string) => expect.objectContaining({ code });
const open = (userId: string, displayName = "Doña Inventada") =>
  saveCoachAccount(userId, {
    displayName,
    disciplines: ["gr"],
    countryCode: "ES",
    zone: null,
    expectedRevision: null,
    acceptedTerms: COACH_TERMS_VERSION,
  });
const written = (extra: object = {}) => ({
  clientRequestId: randomUUID(),
  expectedRevision: null,
  kind: "job",
  title: "Entrenadora de base",
  place: "Club Alameda",
  startedOn: "2015",
  endedOn: "2019-06",
  ...extra,
});

describe.skipIf(!disposablePgEnabled)("The profile of a coach on disposable PostgreSQL", () => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
  const undo: Array<() => Promise<unknown>> = [];

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["ZALTYKO_COACH_ACCOUNT_ENABLED", "ZALTYKO_NEW_UI_ENABLED", "ZALTYKO_USER_NOTICES_ENABLED"]) vi.stubEnv(flag, "true");
    for (const [table, file, all] of [
      ["zaltyko.user_notices", "20261224120000_user_notices_candidate.sql", "zaltyko.user_notices"],
      ["zaltyko.coach_accounts", "20261224170000_coach_accounts_candidate.sql", "zaltyko.coach_plans, zaltyko.coach_accounts"],
      ["zaltyko.coach_profile_entries", PROFILE, "zaltyko.coach_profile_entries, zaltyko.club_checks"],
    ] as const) {
      if (await exists(table)) continue;
      await candidate(file);
      undo.push(() => db.execute(sql.raw(`drop table ${all}`)));
    }
  });
  afterAll(async () => {
    for (const step of undo.reverse()) await step();
    vi.unstubAllEnvs();
  });

  /** A checked club with its director and a coach who joined in March. */
  async function club(label: string, checked = true) {
    const academy = await seedAcademy(label);
    const { organizationId } = academy;
    const owner = await academy.member("owner");
    const coach = async (givenName: string, joined = "2026-03-10T10:00:00Z") => {
      const account = await academy.member("coach", academy.locationIds[0]);
      const person = randomUUID();
      await db.execute(sql`update zaltyko.organization_members set created_at=${joined}::timestamptz where id=${account.memberId}::uuid`);
      await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name)
        values (${person}::uuid, ${organizationId}::uuid, ${givenName}, 'Gil')`);
      await db.execute(sql`insert into zaltyko.staff_profiles (organization_id, person_id, member_id)
        values (${organizationId}::uuid, ${person}::uuid, ${account.memberId}::uuid)`);
      await open(account.userId);
      return account;
    };
    /** As member-access.ts leaves it: her state, and the day in the audit log. */
    const leaves = async ({ memberId }: Actor, day = "2026-11-20T10:00:00Z") => {
      await db.execute(sql`update zaltyko.organization_members set status='suspended' where id=${memberId}::uuid`);
      await db.execute(sql`insert into zaltyko.audit_log (organization_id, action, target_type, target_id, created_at)
        values (${organizationId}::uuid, 'team.member_suspend', 'organization_member', ${memberId}::uuid, ${day}::timestamptz)`);
    };
    if (checked) await setClubChecked({ organizationId, checked, name: `CI group classes ${label}`, actorUserId: owner.userId });
    return { ...academy, owner, coach, leaves, name: `CI group classes ${label}` };
  }
  const since = { startedOn: "2026-03", endedOn: null };
  const questions = (organizationId: string, { userId }: Actor) => listJobQuestions({ organizationId, userId });
  const audits = async (organizationId: string) =>
    (await db.execute(sql`select action from zaltyko.audit_log where organization_id=${organizationId}::uuid
      and (action like 'coach_job.%' or action like 'club.%') order by created_at, id`)).rows.map(({ action }) => action);

  it("is closed to direct clients and refuses to be applied twice", async () => {
    expect(await isCoachProfileStorageAvailable()).toBe(true);
    await expect(candidate(PROFILE)).rejects.toThrow();
    await db.execute(sql`rollback`).catch(() => undefined);
    expect(await isCoachProfileStorageAvailable()).toBe(true);
  });

  it("she writes, changes and deletes what is hers, and nobody else can", async () => {
    const { coach } = await club("CV");
    const [marta, other] = [await coach("Marta"), await coach("Otra")];
    const once = written();
    const [one, two] = await Promise.all([saveCoachEntry(marta.userId, null, once), saveCoachEntry(marta.userId, null, once)]);
    expect(one.id).toBe(two.id);
    await saveCoachEntry(marta.userId, null, written({ kind: "course", title: "Curso de cinta", place: "", startedOn: "2024-05", endedOn: null }));
    const { entries } = await getCoachProfile(marta.userId);
    // The last one first.
    expect(entries.map(({ title, club: asked }) => [title, asked])).toEqual([["Curso de cinta", null], ["Entrenadora de base", null]]);

    expect((await getCoachProfile(other.userId)).entries).toEqual([]);
    await expect(saveCoachEntry(other.userId, one.id, written({ expectedRevision: 1 }))).rejects.toEqual(refused("NOT_FOUND"));
    await deleteCoachEntry(other.userId, one.id);
    const changed = await saveCoachEntry(marta.userId, one.id, written({ expectedRevision: 1, title: "Entrenadora" }));
    expect(changed.revision).toBe(2);
    await expect(saveCoachEntry(marta.userId, one.id, written({ expectedRevision: 1 }))).rejects.toEqual(refused("VERSION_CONFLICT"));
    await deleteCoachEntry(marta.userId, one.id);
    expect((await getCoachProfile(marta.userId)).entries).toHaveLength(1);

    await db.execute(sql`insert into zaltyko.coach_profile_entries (user_id, kind, title, client_request_id)
      select ${other.userId}::uuid, 'course', 'Curso ' || n, gen_random_uuid() from generate_series(1, ${COACH_ENTRIES_MAX}) as n`);
    await expect(saveCoachEntry(other.userId, null, written())).rejects.toEqual(refused("COACH_ENTRIES_LIMIT"));
  });

  it("who runs the club says yes to what the club already knows, not to what she writes", async () => {
    const { organizationId, owner, coach, member, name } = await club("YES");
    const marta = await coach("Marta");
    const [admin, manager] = [await member("admin"), await member("manager")];
    expect((await getCoachProfile(marta.userId)).clubs).toEqual([{ id: organizationId, name, checked: true, ...since }]);
    // Until she asks, nobody in the club hears of her account.
    expect(await questions(organizationId, owner)).toEqual([]);

    const asked = await askClub(marta.userId, { clubId: organizationId });
    expect(await askClub(marta.userId, { clubId: organizationId })).toEqual({ id: asked.id, replayed: true });
    // The name of its own team: not the one she gives herself.
    expect(await questions(organizationId, owner)).toEqual([{ id: asked.id, name: "Marta Gil", ...since }]);
    const bell = await listUserNotices(owner.userId);
    expect(bell.notices).toMatchObject([{ title: "Te piden confirmar un trabajo", href: `/owner/club?organizationId=${organizationId}` }]);
    expect(JSON.stringify(bell)).not.toContain("Marta");

    const yes = { organizationId, answer: "yes", ...since };
    for (const nobody of [admin, manager, marta]) {
      expect(await questions(organizationId, nobody)).toEqual([]);
      await expect(answerJobQuestion(nobody.userId, asked.id, yes)).rejects.toEqual(refused("FORBIDDEN"));
    }
    // Of another club, with its own director.
    const elsewhere = await club("OTHER");
    await expect(answerJobQuestion(elsewhere.owner.userId, asked.id, yes)).rejects.toEqual(refused("FORBIDDEN"));
    await expect(
      answerJobQuestion(elsewhere.owner.userId, asked.id, { ...yes, organizationId: elsewhere.organizationId })
    ).rejects.toEqual(refused("NOT_FOUND"));

    await expect(answerJobQuestion(owner.userId, asked.id, { ...yes, startedOn: "2020-01" })).rejects.toEqual(refused("VERSION_CONFLICT"));
    expect(await answerJobQuestion(owner.userId, asked.id, yes)).toEqual({ answer: "yes", replayed: false });
    expect(await answerJobQuestion(owner.userId, asked.id, yes)).toEqual({ answer: "yes", replayed: true });
    await expect(answerJobQuestion(owner.userId, asked.id, { ...yes, answer: "no" })).rejects.toEqual(refused("ALREADY_ANSWERED"));
    expect(await questions(organizationId, owner)).toEqual([]);
    expect((await listUserNotices(owner.userId)).notices).toEqual([]);

    const [entry] = (await getCoachProfile(marta.userId)).entries;
    expect(entry).toMatchObject({ kind: "job", title: name, place: null, ...since, club: { answer: "yes", here: true } });
    // What a club said cannot be written over, only deleted.
    await expect(saveCoachEntry(marta.userId, asked.id, written({ expectedRevision: entry!.revision }))).rejects.toEqual(refused("NOT_FOUND"));
    expect(await audits(organizationId)).toEqual(["club.checked", "coach_job.asked", "coach_job.confirmed"]);
  });

  it("the day she leaves puts the end, and it stays hers when the club goes away", async () => {
    const { organizationId, owner, coach, leaves } = await club("LEFT");
    const marta = await coach("Marta");
    const { id } = await askClub(marta.userId, { clubId: organizationId });
    // She leaves between the question and the answer: it is for something else now.
    await leaves(marta);
    await expect(answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...since })).rejects.toEqual(refused("VERSION_CONFLICT"));
    const until = { startedOn: "2026-03", endedOn: "2026-11" };
    expect(await questions(organizationId, owner)).toMatchObject([until]);
    await answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...until });
    expect((await getCoachProfile(marta.userId)).entries).toMatchObject([{ ...until, club: { answer: "yes", here: false } }]);

    const later = await coach("Lola");
    const second = await askClub(later.userId, { clubId: organizationId });
    await answerJobQuestion(owner.userId, second.id, { organizationId, answer: "yes", ...since });
    await db.execute(sql`update zaltyko.coach_profile_entries set answered_at='2026-10-01' where id=${second.id}::uuid`);
    await leaves(later);
    const ended = [{ ...until, club: { answer: "yes", here: false } }];
    expect((await getCoachProfile(later.userId)).entries).toMatchObject(ended);
    // Coming back, or leaving again, is not what was said yes to.
    await db.execute(sql`update zaltyko.organization_members set status='active' where id=${later.memberId}::uuid`);
    expect((await getCoachProfile(later.userId)).entries).toMatchObject(ended);
    await leaves(later, "2027-05-02T10:00:00Z");
    await db.execute(sql`update zaltyko.organizations set status='closed' where id=${organizationId}::uuid`);
    for (const { userId } of [marta, later]) expect((await getCoachProfile(userId)).entries).toMatchObject(ended);

    // What `on delete set null` leaves; the audit log is append-only and does not let this club go.
    await db.execute(sql`update zaltyko.coach_profile_entries set organization_id=null where organization_id=${organizationId}::uuid`);
    expect((await getCoachProfile(marta.userId)).entries).toMatchObject([{ ...until, club: { answer: "yes", here: false } }]);
  });

  it("whoever came back is asked about since then, and whoever leaves while they answer has left", async () => {
    const { organizationId, owner, coach, leaves } = await club("BACK");
    const back = await coach("Lola", "2023-01-10T10:00:00Z");
    await leaves(back, "2023-03-10T10:00:00Z");
    await db.execute(sql`update zaltyko.organization_members set status='active' where id=${back.memberId}::uuid`);
    await db.execute(sql`insert into zaltyko.audit_log (organization_id, action, target_type, target_id, created_at)
      values (${organizationId}::uuid, 'team.member_restore', 'organization_member', ${back.memberId}::uuid, '2026-02-01T10:00:00Z')`);
    // Not "since 2023": she was out for three years.
    const { id } = await askClub(back.userId, { clubId: organizationId });
    const now = { startedOn: "2026-02", endedOn: null };
    expect(await questions(organizationId, owner)).toMatchObject([now]);
    await answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...now });
    // The log says when that change began: a moment before the yes.
    await leaves(back, "2026-05-01T10:00:00Z");
    await db.execute(sql`update zaltyko.coach_profile_entries set answered_at='2026-05-01T10:00:01Z' where id=${id}::uuid`);
    const first = { startedOn: "2026-02", endedOn: "2026-05", club: { answer: "yes", here: false } };
    expect((await getCoachProfile(back.userId)).entries).toMatchObject([first]);

    // Back once more: that is another job, and the first one stays.
    await db.execute(sql`update zaltyko.organization_members set status='active' where id=${back.memberId}::uuid`);
    await db.execute(sql`insert into zaltyko.audit_log (organization_id, action, target_type, target_id, created_at)
      values (${organizationId}::uuid, 'team.member_restore', 'organization_member', ${back.memberId}::uuid, '2026-08-01T10:00:00Z')`);
    const again = { startedOn: "2026-08", endedOn: null };
    expect((await getCoachProfile(back.userId)).clubs).toMatchObject([again]);
    const second = await askClub(back.userId, { clubId: organizationId });
    expect(second.id).not.toBe(id);
    expect((await getCoachProfile(back.userId)).clubs).toEqual([]);
    await answerJobQuestion(owner.userId, second.id, { organizationId, answer: "yes", ...again });
    expect(await askClub(back.userId, { clubId: organizationId })).toEqual({ id: second.id, replayed: true });
    expect((await getCoachProfile(back.userId)).entries).toMatchObject([{ ...again, club: { answer: "yes" } }, first]);
    // Taking the check away takes both back.
    await setClubChecked({ organizationId, checked: false, name: "", actorUserId: owner.userId });
    expect((await getCoachProfile(back.userId)).entries.map(({ club: asked }) => asked?.answer)).toEqual(["no", "no"]);
    // And asking again is about the time she is in, whichever of the two it was.
    await setClubChecked({ organizationId, checked: true, name: "CI group classes BACK", actorUserId: owner.userId });
    expect((await askClub(back.userId, { clubId: organizationId })).id).toBe(second.id);
  });

  it("after a no she may ask again a few times, and deleting the question does not start the count again", async () => {
    const { organizationId, owner, coach } = await club("NO");
    const marta = await coach("Marta");
    for (let time = 1; time <= CLUB_QUESTIONS_MAX; time += 1) {
      const { id } = await askClub(marta.userId, { clubId: organizationId });
      if (time === 2) {
        // Taken back before anybody answers: it is over for the club too.
        await deleteCoachEntry(marta.userId, id);
        expect(await questions(organizationId, owner)).toEqual([]);
        expect((await listUserNotices(owner.userId)).notices).toEqual([]);
      } else await answerJobQuestion(owner.userId, id, { organizationId, answer: "no", ...since });
    }
    const { entries, clubs } = await getCoachProfile(marta.userId);
    expect(entries).toMatchObject([{ club: { answer: "no" } }]);
    expect(clubs).toEqual([]);
    await expect(askClub(marta.userId, { clubId: organizationId })).rejects.toEqual(refused("ASKED_TOO_OFTEN"));
    await deleteCoachEntry(marta.userId, entries[0]!.id);
    await expect(askClub(marta.userId, { clubId: organizationId })).rejects.toEqual(refused("ASKED_TOO_OFTEN"));
  });

  it("only a club that Zaltyko checked, and never one of somebody else or one's own", async () => {
    const { organizationId, owner, coach, name } = await club("UNCHECKED", false);
    const marta = await coach("Marta");
    expect((await getCoachProfile(marta.userId)).clubs).toMatchObject([{ checked: false }]);
    await expect(askClub(marta.userId, { clubId: organizationId })).rejects.toEqual(refused("CLUB_NOT_CHECKED"));
    const stranger = await (await club("STRANGER")).coach("Ajena");
    await expect(askClub(stranger.userId, { clubId: organizationId })).rejects.toEqual(refused("NOT_FOUND"));
    await expect(askClub(marta.userId, { clubId: randomUUID() })).rejects.toEqual(refused("NOT_FOUND"));
    // Whoever runs it does not coach in it for this: there is nobody else to answer.
    await open(owner.userId);
    expect((await getCoachProfile(owner.userId)).clubs).toEqual([]);
    await expect(askClub(owner.userId, { clubId: organizationId })).rejects.toEqual(refused("NOT_FOUND"));

    await setClubChecked({ organizationId, checked: true, name, actorUserId: owner.userId });
    const { id } = await askClub(marta.userId, { clubId: organizationId });
    await answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...since });
    // It was not who it said: what it said yes to goes too.
    await setClubChecked({ organizationId, checked: false, name, actorUserId: owner.userId });
    expect((await getCoachProfile(marta.userId)).entries).toMatchObject([{ club: { answer: "no" } }]);
    await setClubChecked({ organizationId, checked: false, name, actorUserId: owner.userId });
    expect(await audits(organizationId)).toEqual(["club.checked", "coach_job.asked", "coach_job.confirmed", "club.check_withdrawn"]);
  });

  it("a club that changes its name is not the one that was checked", async () => {
    const { organizationId, owner, coach, name } = await club("RENAMED");
    const marta = await coach("Marta");
    const { id } = await askClub(marta.userId, { clubId: organizationId });
    const rename = (to: string) => db.execute(sql`update zaltyko.organizations set name=${to} where id=${organizationId}::uuid`);
    await rename("Un club famoso");
    expect(await questions(organizationId, owner)).toEqual([]);
    await expect(answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...since })).rejects.toEqual(refused("NOT_FOUND"));
    // Zaltyko still sees that it was checked, and as what: that is how the check can be taken away.
    expect((await listCheckedClubs())!.get(organizationId)).toBe(name);
    // The name that was looked at, not the one it has when the button is pressed.
    await expect(setClubChecked({ organizationId, checked: true, name, actorUserId: owner.userId })).rejects.toEqual(refused("VERSION_CONFLICT"));
    await setClubChecked({ organizationId, checked: true, name: "Un club famoso", actorUserId: owner.userId });
    expect((await listCheckedClubs())!.get(organizationId)).toBe("Un club famoso");
    await answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...since });
    await rename(name);
    expect((await getCoachProfile(marta.userId)).entries).toMatchObject([{ title: "Un club famoso", club: { confirmedName: "Marta Gil" } }]);
  });

  it("whoever the super admin stopped neither answers nor is answered about", async () => {
    if (!(await exists("public.profiles"))) return;
    const { organizationId, owner, coach } = await club("BARRED");
    const marta = await coach("Marta");
    const { id } = await askClub(marta.userId, { clubId: organizationId });
    for (const [who, code] of [[owner, "COACH_ACCOUNT_SUSPENDED"], [marta, "NOT_FOUND"]] as const) {
      await db.execute(sql`insert into public.profiles (id, user_id, tenant_id, name, role, is_suspended)
        values (gen_random_uuid(), ${who.userId}::uuid, gen_random_uuid(), 'Parada', 'coach', true)`);
      expect(await questions(organizationId, owner)).toEqual([]);
      await expect(answerJobQuestion(owner.userId, id, { organizationId, answer: "yes", ...since })).rejects.toEqual(refused(code));
      await db.execute(sql`delete from public.profiles where user_id=${who.userId}::uuid`);
    }
    expect(await questions(organizationId, owner)).toHaveLength(1);
  });

  it("a stopped account asks nothing and is not shown to the club, and deleting the space takes everything", async () => {
    const { organizationId, owner, coach } = await club("STOPPED");
    const marta = await coach("Marta");
    await askClub(marta.userId, { clubId: organizationId });
    await db.execute(sql`update zaltyko.coach_accounts set suspended_at=now() where user_id=${marta.userId}::uuid`);
    expect(await questions(organizationId, owner)).toEqual([]);
    for (const attempt of [
      () => getCoachProfile(marta.userId),
      () => saveCoachEntry(marta.userId, null, written()),
      () => askClub(marta.userId, { clubId: organizationId }),
    ]) {
      await expect(attempt()).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
    }
    await db.execute(sql`update zaltyko.coach_accounts set suspended_at=null where user_id=${marta.userId}::uuid`);
    expect((await listUserNotices(owner.userId)).notices).toHaveLength(1);
    await leaveCoachSpace(marta.userId);
    // Nor does the bell go on ringing for a question that is gone.
    expect((await listUserNotices(owner.userId)).notices).toEqual([]);
    const [left] = (await db.execute(sql`select count(*)::int as total from zaltyko.coach_profile_entries where user_id=${marta.userId}::uuid`)).rows;
    expect(left).toEqual({ total: 0 });
    expect(await questions(organizationId, owner)).toEqual([]);
  });
});
