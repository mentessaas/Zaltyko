import { randomUUID } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import {
  areTablesExact,
  assertCoachAccountAvailable,
  changedElsewhere,
  deleteCoachAccount,
  isCoachAccountAvailable,
  requireCoachAccount,
  rows,
  stopped,
  suspendedAmong,
  unavailable,
  UUID,
} from "@/modules/coach-account/application/coach-account";
import {
  answerJobSchema,
  askClubSchema,
  byDate,
  CLUB_QUESTIONS_MAX,
  COACH_ENTRIES_MAX,
  saveCoachEntrySchema,
  type ClubAnswer,
  type CoachEntry,
  type CoachProfile,
  type EntryKind,
  type JobQuestion,
} from "@/modules/coach-account/domain/coach-profile";
import { OperationalError, type OperationalErrorCode } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";
import { announceJobQuestion, withdrawJobQuestion } from "@/modules/user-notices/application/club-notices";

/**
 * The profile of a coach (ADR-0036, slice B). It needs the account of a coach
 * and the candidate docs/deployment/candidates/20261224200000_coach_profile_candidate.sql,
 * which waits for Elvis's authorization.
 *
 * What she writes is hers alone. A job in a club of Zaltyko is asked: the
 * server takes the club and the dates from her place in its team, and only who
 * runs that club answers, yes or no. Nothing here gives a permission in a club.
 */
export const COACH_PROFILE_TABLES = {
  club_checks: ["checked_at", "checked_name", "organization_id"],
  coach_profile_entries: [
    "answered_at",
    "asked_at",
    "client_request_id",
    "club_answer",
    "confirmed_name",
    "created_at",
    "ended_on",
    "id",
    "kind",
    "organization_id",
    "place",
    "revision",
    "started_on",
    "title",
    "updated_at",
    "user_id",
  ],
} as const;

export const isCoachProfileStorageAvailable = (client: DatabaseClient = db): Promise<boolean> =>
  areTablesExact(client, COACH_PROFILE_TABLES);

let known: { available: boolean; until: number } | null = null;

/** For the menus and the page of the club: not knowing means there is no such profile. */
export async function isCoachProfileAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!(await isCoachAccountAvailable())) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await isCoachProfileStorageAvailable(), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("coach_profile.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

async function assertAvailable(userId: string): Promise<void> {
  await assertCoachAccountAvailable(userId);
  if (!(await isCoachProfileAvailable())) throw unavailable();
}

const notFound = (message: string) => new OperationalError("NOT_FOUND", message, 404);
const conflict = (code: OperationalErrorCode, message: string) => new OperationalError(code, message, 409);

/* ------------------------------------------------------------------------ */
/* Her place in the team of a club                                           */
/* ------------------------------------------------------------------------ */

type ClubFacts = {
  club_id: string;
  member_id: string;
  user_id: string;
  name: string;
  person: string;
  checked: boolean;
  started_on: string;
  ended_on: string | null;
};

/**
 * Where she coaches or did, and since when: from the club's own records, never
 * from what she writes. The day she left, or the last time she came back, is
 * the one in the audit log: the time she was out is not asked about. Only a
 * club that is open, has a name for her and has somebody else to answer. Under
 * another name than the one Zaltyko checked, it is not checked.
 */
const clubFacts = (of: SQL): SQL => sql`
  select o.id::text as club_id, m.id::text as member_id, m.user_id::text, btrim(left(btrim(o.name), 200)) as name, her.name as person,
    exists (select 1 from zaltyko.club_checks c where c.organization_id=o.id and c.checked_name=o.name) as checked,
    to_char(coalesce(back.at, m.created_at) at time zone 'UTC', 'YYYY-MM') as started_on,
    case when m.status='suspended' then to_char(gone.at at time zone 'UTC', 'YYYY-MM') end as ended_on
  from zaltyko.organization_members m
  join zaltyko.organizations o on o.id=m.organization_id and o.status in ('trial','active')
  join lateral (select btrim(p.given_name || ' ' || p.family_name) as name from zaltyko.staff_profiles s
    join zaltyko.people p on p.organization_id=s.organization_id and p.id=s.person_id
    where s.organization_id=m.organization_id and s.member_id=m.id order by s.created_at, s.id limit 1) her on her.name<>''
  left join lateral (select max(a.created_at) as at from zaltyko.audit_log a
    where a.organization_id=m.organization_id and a.target_id=m.id and a.action='team.member_suspend') gone on true
  left join lateral (select max(a.created_at) as at from zaltyko.audit_log a
    where a.organization_id=m.organization_id and a.target_id=m.id and a.action='team.member_restore') back on true
  where m.role='coach' and (m.status='active' or (m.status='suspended' and gone.at is not null))
    and exists (select 1 from zaltyko.organization_members boss where boss.organization_id=o.id
      and boss.role='owner' and boss.status='active' and boss.user_id is distinct from m.user_id)
    and ${of}`;

/* ------------------------------------------------------------------------ */
/* Hers                                                                      */
/* ------------------------------------------------------------------------ */

type EntryRow = {
  id: string;
  kind: EntryKind;
  title: string;
  place: string | null;
  started_on: string | null;
  ended_on: string | null;
  organization_id: string | null;
  club_answer: ClubAnswer | null;
  answered_on: string | null;
  confirmed_name: string | null;
  left_on: string | null;
  revision: number;
};

/**
 * `left_on`: a "yes" from while she was in ends the first time she left since
 * that stay began. It is counted from there and not from the answer, for whoever
 * was leaving at that very moment. Coming back is another job.
 */
const ENTRIES = sql`select e.id::text, e.kind, e.title, e.place, e.started_on, e.ended_on, e.organization_id::text, e.club_answer,
    to_char(e.answered_at at time zone 'UTC', 'YYYY-MM') as answered_on, e.confirmed_name, e.revision,
    case when e.club_answer='yes' and e.ended_on is null then
      (select to_char(min(a.created_at) at time zone 'UTC', 'YYYY-MM') from zaltyko.organization_members m
        join zaltyko.audit_log a on a.organization_id=m.organization_id and a.target_id=m.id and a.action='team.member_suspend'
          and a.created_at > coalesce((select max(back.created_at) from zaltyko.audit_log back
            where back.organization_id=m.organization_id and back.target_id=m.id and back.action='team.member_restore'
              and back.created_at<=e.answered_at), m.created_at)
        where m.organization_id=e.organization_id and m.user_id=e.user_id) end as left_on
  from zaltyko.coach_profile_entries e`;

export async function getCoachProfile(userId: string): Promise<CoachProfile> {
  await assertAvailable(userId);
  await requireCoachAccount(db, userId);
  const [entries, clubs] = await Promise.all([
    rows<EntryRow>(
      db,
      sql`${ENTRIES} where e.user_id=${userId}::uuid limit ${COACH_ENTRIES_MAX}`
    ),
    rows<ClubFacts>(db, sql`${clubFacts(sql`m.user_id=${userId}::uuid`)} order by m.created_at desc limit 50`),
  ]);
  const now = new Map(clubs.map((club) => [club.club_id, club]));
  // A "yes" is for the time it was said about: whoever came back later may ask about the new one.
  const asked = new Set(
    entries
      .filter((row) => row.club_answer !== "yes" || row.started_on === now.get(row.organization_id ?? "")?.started_on)
      .map(({ organization_id }) => organization_id)
  );
  return {
    entries: entries
      .map((row): CoachEntry => {
        const place = row.organization_id ? now.get(row.organization_id) : undefined;
        // What was said yes to stays as it was said; what is still a question goes with the club's records of today.
        const [startedOn, endedOn] =
          row.club_answer === "yes" || !place
            ? [row.started_on, row.ended_on ?? row.left_on]
            : [place.started_on, place.ended_on];
        return {
          id: row.id,
          kind: row.kind,
          title: row.title,
          place: row.place,
          startedOn,
          endedOn,
          club: row.club_answer
            ? {
                // Nobody is left to answer.
                answer: row.club_answer === "waiting" && !place ? "no" : row.club_answer,
                answeredOn: row.answered_on,
                confirmedName: row.confirmed_name,
                here: Boolean(place && !endedOn),
                askAgain: row.club_answer === "no" && place?.checked ? place.club_id : null,
              }
            : null,
          revision: Number(row.revision),
        };
      })
      .sort(byDate),
    clubs: clubs
      .filter(({ club_id }) => !asked.has(club_id))
      .map(({ club_id, name, checked, started_on, ended_on }) => ({
        id: club_id,
        name,
        checked,
        startedOn: started_on,
        endedOn: ended_on,
      })),
  };
}

async function assertRoom(client: DatabaseClient, userId: string): Promise<void> {
  const [{ total } = { total: 0 }] = await rows<{ total: number }>(
    client,
    sql`select count(*)::int as total from zaltyko.coach_profile_entries where user_id=${userId}::uuid`
  );
  if (Number(total) >= COACH_ENTRIES_MAX) {
    throw conflict("COACH_ENTRIES_LIMIT", `Has llegado a ${COACH_ENTRIES_MAX}. Borra algo que ya no cuente.`);
  }
}

export type SavedCoachEntry = { id: string; revision: number; replayed: boolean };

/** `entryId` null writes a new one. What a club was asked cannot be written over. */
export async function saveCoachEntry(userId: string, entryId: string | null, input: unknown): Promise<SavedCoachEntry> {
  const entry = saveCoachEntrySchema.parse(input);
  const missing = () => notFound("No lo encontramos en tu perfil.");
  if ((entryId === null) !== (entry.expectedRevision === null)) throw missing();
  if (entryId !== null && !UUID.test(entryId)) throw missing();
  await assertAvailable(userId);
  return db.transaction(async (tx) => {
    // Her row is the lock, as with the plans.
    await requireCoachAccount(tx, userId, true);
    if (entryId === null) {
      const [replayed] = await rows<{ id: string; revision: number }>(
        tx,
        sql`select id::text, revision from zaltyko.coach_profile_entries
          where user_id=${userId}::uuid and client_request_id=${entry.clientRequestId}::uuid`
      );
      if (replayed) return { id: replayed.id, revision: Number(replayed.revision), replayed: true };
      await assertRoom(tx, userId);
      const [created] = await rows<{ id: string }>(
        tx,
        sql`insert into zaltyko.coach_profile_entries (user_id, kind, title, place, started_on, ended_on, client_request_id)
          values (${userId}::uuid, ${entry.kind}, ${entry.title}, ${entry.place}, ${entry.startedOn}, ${entry.endedOn},
            ${entry.clientRequestId}::uuid)
          returning id::text`
      );
      return { id: created!.id, revision: 1, replayed: false };
    }
    const [stored] = await rows<{ revision: number }>(
      tx,
      sql`select revision from zaltyko.coach_profile_entries where id=${entryId}::uuid and user_id=${userId}::uuid
        and kind=${entry.kind} and club_answer is null`
    );
    if (!stored) throw missing();
    if (Number(stored.revision) !== entry.expectedRevision) throw changedElsewhere();
    await tx.execute(sql`update zaltyko.coach_profile_entries set title=${entry.title}, place=${entry.place},
        started_on=${entry.startedOn}, ended_on=${entry.endedOn}, revision=revision+1, updated_at=clock_timestamp()
      where id=${entryId}::uuid and user_id=${userId}::uuid`);
    return { id: entryId, revision: Number(stored.revision) + 1, replayed: false };
  });
}

/** Her whole space. The clubs that had not answered yet have nothing to answer any more. */
export const leaveCoachSpace = (userId: string): Promise<{ deleted: true }> =>
  withoutQuestions(userId, () => deleteCoachAccount(userId));

/** Runs what takes her space away, and then stops the bell of the clubs she had asked. */
export async function withoutQuestions<T>(userId: string, leave: () => Promise<T>): Promise<T> {
  const asked = (await isCoachProfileAvailable())
    ? await rows<{ id: string }>(
        db,
        sql`select organization_id::text as id from zaltyko.coach_profile_entries
          where user_id=${userId}::uuid and club_answer='waiting' and organization_id is not null`
      ).catch(() => [])
    : [];
  const left = await leave();
  for (const { id } of asked) await withdrawJobQuestion({ organizationId: id, userId });
  return left;
}

/** For good, also what a club said yes to. Deleting it twice is the same as once. */
export async function deleteCoachEntry(userId: string, entryId: string): Promise<{ deleted: true }> {
  if (!UUID.test(entryId)) throw notFound("No lo encontramos en tu perfil.");
  await assertAvailable(userId);
  await requireCoachAccount(db, userId);
  const [gone] = await rows<{ organization_id: string | null; club_answer: ClubAnswer | null }>(
    db,
    sql`delete from zaltyko.coach_profile_entries where id=${entryId}::uuid and user_id=${userId}::uuid
      returning organization_id::text, club_answer`
  );
  if (gone?.organization_id && gone.club_answer === "waiting") {
    await withdrawJobQuestion({ organizationId: gone.organization_id, userId });
  }
  return { deleted: true };
}

/**
 * Asks who runs a club to say yes to her job there. She only says which club:
 * the rest is what the club already has. Asking again after a "no" is allowed,
 * a few times a month, and the count is in the audit log so that deleting the
 * question does not start it again.
 */
export async function askClub(userId: string, input: unknown): Promise<{ id: string; replayed: boolean }> {
  const { clubId } = askClubSchema.parse(input);
  await assertAvailable(userId);
  const asked = await db.transaction(async (tx) => {
    await requireCoachAccount(tx, userId, true);
    const [place] = await rows<ClubFacts>(
      tx,
      clubFacts(sql`m.user_id=${userId}::uuid and m.organization_id=${clubId}::uuid`)
    );
    // Not hers, closed or made up: the same answer.
    if (!place) throw notFound("No encontramos ese club entre los tuyos.");
    const [before] = await rows<{ id: string; club_answer: ClubAnswer }>(
      tx,
      sql`select id::text, club_answer from zaltyko.coach_profile_entries
        where user_id=${userId}::uuid and organization_id=${clubId}::uuid
          and (club_answer<>'yes' or started_on=${place.started_on})
        order by (club_answer='yes') desc, (started_on=${place.started_on}) desc limit 1 for update`
    );
    if (before && before.club_answer !== "no") return { id: before.id, replayed: true, memberId: place.member_id };
    if (!place.checked) {
      throw conflict("CLUB_NOT_CHECKED", "Zaltyko todavía tiene que comprobar este club. Escríbenos y lo miramos.");
    }
    const [{ total } = { total: 0 }] = await rows<{ total: number }>(
      tx,
      sql`select count(*)::int as total from zaltyko.audit_log where organization_id=${clubId}::uuid
        and target_id=${place.member_id}::uuid and action='coach_job.asked'
        and created_at > clock_timestamp() - interval '30 days'`
    );
    if (Number(total) >= CLUB_QUESTIONS_MAX) {
      throw conflict("ASKED_TOO_OFTEN", "Ya se lo has preguntado varias veces este mes. Háblalo con el club y prueba más adelante.");
    }
    if (!before) await assertRoom(tx, userId);
    const [entry] = await rows<{ id: string }>(
      tx,
      before
        ? sql`update zaltyko.coach_profile_entries set club_answer='waiting', asked_at=clock_timestamp(), answered_at=null,
              title=${place.name}, started_on=${place.started_on}, ended_on=${place.ended_on}, revision=revision+1,
              updated_at=clock_timestamp()
            where id=${before.id}::uuid returning id::text`
        : sql`insert into zaltyko.coach_profile_entries
              (user_id, kind, title, started_on, ended_on, organization_id, club_answer, asked_at, client_request_id)
            values (${userId}::uuid, 'job', ${place.name}, ${place.started_on}, ${place.ended_on}, ${clubId}::uuid,
              'waiting', clock_timestamp(), gen_random_uuid())
            returning id::text`
    );
    await appendAuditEntry(tx, {
      organizationId: clubId,
      locationId: null,
      actorUserId: userId,
      action: "coach_job.asked",
      targetType: "organization_member",
      targetId: place.member_id,
      idempotencyKey: `coach_job_asked:${randomUUID()}`,
      after: { startedOn: place.started_on, endedOn: place.ended_on },
    });
    return { id: entry!.id, replayed: false, memberId: place.member_id };
  });
  if (!asked.replayed) await announceJobQuestion({ organizationId: clubId, userId });
  return { id: asked.id, replayed: asked.replayed };
}

/* ------------------------------------------------------------------------ */
/* Who runs the club                                                         */
/* ------------------------------------------------------------------------ */

/** Somebody who runs this club today. Neither the office nor the coordination answers for it. */
async function assertRunsClub(client: DatabaseClient, organizationId: string, userId: string, lock: boolean): Promise<void> {
  const [boss] = await rows(
    client,
    sql`select 1 from zaltyko.organization_members where organization_id=${organizationId}::uuid and user_id=${userId}::uuid
      and role='owner' and status='active' ${lock ? sql`for share` : sql``}`
  );
  if (!boss) throw new OperationalError("FORBIDDEN", "Solo contesta quien dirige el club.", 403);
}

type WaitingRow = ClubFacts & { id: string };

/** The questions still waiting, with the name the club has for her. Never one's own. */
const waiting = (organizationId: string, userId: string): SQL => sql`
  select e.id::text, facts.*
  from zaltyko.coach_profile_entries e
  join zaltyko.coach_accounts a on a.user_id=e.user_id and a.suspended_at is null
  join lateral (${clubFacts(sql`m.organization_id=e.organization_id and m.user_id=e.user_id`)}) facts on true
  where e.organization_id=${organizationId}::uuid and e.club_answer='waiting' and facts.checked
    and e.user_id<>${userId}::uuid`;

/** For the page of the club, after its own guard. Whoever does not run it has no questions; a failure neither. */
export async function listJobQuestions(input: { organizationId: string; userId: string }): Promise<JobQuestion[]> {
  if (!(await isCoachProfileAvailable())) return [];
  try {
    await assertRunsClub(db, input.organizationId, input.userId, false);
    const found = await rows<WaitingRow>(
      db,
      sql`${waiting(input.organizationId, input.userId)} order by e.asked_at, e.id limit 50`
    );
    const barred = await suspendedAmong([input.userId, ...found.map(({ user_id }) => user_id)]);
    if (barred.has(input.userId)) return [];
    return found.filter(({ user_id }) => !barred.has(user_id)).map(({ id, person, started_on, ended_on }) => ({
      id,
      name: person,
      startedOn: started_on,
      endedOn: ended_on,
    }));
  } catch (error) {
    if (!(error instanceof OperationalError)) {
      logger.error("coach_profile.questions_failed", error instanceof Error ? new Error(error.name) : undefined);
    }
    return [];
  }
}

/** Yes or no, once. There is no room for words: nobody can write something about her. */
export async function answerJobQuestion(
  userId: string,
  entryId: string,
  input: unknown
): Promise<{ answer: "yes" | "no"; replayed: boolean }> {
  const seen = answerJobSchema.parse(input);
  const missing = () => notFound("Esa pregunta ya no está. Puede que la haya retirado.");
  if (!UUID.test(entryId)) throw missing();
  if (!(await isCoachProfileAvailable())) throw unavailable();
  const { organizationId, answer } = seen;
  const [asker] = await rows<{ user_id: string }>(
    db,
    sql`select user_id::text from zaltyko.coach_profile_entries where id=${entryId}::uuid and organization_id=${organizationId}::uuid`
  );
  const barred = await suspendedAmong([userId, ...(asker ? [asker.user_id] : [])]);
  if (barred.has(userId)) throw stopped();
  const { owner, ...answered } = await db.transaction(async (tx) => {
    await assertRunsClub(tx, organizationId, userId, true);
    // Zaltyko cannot take the check away in the middle of a "yes".
    await tx.execute(sql`select 1 from zaltyko.club_checks where organization_id=${organizationId}::uuid for share`);
    const [stored] = await rows<{ club_answer: ClubAnswer; owner: string }>(
      tx,
      sql`select club_answer, user_id::text as owner from zaltyko.coach_profile_entries
        where id=${entryId}::uuid and organization_id=${organizationId}::uuid for update`
    );
    if (!stored || stored.owner === userId) throw missing();
    if (stored.club_answer === answer) return { answer, replayed: true, owner: stored.owner };
    if (stored.club_answer !== "waiting") throw conflict("ALREADY_ANSWERED", "Ya estaba contestada.");
    const [question] = await rows<WaitingRow>(tx, sql`${waiting(organizationId, userId)} and e.id=${entryId}::uuid`);
    if (!question || barred.has(stored.owner)) throw missing();
    if (question.started_on !== seen.startedOn || question.ended_on !== seen.endedOn) {
      throw conflict("VERSION_CONFLICT", "Las fechas han cambiado mientras lo mirabas. Míralo otra vez antes de contestar.");
    }
    await tx.execute(sql`update zaltyko.coach_profile_entries set club_answer=${answer}, answered_at=clock_timestamp(),
        title=${question.name}, started_on=${question.started_on}, ended_on=${question.ended_on},
        confirmed_name=${answer === "yes" ? question.person : null}, revision=revision+1, updated_at=clock_timestamp()
      where id=${entryId}::uuid`);
    await appendAuditEntry(tx, {
      organizationId,
      locationId: null,
      actorUserId: userId,
      action: answer === "yes" ? "coach_job.confirmed" : "coach_job.declined",
      targetType: "organization_member",
      targetId: question.member_id,
      idempotencyKey: `coach_job_answered:${randomUUID()}`,
      after: { startedOn: question.started_on, endedOn: question.ended_on },
    });
    return { answer, replayed: false, owner: stored.owner };
  });
  await withdrawJobQuestion({ organizationId, userId: owner });
  return answered;
}

/* ------------------------------------------------------------------------ */
/* Zaltyko                                                                   */
/* ------------------------------------------------------------------------ */

/** The clubs that Zaltyko has checked and the name they had, for its own panel. Null without its table: events between clubs need it too. */
export async function listCheckedClubs(): Promise<Map<string, string> | null> {
  if (!(await isCoachProfileStorageAvailable())) return null;
  // unbounded-read-ok: one row per club that Zaltyko checked by hand.
  const found = await rows<{ id: string; name: string }>(
    db,
    sql`select organization_id::text as id, checked_name as name from zaltyko.club_checks`
  );
  return new Map(found.map(({ id, name }) => [id, name]));
}

/**
 * `name` is the one that was looked at: a club that changes it meanwhile is not
 * that one. Taking the check away also takes back what the club said yes to.
 */
export async function setClubChecked(input: {
  organizationId: string;
  checked: boolean;
  name: string;
  actorUserId: string;
}): Promise<void> {
  if (!(await isCoachProfileStorageAvailable())) throw unavailable();
  const { organizationId, checked, name, actorUserId } = input;
  const waitingFor = await db.transaction(async (tx) => {
    const [club] = await rows<{ name: string }>(tx, sql`select name from zaltyko.organizations where id=${organizationId}::uuid for no key update`);
    if (!club) throw notFound("No encontramos ese club.");
    if (checked && club.name !== name) {
      throw conflict("VERSION_CONFLICT", `Ahora se llama «${club.name}». Recarga la página y vuelve a mirarlo.`);
    }
    const changed = await rows(
      tx,
      checked
        ? sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organizationId}::uuid, ${name})
            on conflict (organization_id) do update set checked_name=excluded.checked_name, checked_at=clock_timestamp()
              where club_checks.checked_name<>excluded.checked_name
            returning organization_id`
        : sql`delete from zaltyko.club_checks where organization_id=${organizationId}::uuid returning organization_id`
    );
    if (!changed.length) return [];
    if (!checked) {
      await tx.execute(sql`update zaltyko.coach_profile_entries set club_answer='no', answered_at=clock_timestamp(),
          confirmed_name=null, revision=revision+1, updated_at=clock_timestamp()
        where organization_id=${organizationId}::uuid and club_answer='yes'`);
    }
    await appendAuditEntry(tx, {
      organizationId,
      locationId: null,
      actorUserId,
      action: checked ? "club.checked" : "club.check_withdrawn",
      targetType: "organization",
      targetId: organizationId,
      idempotencyKey: `club_check:${randomUUID()}`,
    });
    return checked
      ? []
      : rows<{ user_id: string }>(
          tx,
          sql`select user_id::text from zaltyko.coach_profile_entries where organization_id=${organizationId}::uuid and club_answer='waiting'`
        );
  });
  for (const { user_id } of waitingFor) await withdrawJobQuestion({ organizationId, userId: user_id });
}
