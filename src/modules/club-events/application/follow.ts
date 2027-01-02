import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { areTablesExact, rows, UUID } from "@/modules/coach-account/application/coach-account";
import { announce } from "@/modules/user-notices/application/user-notices";

import { CHANGE_WORDS, NAMES_DAYS, SAVED_EVENTS_PATH, type ChangedField, type EventKind, type EventPoster, type EventStatus } from "../domain/club-event";
import { SAVES_MAX } from "../domain/follow";
import {
  areClubEventsAvailable,
  areOpenEventsAvailable,
  conflict,
  eventByLink,
  isReadable,
  notFound,
  openFacts,
  organiserLogo,
  organiserName,
  readCategories,
  readEvent,
  toPoster,
  type EventChange,
  type EventRow,
  type OpenFacts,
} from "./shared";

/**
 * Who follows an event without going to it (ADR-0041). What is saved belongs to a person: every statement asks for it by `user_id`, and nothing
 * here tells the organiser who, or how many. It needs the events on and the candidate
 * docs/deployment/candidates/20261228210000_club_event_saves_candidate.sql; without it the events work and nothing can be saved.
 */
export const CLUB_EVENT_SAVES_TABLES = { club_event_saves: ["created_at", "cut_at", "event_id", "user_id"] } as const;

let known: { available: boolean; until: number } | null = null;

export async function areEventSavesAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!(await areClubEventsAvailable())) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await areTablesExact(db, CLUB_EVENT_SAVES_TABLES), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("club_event_saves.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

/** Only one that she may read: with a link that works, or because its organiser shows it (`way`). Saving it again brings it back. */
export async function saveEvent(userId: string, way: string | ((tx: TransactionClient) => Promise<EventRow | null>)): Promise<string> {
  if (!(await areEventSavesAvailable())) throw notFound();
  const read = typeof way === "string" ? (tx: TransactionClient) => eventByLink(tx, way) : way;
  return db.transaction(async (tx) => {
    const found = await read(tx);
    if (!found) throw notFound();
    // The organiser may be taking the link away: after the wait it is read again, so that no save is left with one that was cut.
    await rows(tx, sql`select 1 from zaltyko.club_events where id=${found.id}::uuid for share`);
    const event = await read(tx);
    if (!event || event.id !== found.id) throw notFound();
    await rows(tx, sql`select pg_advisory_xact_lock(hashtextextended(${`club-event-saves:${userId}`}, 0))`);
    const [{ others }] = await rows<{ others: number }>(
      tx,
      sql`select count(*)::int as others from zaltyko.club_event_saves where user_id=${userId}::uuid and event_id<>${event.id}::uuid`
    );
    if (others >= SAVES_MAX) throw conflict("CAPACITY_FULL", `Puedes guardar ${SAVES_MAX} eventos. Quita alguno que ya no te interese.`);
    await rows(
      tx,
      sql`insert into zaltyko.club_event_saves (user_id, event_id) values (${userId}::uuid, ${event.id}::uuid)
        on conflict (user_id, event_id) do update set cut_at=null, created_at=case when club_event_saves.cut_at is null then club_event_saves.created_at else clock_timestamp() end`
    );
    return event.id;
  });
}

/** Already gone: what she asked for is done. */
export async function forgetEvent(userId: string, eventId: string): Promise<void> {
  if (!(await areEventSavesAvailable()) || !UUID.test(eventId)) throw notFound();
  await rows(db, sql`delete from zaltyko.club_event_saves where user_id=${userId}::uuid and event_id=${eventId}::uuid`);
}

/** For a club that decides to go to one that somebody of it follows. */
export async function linkOfSaved(userId: string, eventId: string): Promise<string | null> {
  if (!(await areEventSavesAvailable())) return null;
  const [found] = await rows<{ link_token: string | null }>(
    db,
    sql`select e.link_token from zaltyko.club_event_saves s join zaltyko.club_events e on e.id=s.event_id
      where s.user_id=${userId}::uuid and s.event_id=${eventId}::uuid and s.cut_at is null`
  );
  return found?.link_token ?? null;
}

export interface SavedSummary {
  id: string;
  kind: EventKind;
  title: string;
  organiser: string;
  /** Null when she can no longer read it, and then neither its name nor how it goes: the link was changed, or its club is not checked now. */
  poster: { startsOn: string; endsOn: string; startsAt: string | null; place: string; closesOn: string } | null;
  status: EventStatus;
  over: boolean;
  taking: boolean;
  changed: boolean;
}

/** `withoutClub`: not those that this club organises or goes to, which it already has in its list. */
export async function listSaved(userId: string, withoutClub: string | null = null): Promise<SavedSummary[]> {
  if (!(await areEventSavesAvailable())) return [];
  const open = await areOpenEventsAvailable();
  const day = sql`(clock_timestamp() at time zone e.time_zone)::date`;
  // unbounded-read-ok: at most SAVES_MAX of one person.
  const found = await rows<{
    id: string; kind: EventKind; title: string; organiser: string; readable: boolean; starts_on: string; ends_on: string; starts_at: string | null;
    place: string; closes_on: string; status: EventStatus; over: boolean; taking: boolean; changed: boolean;
  }>(
    db,
    sql`select e.id::text, e.kind, e.title, ${organiserName(sql`e`, sql`o`)} as organiser, (s.cut_at is null and ${isReadable(sql`e`, open)}) as readable,
        e.starts_on::text, e.ends_on::text, to_char(e.starts_at, 'HH24:MI') as starts_at, e.place, e.closes_on::text, e.status,
        ${day} > e.ends_on as over, (e.status='open' and ${day} <= e.closes_on) as taking,
        exists (select 1 from zaltyko.club_event_changes c where c.event_id=e.id and c.created_at >= s.created_at) as changed
      from zaltyko.club_event_saves s join zaltyko.club_events e on e.id=s.event_id left join zaltyko.organizations o on o.id=e.organization_id
      where s.user_id=${userId}::uuid and ${day} <= e.ends_on + ${sql.raw(String(NAMES_DAYS))}
        and (${withoutClub}::uuid is null or (e.organization_id is distinct from ${withoutClub}::uuid
          and not exists (select 1 from zaltyko.club_event_clubs c where c.event_id=e.id and c.organization_id=${withoutClub}::uuid)))
      order by e.starts_on, e.id`
  );
  return found.map(({ readable, starts_on, ends_on, starts_at, place, closes_on, ...one }) => ({
    ...one,
    title: readable ? one.title : "",
    status: readable ? one.status : "open",
    changed: readable && one.changed,
    taking: readable && one.taking,
    poster: readable ? { startsOn: starts_on, endsOn: ends_on, startsAt: starts_at, place, closesOn: closes_on } : null,
  }));
}

export interface SavedEvent {
  id: string;
  poster: EventPoster;
  status: EventStatus;
  over: boolean;
  /** A club may still enter, and the event still has a link. */
  taking: boolean;
  /** Since she saved it. */
  changes: EventChange[];
  /** Only with the open events on. */
  open?: OpenFacts;
}

/** `null`: she does not follow it, or it is over long ago. `cut`: she did, and has to ask for the new link. */
export async function getSaved(userId: string, eventId: string): Promise<SavedEvent | { cut: true; organiser: string } | null> {
  if (!UUID.test(eventId) || !(await areEventSavesAvailable())) return null;
  const [saved] = await rows<{ cut: boolean; since: string }>(
    db,
    sql`select s.cut_at is not null as cut, s.created_at::text as since from zaltyko.club_event_saves s join zaltyko.club_events e on e.id=s.event_id
      where s.user_id=${userId}::uuid and s.event_id=${eventId}::uuid
        and (clock_timestamp() at time zone e.time_zone)::date <= e.ends_on + ${sql.raw(String(NAMES_DAYS))}`
  );
  const event = saved && (await readEvent(db, sql`e.id=${eventId}::uuid`));
  if (!saved || !event) return null;
  if (saved.cut || !event.readable) return { cut: true, organiser: event.organiser };
  const [categories, logo, changes] = await Promise.all([
    readCategories(db, event.id),
    organiserLogo(event),
    rows<EventChange>(
      db,
      sql`select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, changes from zaltyko.club_event_changes
        where event_id=${eventId}::uuid and created_at >= ${saved.since}::timestamptz order by created_at desc, id desc limit 40`
    ),
  ]);
  return { id: event.id, poster: toPoster(event, categories, logo), status: event.status, over: event.over, taking: event.taking && Boolean(event.link_token), changes, ...((await areOpenEventsAvailable()) ? { open: openFacts(event) } : {}) };
}

/** Where a club of hers has this event, for who hears of a change and does not follow it herself. */
export async function participationOf(userId: string, eventId: string): Promise<{ id: string; organizationId: string } | null> {
  if (!UUID.test(eventId) || !(await areClubEventsAvailable())) return null;
  const [found] = await rows<{ id: string; organization_id: string }>(
    db,
    sql`select c.id::text, c.organization_id::text from zaltyko.club_event_clubs c
      join zaltyko.organizations o on o.id=c.organization_id and o.status in ('trial','active') where c.event_id=${eventId}::uuid
      and c.organization_id in (select m.organization_id from zaltyko.organization_members m where m.user_id=${userId}::uuid and m.status='active'
        and m.role in ('owner','admin','manager') and m.location_scope_mode='all') order by c.created_at, c.id limit 1`
  );
  return found ? { id: found.id, organizationId: found.organization_id } : null;
}

const isInstalled = async (client: DatabaseClient) =>
  (await rows<{ installed: boolean }>(client, sql`select to_regclass('zaltyko.club_event_saves') is not null as installed`))[0]!.installed;

/**
 * The organiser changed or took away the link: whoever kept the old one stops reading the event. It looks at the table and not at what was known
 * before: if it cannot be done, the link does not change either.
 */
export async function cutSaves(tx: TransactionClient, eventId: string): Promise<void> {
  if (await isInstalled(tx)) await rows(tx, sql`update zaltyko.club_event_saves set cut_at=clock_timestamp() where event_id=${eventId}::uuid and cut_at is null`);
}

/** With the daily run: they last as long as the names. */
export async function eraseOldSaves(): Promise<void> {
  if (!(await isInstalled(db))) return;
  await rows(
    db,
    sql`delete from zaltyko.club_event_saves s using zaltyko.club_events e
      where e.id=s.event_id and (clock_timestamp() at time zone e.time_zone)::date > e.ends_on + ${sql.raw(String(NAMES_DAYS))}`
  );
}

/** Up to CLUBS_MAX clubs with a few people each, and whoever follows it. */
const TOLD_MOST = 2000;

/**
 * The bell of whoever follows it and of the direction and the office of the clubs that go, once the change is saved. It names the event and its
 * organiser, never who goes, and it never fails what was changed.
 */
export async function announceEventChange(eventId: string, what: ChangedField[] | "cancelled", by: string): Promise<void> {
  try {
    const event = await readEvent(db, sql`e.id=${eventId}::uuid`);
    if (!event) return;
    // One that they can no longer open reaches nobody who does not go.
    const saves = event.readable && (await areEventSavesAvailable());
    const people = event.readable && (await areOpenEventsAvailable());
    const cancelled = what === "cancelled";
    const words = cancelled ? [] : what.map((field) => CHANGE_WORDS[field].toLocaleLowerCase("es"));
    await announce({
      organizationId: null,
      kind: cancelled ? "event_cancelled" : "event_changed",
      title: cancelled ? `Se cancela «${event.title}»` : `Cambia «${event.title}»`,
      body: cancelled ? `Lo ha cancelado ${event.organiser}.` : `Ha cambiado: ${words.join(", ")}. Ábrelo para ver cómo queda.`,
      href: `${SAVED_EVENTS_PATH}/${eventId}`,
      event: [eventId, String(event.revision)],
      to: sql`select m.user_id from zaltyko.club_event_clubs c join zaltyko.organization_members m on m.organization_id=c.organization_id
          where c.event_id=${eventId}::uuid and c.organization_id is distinct from ${event.organization_id}::uuid and m.status='active' and m.role in ('owner','admin') and m.location_scope_mode='all'
        ${saves ? sql`union select s.user_id from zaltyko.club_event_saves s where s.event_id=${eventId}::uuid and s.cut_at is null` : sql``}
        ${people ? sql`union select p.user_id from zaltyko.club_event_people p where p.event_id=${eventId}::uuid` : sql``}`,
      except: by,
      most: TOLD_MOST,
    });
  } catch (error) {
    logger.error("club_events.notice_failed", undefined, { kind: error instanceof Error ? error.name : typeof error });
  }
}
