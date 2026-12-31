import { sql } from "drizzle-orm";

import { db } from "@/db";
import { countAccountsWithoutClub, loadAcademyJourneys } from "@/modules/habitual-use/application/academy-journeys";
import { isUsageStorageAvailable } from "@/modules/habitual-use/application/storage";

import { CLUB_NOTES, type ClubNote, type DeskClub } from "../domain/desk";
import { type DeskMessage, readMessage } from "../domain/messages";

/** What is written down of a club from this panel. It lives with the other events: no table of its own. */
const NOTE_EVENT = "super_admin_club_note";
const ANSWER_EVENT = "super_admin_message_note";

/** The last thing said of a message is what counts. */
const isAnswered = sql`coalesce((
  select l.metadata ->> 'answered' = 'true' from public.event_logs l
  where l.event_type = ${ANSWER_EVENT} and l.metadata ->> 'messageId' = m.id::text
  order by l.created_at desc limit 1
), false)`;

type Row = Record<string, string | number | boolean | null>;
const date = (value: unknown) => (value ? new Date(String(value)) : null);

/**
 * Every club of the model of today. The screens before this one read
 * `public.academies`, where a new club never is: they showed old rows as clubs.
 */
export async function loadDeskClubs(viewerId: string): Promise<DeskClub[]> {
  const [journeys, visits] = await Promise.all([loadAcademyJourneys(), isUsageStorageAvailable(db)]);
  if (!journeys.length) return [];
  const ids = sql.join(journeys.map(({ organizationId }) => sql`${organizationId}::uuid`), sql`, `);
  const lastVisit = visits
    ? sql`(select max(v.occurred_on)::timestamptz from public.usage_events v where v.organization_id = o.id and v.event_name = 'staff_visit')`
    : sql`null::timestamptz`;
  const { rows } = await db.execute(sql`
    select o.id::text, who.email, p.name as owner_name, p.phone as owner_phone,
      greatest(o.created_at, who.last_sign_in_at, ${lastVisit}) as last_seen_at,
      e.plan_code::text as plan_code, e.source::text as plan_source, e.effective_until,
      note.state as note_state, note.created_at as note_at,
      exists (select 1 from zaltyko.organization_members m where m.organization_id = o.id and m.user_id = ${viewerId}::uuid) as is_mine
    from zaltyko.organizations o
    left join lateral (
      select u.id, u.email, u.last_sign_in_at
      from zaltyko.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = o.id and m.role = 'owner' and m.status = 'active'
      order by m.created_at limit 1
    ) who on true
    left join lateral (select name, phone from public.profiles where user_id = who.id limit 1) p on true
    left join zaltyko.organization_entitlements e on e.organization_id = o.id
    left join lateral (
      select l.metadata ->> 'state' as state, l.created_at from public.event_logs l
      where l.event_type = ${NOTE_EVENT} and l.metadata ->> 'organizationId' = o.id::text
      order by l.created_at desc limit 1
    ) note on true
    where o.id in (${ids})
  `);
  const more = new Map((rows as Row[]).map((row) => [String(row.id), row]));
  return journeys.flatMap(({ organizationId, ...journey }) => {
    const row = more.get(organizationId);
    if (!row) return [];
    const state = CLUB_NOTES.find((one) => one === row.note_state);
    return {
      ...journey,
      id: organizationId,
      owner: {
        name: (row.owner_name as string | null)?.trim() || null,
        email: row.email as string | null,
        phone: (row.owner_phone as string | null)?.trim() || null,
      },
      lastSeenAt: date(row.last_seen_at) ?? journey.createdAt,
      plan: row.plan_code
        ? { code: String(row.plan_code), source: String(row.plan_source), until: date(row.effective_until) }
        : null,
      note: state ? { state, at: date(row.note_at)! } : null,
      mine: state === "mine" || (row.is_mine === true && state !== "real"),
    };
  });
}

export interface DeskWeek {
  /** People who signed up in the last seven days and opened no club. */
  accountsWithoutClub: number;
  /** Still to be answered, however old. */
  messages: number;
  mailsFailed: number;
  /** Its subject: enough to know which one, without saying to whom. */
  lastMailFailed: string | null;
}

export async function loadDeskWeek(now: Date): Promise<DeskWeek> {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const from = since.toISOString();
  const [accountsWithoutClub, { rows }] = await Promise.all([
    countAccountsWithoutClub(db, since),
    db.execute(sql`
      select (select count(*) from public.lead_interactions m where not ${isAnswered})::int as messages,
        (select count(*) from public.email_logs where created_at >= ${from}::timestamptz and status = 'failed')::int as mails_failed,
        (select subject from public.email_logs where created_at >= ${from}::timestamptz and status = 'failed' order by created_at desc limit 1) as last_mail_failed
    `),
  ]);
  const row = rows[0] as Row;
  return { accountsWithoutClub, messages: Number(row.messages), mailsFailed: Number(row.mails_failed), lastMailFailed: row.last_mail_failed as string | null };
}

/** False when there is no such club. */
export async function noteClub(input: { organizationId: string; state: ClubNote; actorUserId: string }): Promise<boolean> {
  const { organizationId, state, actorUserId } = input;
  const { rows } = await db.execute(sql`
    insert into public.event_logs (event_type, metadata)
    select ${NOTE_EVENT}, jsonb_build_object('organizationId', o.id::text, 'state', ${state}::text, 'by', ${actorUserId}::text)
    from zaltyko.organizations o where o.id = ${organizationId}::uuid
    returning id
  `);
  return rows.length === 1;
}

/** They are erased after six months (lead-retention): this is a guard, not a page. */
const MESSAGES = 200;

export async function loadDeskMessages(): Promise<DeskMessage[]> {
  const { rows } = await db.execute(sql`
    select m.id::text, m.name, m.email, m.academy, m.reason, m.message, m.created_at, ${isAnswered} as answered
    from public.lead_interactions m
    order by m.created_at desc, m.id
    limit ${MESSAGES}::int
  `);
  return (rows as Row[]).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    club: (row.academy as string | null)?.trim() || null,
    reason: String(row.reason),
    ...readMessage(String(row.reason), String(row.message)),
    at: date(row.created_at)!,
    answered: row.answered === true,
  }));
}

/** False when there is no such message. */
export async function noteMessage(input: { messageId: string; answered: boolean; actorUserId: string }): Promise<boolean> {
  const { messageId, answered, actorUserId } = input;
  const { rows } = await db.execute(sql`
    insert into public.event_logs (event_type, metadata)
    select ${ANSWER_EVENT}, jsonb_build_object('messageId', m.id::text, 'answered', ${answered}::boolean, 'by', ${actorUserId}::text)
    from public.lead_interactions m where m.id = ${messageId}::uuid
    returning id
  `);
  return rows.length === 1;
}
