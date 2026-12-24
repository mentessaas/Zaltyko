import { sql, type SQL } from "drizzle-orm";

import {
  assertFamilyManager,
  familyAccessTransaction,
  iso,
  rows,
  type Tx,
} from "@/modules/family-access/application/family-access-shared";
import { familyOwnsGuardian } from "@/modules/family-access/application/family-notice-reads-guard";
import { zonedWallTimeToUtc } from "@/modules/family-access/domain/family-access-contract";
import {
  answerSchema,
  canRemind,
  QUESTION_MAX_DAYS,
  remindSchema,
  TIME_TO_ANSWER_MS,
  type ClubQuestion,
  type FamilyAnswer,
  type FamilyQuestion,
} from "@/modules/family-answers/domain/family-answers";
import { familyCanViewAthlete } from "@/modules/family-portal/application/family-portal-sql";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import { assertFamilyAnswers } from "./storage";

const uuids = (ids: readonly string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`,`);

/** The end of the last day it can be answered, in the calendar of the site. */
export function questionClosesAt(lastDay: string, timezone: string, now = new Date()): Date {
  const closesAt = zonedWallTimeToUtc(lastDay, "23:59", timezone);
  if (!closesAt || closesAt <= now) {
    throw new OperationalError("INVALID_DATE_RANGE", "El último día para contestar tiene que ser hoy o más adelante.", 422);
  }
  if (closesAt.getTime() - now.getTime() < TIME_TO_ANSWER_MS) {
    throw new OperationalError("INVALID_DATE_RANGE", "Hoy ya no les da tiempo a contestar. Pon un último día a partir de mañana.", 422);
  }
  if (closesAt.getTime() - now.getTime() > (QUESTION_MAX_DAYS + 1) * 86_400_000) {
    throw new OperationalError("INVALID_DATE_RANGE", `Pon un último día dentro de los próximos ${QUESTION_MAX_DAYS} días.`, 422);
  }
  return closesAt;
}

/** Which gymnasts a notice is about. With a question, also those whose family cannot be asked from here. */
export async function attachAthletes(tx: Tx, input: { organizationId: string; noticeId: string; athleteSet: SQL }): Promise<void> {
  await tx.execute(sql`insert into zaltyko.family_notice_athletes (organization_id, notice_id, athlete_id)
    select distinct a.organization_id, ${input.noticeId}::uuid, a.id
    from (${input.athleteSet}) as target(athlete_id)
    join zaltyko.athletes a on a.organization_id=${input.organizationId}::uuid and a.id=target.athlete_id and a.is_active
    on conflict do nothing`);
}

export async function openQuestion(tx: Tx, input: { organizationId: string; noticeId: string; athleteSet: SQL; closesAt: Date }): Promise<void> {
  await tx.execute(sql`insert into zaltyko.family_notice_questions (organization_id, notice_id, closes_at)
    values (${input.organizationId}::uuid, ${input.noticeId}::uuid, ${input.closesAt.toISOString()}::timestamptz)`);
  await attachAthletes(tx, input);
}

/** Yes or no, for one gymnast. It can be changed until the last day. */
export async function answerNotice(input: { userId: string; body: unknown }): Promise<{ answer: FamilyAnswer }> {
  const { noticeId, athleteId, answer } = answerSchema.parse(input.body);
  return familyAccessTransaction(async (tx) => {
    await assertFamilyAnswers(tx);
    const [found] = await rows<{ organization_id: string; guardian_id: string; closed: boolean }>(tx, sql`
      select a.organization_id::text, r.guardian_id::text, q.closes_at <= clock_timestamp() as closed
      from zaltyko.family_notice_athletes a
      join zaltyko.family_notice_questions q on q.organization_id=a.organization_id and q.notice_id=a.notice_id
      join zaltyko.family_notice_recipients r on r.organization_id=a.organization_id and r.notice_id=a.notice_id
      where a.notice_id=${noticeId}::uuid and a.athlete_id=${athleteId}::uuid
        and ${familyOwnsGuardian({ userId: input.userId, organizationRef: sql`r.organization_id`, guardianRef: sql`r.guardian_id` })}
        and ${familyCanViewAthlete({ userId: input.userId, now: new Date(), organizationRef: sql`a.organization_id`, athleteRef: sql`a.athlete_id` })}
      order by r.guardian_id limit 1
      for update of a`);
    if (!found) throw new OperationalError("NOT_FOUND", "No encontramos esa pregunta. Vuelve a abrir la página.", 404);
    if (found.closed) throw new OperationalError("INVALID_STATE_TRANSITION", "Ya no se puede contestar desde aquí. Díselo a tu club.", 409);
    await tx.execute(sql`update zaltyko.family_notice_athletes
      set answer=${answer}, answered_by_guardian_id=${found.guardian_id}::uuid, answered_at=clock_timestamp()
      where organization_id=${found.organization_id}::uuid and notice_id=${noticeId}::uuid and athlete_id=${athleteId}::uuid`);
    return { answer };
  });
}

/** By notice, what it asks and whose it is, with only the gymnasts this account may see. */
export async function readFamilyQuestions(
  tx: Tx,
  input: { userId: string; noticeIds: readonly string[]; now?: Date }
): Promise<Map<string, { question: FamilyQuestion | null; names: string[] }>> {
  if (input.noticeIds.length === 0) return new Map();
  const now = input.now ?? new Date();
  const found = await rows<{
    notice_id: string; athlete_id: string; given_name: string; answer: FamilyAnswer | null; closes_at: string | Date | null; timezone: string;
  }>(tx, sql`select a.notice_id::text, a.athlete_id::text, p.given_name, a.answer, q.closes_at, l.timezone
    from zaltyko.family_notice_athletes a
    join zaltyko.family_notices n on n.organization_id=a.organization_id and n.id=a.notice_id
    join zaltyko.locations l on l.organization_id=n.organization_id and l.id=n.location_id
    join zaltyko.athletes ath on ath.organization_id=a.organization_id and ath.id=a.athlete_id
    join zaltyko.people p on p.organization_id=ath.organization_id and p.id=ath.person_id
    left join zaltyko.family_notice_questions q on q.organization_id=a.organization_id and q.notice_id=a.notice_id
    where a.notice_id in (${uuids(input.noticeIds)})
      and ${familyCanViewAthlete({ userId: input.userId, now, organizationRef: sql`a.organization_id`, athleteRef: sql`a.athlete_id` })}
    order by p.given_name, a.athlete_id`);
  const byNotice = new Map<string, { question: FamilyQuestion | null; names: string[] }>();
  for (const row of found) {
    const entry = byNotice.get(row.notice_id) ?? {
      question: row.closes_at
        ? { closesAt: iso(row.closes_at), timezone: row.timezone, open: new Date(row.closes_at) > now, kids: [] }
        : null,
      names: [],
    };
    entry.names.push(row.given_name);
    entry.question?.kids.push({ athleteId: row.athlete_id, name: row.given_name, answer: row.answer });
    byNotice.set(row.notice_id, entry);
  }
  return byNotice;
}

/** For who already may read these notices of the club: what each gymnast answered and who cannot be asked. */
export async function readClubQuestions(
  tx: Tx,
  input: { organizationId: string; noticeIds: readonly string[]; now?: Date }
): Promise<Map<string, ClubQuestion>> {
  if (input.noticeIds.length === 0) return new Map();
  const now = input.now ?? new Date();
  const found = await rows<{
    notice_id: string; athlete_id: string; name: string; answer: FamilyAnswer | null; reachable: boolean;
    closes_at: string | Date; reminded_at: string | Date | null; created_at: string | Date; timezone: string;
  }>(tx, sql`select a.notice_id::text, a.athlete_id::text, btrim(p.given_name || ' ' || p.family_name) as name, a.answer,
      q.closes_at, q.reminded_at, q.created_at, l.timezone,
      exists (select 1 from ${askedAbout(sql`a`)} join zaltyko.guardians g on g.organization_id=r.organization_id and g.id=r.guardian_id
        and g.is_active and g.auth_user_id is not null) as reachable
    from zaltyko.family_notice_questions q
    join zaltyko.family_notices n on n.organization_id=q.organization_id and n.id=q.notice_id
    join zaltyko.locations l on l.organization_id=n.organization_id and l.id=n.location_id
    join zaltyko.family_notice_athletes a on a.organization_id=q.organization_id and a.notice_id=q.notice_id
    join zaltyko.athletes ath on ath.organization_id=a.organization_id and ath.id=a.athlete_id
    join zaltyko.people p on p.organization_id=ath.organization_id and p.id=ath.person_id
    where q.organization_id=${input.organizationId}::uuid and q.notice_id in (${uuids(input.noticeIds)})
      -- Whoever left the club without answering is not missing any more.
      and (ath.is_active or a.answer is not null)
    order by p.given_name, p.family_name, a.athlete_id`);
  const byNotice = new Map<string, ClubQuestion>();
  for (const row of found) {
    const [closesAt, remindedAt, createdAt] = [new Date(row.closes_at), row.reminded_at ? new Date(row.reminded_at) : null, new Date(row.created_at)];
    const question = byNotice.get(row.notice_id) ?? {
      closesAt: closesAt.toISOString(),
      timezone: row.timezone,
      open: closesAt > now,
      remindedAt: remindedAt?.toISOString() ?? null,
      canRemind: canRemind({ closesAt, remindedAt, createdAt, now }),
      gymnasts: [],
    };
    question.gymnasts.push({ athleteId: row.athlete_id, name: row.name, answer: row.answer, reachable: row.reachable });
    byNotice.set(row.notice_id, question);
  }
  return byNotice;
}

/** The recipients of a notice who may see one of its gymnasts today: `r`, `fm`, `fg` and `f`. */
function askedAbout(athlete: SQL): SQL {
  return sql`zaltyko.family_notice_recipients r
    join zaltyko.family_guardians fg on fg.organization_id=r.organization_id and fg.guardian_id=r.guardian_id and fg.is_active and fg.can_view_athletes
    join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
    join zaltyko.family_members fm on fm.organization_id=f.organization_id and fm.family_id=f.id
      and fm.starts_on <= current_date and (fm.ends_on is null or fm.ends_on >= current_date)
      and r.organization_id=${athlete}.organization_id and r.notice_id=${athlete}.notice_id and fm.athlete_id=${athlete}.athlete_id
    join zaltyko.athletes who on who.organization_id=fm.organization_id and who.id=fm.athlete_id and who.is_active`;
}

/**
 * For `c`, a recipient whose e-mail goes out now: it may have waited a whole
 * night, and the notice may no longer be hers to read or have anything to ask.
 */
export function recheckRecipient(at: SQL): SQL {
  const hers = (only: SQL) => sql`exists (select 1 from zaltyko.family_notice_athletes a
    cross join lateral (select r.id from ${askedAbout(sql`a`)}) seen
    where a.organization_id=c.organization_id and a.notice_id=c.notice_id and seen.id=c.id ${only})`;
  return sql`case when exists (select 1 from zaltyko.family_notice_athletes a where a.organization_id=c.organization_id and a.notice_id=c.notice_id)
      then ${hers(sql``)}
      else exists (select 1 from zaltyko.family_guardians fg
        join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
        where fg.organization_id=c.organization_id and fg.guardian_id=c.guardian_id and fg.is_active and fg.can_view_athletes)
      end as may_read,
    ${hers(sql`and a.answer is null`)} as unanswered,
    coalesce((select p.email_manual_notices from zaltyko.guardian_notification_preferences p
      where p.organization_id=c.organization_id and p.guardian_id=c.guardian_id), true) as wants,
    coalesce(q.closes_at <= ${at}, false) as closed`;
}

/**
 * Asks again only those who have not answered, by e-mail. In the portal the
 * question is already waiting for them. Returns how many people.
 */
export async function remindQuestion(input: { actor: OperationalActor; command: unknown; now?: Date }): Promise<{ organizationId: string; noticeId: string; people: number }> {
  const command = remindSchema.parse(input.command);
  const now = input.now ?? new Date();
  return familyAccessTransaction(async (tx) => {
    await assertFamilyAnswers(tx);
    await assertFamilyManager(tx, { ...command, actor: input.actor, allSites: false, write: true });
    const [question] = await rows<{ location_id: string; closes_at: string | Date; reminded_at: string | Date | null; created_at: string | Date }>(tx, sql`
      select n.location_id::text, q.closes_at, q.reminded_at, q.created_at
      from zaltyko.family_notice_questions q
      join zaltyko.family_notices n on n.organization_id=q.organization_id and n.id=q.notice_id
      where q.organization_id=${command.organizationId}::uuid and q.notice_id=${command.noticeId}::uuid
      for update of q`);
    if (!question || question.location_id !== command.locationId) throw new OperationalError("NOT_FOUND", "No encontramos ese aviso.", 404);
    const remindedAt = question.reminded_at ? new Date(question.reminded_at) : null;
    if (!canRemind({ closesAt: new Date(question.closes_at), remindedAt, createdAt: new Date(question.created_at), now })) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        new Date(question.closes_at) <= now ? "Esa pregunta ya se ha cerrado." : "Hace menos de un día que se lo dijiste. Espera a mañana para recordarlo.",
        409
      );
    }
    await tx.execute(sql`update zaltyko.family_notice_questions set reminded_at=${now.toISOString()}::timestamptz
      where organization_id=${command.organizationId}::uuid and notice_id=${command.noticeId}::uuid`);
    const people = await rows<{ id: string }>(tx, sql`update zaltyko.family_notice_recipients target
      set email_status='pending', email_attempts=0, email_attempted_at=null
      where target.organization_id=${command.organizationId}::uuid and target.id in (
        select seen.id from zaltyko.family_notice_athletes a
        cross join lateral (select r.id, r.guardian_id from ${askedAbout(sql`a`)}) seen
        -- As it is today: she may have accepted her invitation, or said no to these e-mails, after the notice.
        join zaltyko.guardians g on g.organization_id=a.organization_id and g.id=seen.guardian_id and g.is_active and g.auth_user_id is not null
        left join zaltyko.guardian_notification_preferences p on p.organization_id=a.organization_id and p.guardian_id=seen.guardian_id
        where a.organization_id=${command.organizationId}::uuid and a.notice_id=${command.noticeId}::uuid and a.answer is null
          and coalesce(p.email_manual_notices, true))
      returning target.id::text`);
    await appendAuditEntry(tx, {
      organizationId: command.organizationId,
      locationId: command.locationId,
      actorUserId: input.actor.userId,
      action: "family_notice.reminded",
      targetType: "family_notice",
      targetId: command.noticeId,
      idempotencyKey: `family-notice-reminder:${command.noticeId}:${now.toISOString()}`,
      after: { people: people.length },
    });
    return { organizationId: command.organizationId, noticeId: command.noticeId, people: people.length };
  });
}
