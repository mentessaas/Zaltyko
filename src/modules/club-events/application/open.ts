import { randomUUID } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { notSuspended } from "@/lib/authz/not-suspended";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { rows, UUID } from "@/modules/coach-account/application/coach-account";
import { findCountryOption } from "@/modules/organizations/domain/country-catalog";
import { currencyOfCountry } from "@/modules/organizations/domain/currencies";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertAmounts } from "@/modules/shared/application/assert-amounts";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import { changesOf, NAMES_DAYS, PRICE_MAX_CENTS, type EventKind, type EventPoster, type EventStatus } from "../domain/club-event";
import {
  ARCHIVE_MONTHS,
  FILES_MAX,
  PEOPLE_MAX,
  UNCHECKED_EVENTS_MAX,
  type CoachEventInput,
  type EventFile,
  type FileType,
  type Openness,
  type SeenBy,
} from "../domain/open-event";
import { announceEventChange, areEventSavesAvailable, cutSaves, saveEvent } from "./follow";
import { assertDates, newToken, tell } from "./organiser";
import {
  areOpenEventsAvailable,
  changedMeanwhile,
  conflict,
  eventByLink,
  notFound,
  openFacts,
  organiserLogo,
  organiserName,
  isReadable,
  readCategories,
  readChanges,
  readEvent,
  readFiles,
  readPeople,
  toPoster,
  type EventChange,
  type EventRow,
  type OpenFacts,
} from "./shared";

/**
 * Open events (ADR-0042): whoever is inside finds an event, goes by herself and reads its documents, and a coach opens one of her own. Every read asks
 * `mayRead`, and says the same of an event that is not there and of one that is not for her. Entries of gymnasts are not read here.
 */

const WRITES = sql`m.status='active' and m.role in ('owner','admin') and m.location_scope_mode='all'`;
const today = (event: SQL): SQL => sql`(clock_timestamp() at time zone ${event}.time_zone)::date`;
/** The poster and its documents are there for a year, and those of one that was cancelled for a month. */
const isKept = (event: SQL): SQL =>
  sql`${today(event)} <= case when ${event}.status='cancelled' then (${event}.updated_at + make_interval(days => ${NAMES_DAYS}))::date else (${event}.ends_on + make_interval(months => ${ARCHIVE_MONTHS}))::date end`;
/** With a club, a place in the team of one, or the account of a coach. A family is not, nor somebody whom Zaltyko stopped. */
const isInside = (user: SQL): SQL => sql`(${notSuspended(user)} and (exists (select 1 from zaltyko.organization_members m join zaltyko.organizations g on g.id=m.organization_id and g.status in ('trial','active')
    where m.user_id=${user} and m.status='active' and m.role in ('owner','admin','manager','coach'))
  or exists (select 1 from zaltyko.coach_accounts a where a.user_id=${user} and a.suspended_at is null)))`;

interface Reader {
  event: EventRow;
  /** Its organiser: the coach, or who runs the club that opened it. */
  runs: boolean;
  /** She goes by herself. */
  goes: boolean;
  /** Hers is one of the clubs that go. */
  clubGoes: boolean;
  saved: boolean;
}

/** Whether this person may read this event, and what it is to her. Null for both «there is none» and «not for you». */
export async function mayRead(client: DatabaseClient, userId: string | null, eventId: string, token?: string): Promise<Reader | null> {
  if (!UUID.test(eventId) || !(await areOpenEventsAvailable())) return null;
  const event = await readEvent(client, sql`e.id=${eventId}::uuid`);
  if (!event) return null;
  const user = sql`${userId}::uuid`;
  const saves = await areEventSavesAvailable();
  const [her] = await rows<{ runs: boolean; goes: boolean; club_goes: boolean; saved: boolean; inside: boolean; kept: boolean }>(
    client,
    sql`select (${notSuspended(user)} and (e.owner_user_id is not null and e.owner_user_id=${user} and not exists (select 1 from zaltyko.coach_accounts a where a.user_id=${user} and a.suspended_at is not null)
          or exists (select 1 from zaltyko.organization_members m join zaltyko.organizations g on g.id=m.organization_id and g.status in ('trial','active') where m.user_id=${user} and m.organization_id=e.organization_id and ${WRITES}))) is true as runs,
        exists (select 1 from zaltyko.club_event_people p where p.event_id=e.id and p.user_id=${user}) as goes,
        exists (select 1 from zaltyko.club_event_clubs c join zaltyko.organization_members m on m.organization_id=c.organization_id
          where c.event_id=e.id and m.user_id=${user} and m.status='active' and m.role in ('owner','admin','manager') and m.location_scope_mode='all') as club_goes,
        ${saves ? sql`exists (select 1 from zaltyko.club_event_saves s where s.event_id=e.id and s.user_id=${user} and s.cut_at is null)` : sql`false`} as saved,
        ${isInside(user)} as inside, ${isKept(sql`e`)} as kept
      from zaltyko.club_events e where e.id=${eventId}::uuid`
  );
  if (!her) return null;
  const { runs, goes, club_goes: clubGoes, saved } = her;
  const reader = { event, runs, goes, clubGoes, saved };
  if (runs) return reader;
  if (!event.readable || !her.kept) return null;
  const shown = event.seen_by === "everybody" || (event.seen_by === "inside" && her.inside);
  if (shown || goes || clubGoes || saved) return reader;
  return token && (await eventByLink(client, token))?.id === event.id ? reader : null;
}

/**
 * The documents that are only for whoever goes. Anybody can say that she goes, so in an event with clubs they are of the clubs: saying «voy» does not open them.
 */
const readsAll = ({ event, runs, goes, clubGoes }: Reader): boolean => runs || clubGoes || (goes && !event.for_clubs);

export interface OpenEventPage {
  id: string;
  revision: number;
  poster: EventPoster;
  status: EventStatus;
  over: boolean;
  taking: boolean;
  facts: OpenFacts;
  runs: boolean;
  goes: boolean;
  saved: boolean;
  /** Null for whoever does not run it. */
  organiser: { seenBy: SeenBy; linkToken: string | null; people: { name: string }[]; hidden: boolean; byCoach: boolean; organizationId: string | null } | null;
  /** People can still sign up, and there is a place. */
  placesLeft: boolean;
  changes: EventChange[];
  files: EventFile[];
  /** Search engines may keep this page. */
  indexed: boolean;
}

const countPeople = async (client: DatabaseClient, eventId: string) =>
  (await rows<{ people: number }>(client, sql`select count(*)::int as people from zaltyko.club_event_people where event_id=${eventId}::uuid`))[0]!.people;
const mostPeople = (event: EventRow) => Math.min(PEOPLE_MAX, event.for_clubs ? PEOPLE_MAX : (event.places ?? PEOPLE_MAX));

export async function getOpenEvent(userId: string | null, eventId: string): Promise<OpenEventPage | null> {
  const reader = await mayRead(db, userId, eventId);
  if (!reader) return null;
  const { event, runs, goes, clubGoes, saved } = reader;
  const [categories, logo, changes, found, people, names] = await Promise.all([
    readCategories(db, event.id),
    organiserLogo(event),
    readChanges(db, event.id, null),
    readFiles(db, event.id, readsAll(reader)),
    countPeople(db, event.id),
    runs && event.shows_names ? readPeople(db, event.id) : [],
  ]);
  return {
    id: event.id,
    revision: event.revision,
    poster: toPoster(event, categories, logo),
    status: event.status,
    over: event.over,
    taking: event.taking,
    facts: openFacts(event),
    runs,
    goes,
    saved,
    organiser: runs
      ? {
          seenBy: event.seen_by,
          linkToken: event.status !== "cancelled" && !event.over ? event.link_token : null,
          people: names,
          hidden: event.hidden,
          byCoach: event.organization_id === null,
          organizationId: event.organization_id,
        }
      : null,
    placesLeft: people < mostPeople(event),
    // What changed is for whoever had read it before: a stranger reads how it is now.
    changes: runs || goes || clubGoes || saved ? changes : [],
    files: found,
    indexed: event.seen_by === "everybody" && event.readable && !event.over && event.status !== "cancelled" && (event.checked || event.reviewed),
  };
}

export interface OpenSummary {
  id: string;
  kind: EventKind;
  title: string;
  organiser: string;
  startsOn: string;
  endsOn: string;
  startsAt: string | null;
  place: string;
  status: EventStatus;
  over: boolean;
}

const summary = (open: boolean) => sql`select e.id::text, e.kind, e.title, ${organiserName(sql`e`, sql`o`)} as organiser, e.starts_on::text as "startsOn", e.ends_on::text as "endsOn",
    to_char(e.starts_at, 'HH24:MI') as "startsAt", e.place, e.status, ${today(sql`e`)} > e.ends_on as over
  from zaltyko.club_events e left join zaltyko.organizations o on o.id=e.organization_id where ${isReadable(sql`e`, open)}`;

/** What others show to whoever is inside, from the nearest. `withoutClub`: not those that it organises or goes to. */
export async function listShown(userId: string, withoutClub: string | null = null): Promise<OpenSummary[]> {
  if (!(await areOpenEventsAvailable())) return [];
  const user = sql`${userId}::uuid`;
  return rows<OpenSummary>(
    db,
    sql`${summary(true)} and e.status='open' and ${today(sql`e`)} <= e.closes_on
        and (e.seen_by='everybody' or (e.seen_by='inside' and ${isInside(user)}))
        and e.owner_user_id is distinct from ${user} and not exists (select 1 from zaltyko.club_event_people p where p.event_id=e.id and p.user_id=${user})
        and (${withoutClub}::uuid is null or (e.organization_id is distinct from ${withoutClub}::uuid
          and not exists (select 1 from zaltyko.club_event_clubs c where c.event_id=e.id and c.organization_id=${withoutClub}::uuid)))
      order by e.starts_on, e.id limit 60`
  );
}

/** The ones that she goes to by herself, and the ones that she opened as a coach. */
export async function listMine(userId: string): Promise<{ going: OpenSummary[]; own: OpenSummary[] }> {
  if (!(await areOpenEventsAvailable())) return { going: [], own: [] };
  const [going, own] = await Promise.all([
    rows<OpenSummary>(
      db,
      sql`${summary(true)} and ${isKept(sql`e`)} and exists (select 1 from zaltyko.club_event_people p where p.event_id=e.id and p.user_id=${userId}::uuid) order by e.starts_on desc, e.id limit 200`
    ),
    rows<OpenSummary>(
      db,
      sql`select * from (${summary(true)} or e.hidden_at is not null) mine where mine.id in (select id::text from zaltyko.club_events where owner_user_id=${userId}::uuid) order by "startsOn" desc, id limit 200`
    ),
  ]);
  return { going, own };
}

/** Whoever may open one by herself: with the account of a coach that is not stopped. */
export async function coachWho(userId: string, client: DatabaseClient = db): Promise<{ name: string; timeZone: string; currency: string } | null> {
  if (!(await areOpenEventsAvailable())) return null;
  const [coach] = await rows<{ display_name: string; country_code: string }>(
    client,
    sql`select display_name, upper(country_code) as country_code from zaltyko.coach_accounts where user_id=${userId}::uuid and suspended_at is null and ${notSuspended(sql`${userId}::uuid`)}`
  );
  if (!coach) return null;
  // Of its country: the first of its time zones, which is the one of its capital in the catalogue.
  return { name: coach.display_name, timeZone: findCountryOption(coach.country_code)?.timezones[0] ?? "Europe/Madrid", currency: currencyOfCountry(coach.country_code) ?? "EUR" };
}

export async function createCoachEvent(userId: string, input: CoachEventInput & { clientRequestId: string }): Promise<string> {
  return db.transaction(async (tx) => {
    await rows(tx, sql`select pg_advisory_xact_lock(hashtextextended(${`coach-events:${userId}`}, 0))`);
    const coach = await coachWho(userId, tx);
    if (!coach) throw notFound();
    const [again] = await rows<{ id: string }>(tx, sql`select id::text from zaltyko.club_events where owner_user_id=${userId}::uuid and client_request_id=${input.clientRequestId}::uuid`);
    if (again) return again.id;
    const [{ alive }] = await rows<{ alive: number }>(
      tx,
      sql`select count(*)::int as alive from zaltyko.club_events e where e.owner_user_id=${userId}::uuid and e.status<>'cancelled' and ${today(sql`e`)} <= e.ends_on`
    );
    if (alive >= UNCHECKED_EVENTS_MAX) throw conflict("CAPACITY_FULL", `Puedes tener ${UNCHECKED_EVENTS_MAX} eventos por delante. Cancela alguno antes de crear otro.`);
    assertAmounts(coach.currency, PRICE_MAX_CENTS, input.priceCents, null);
    await assertDates(tx, { ...input, closesOn: input.startsOn }, coach.timeZone);
    const [created] = await rows<{ id: string }>(
      tx,
      sql`insert into zaltyko.club_events (owner_user_id, owner_name, kind, title, starts_on, ends_on, starts_at, time_zone, place, closes_on, price_cents, currency, places, details, contact,
          link_token, client_request_id, seen_by, for_clubs, for_people)
        values (${userId}::uuid, ${coach.name}, ${input.kind}, ${input.title}, ${input.startsOn}::date, ${input.endsOn}::date, ${input.startsAt}::time, ${coach.timeZone}, ${input.place},
          ${input.startsOn}::date, ${input.priceCents}, ${coach.currency}, ${input.places}, ${input.details}, ${input.contact}, ${newToken()}, ${input.clientRequestId}::uuid, ${input.seenBy}, false, true)
        returning id::text`
    );
    return created!.id;
  });
}

/** Its organiser, with the event locked and read again. */
async function lockRun(tx: TransactionClient, userId: string, eventId: string): Promise<EventRow> {
  if (!UUID.test(eventId)) throw notFound();
  await rows(tx, sql`select 1 from zaltyko.club_events where id=${eventId}::uuid for update`);
  const reader = await mayRead(tx, userId, eventId);
  if (!reader?.runs) throw notFound();
  return reader.event;
}
const isAlive = (event: EventRow) => {
  if (event.status === "cancelled") throw conflict("INVALID_STATE_TRANSITION", "Este evento está cancelado.");
  if (event.over) throw conflict("INVALID_STATE_TRANSITION", "Este evento ya ha pasado.");
};

const audit = async (tx: TransactionClient, event: EventRow, userId: string, action: string, metadata: Record<string, unknown> = {}) => {
  // The log is of a club: a coach by herself has none.
  if (!event.organization_id) return;
  await appendAuditEntry(tx, {
    organizationId: event.organization_id,
    locationId: null,
    actorUserId: userId,
    action,
    targetType: "club_event",
    targetId: event.id,
    idempotencyKey: `${action}:${randomUUID()}`,
    metadata,
  });
};

export async function updateCoachEvent(userId: string, eventId: string, input: CoachEventInput & { revision: number }): Promise<void> {
  const changes = await db.transaction(async (tx) => {
    const event = await lockRun(tx, userId, eventId);
    if (event.organization_id) throw notFound();
    isAlive(event);
    if (event.revision !== input.revision) throw changedMeanwhile();
    assertAmounts(event.currency, PRICE_MAX_CENTS, input.priceCents, null);
    if (input.startsOn !== event.starts_on || input.endsOn !== event.ends_on) {
      const [{ time_zone: timeZone, created }] = await rows<{ time_zone: string; created: string }>(
        tx,
        sql`select time_zone, (created_at at time zone time_zone)::date::text as created from zaltyko.club_events where id=${eventId}::uuid`
      );
      const startsOn = input.startsOn === event.starts_on ? input.endsOn : input.startsOn;
      await assertDates(tx, { startsOn, endsOn: input.endsOn, closesOn: startsOn }, timeZone, created);
    }
    if (input.places && input.places < (await countPeople(tx, eventId))) throw conflict("CAPACITY_FULL", "Ya va más gente. Pon más plazas.");
    await rows(
      tx,
      sql`update zaltyko.club_events set kind=${input.kind}, title=${input.title}, starts_on=${input.startsOn}::date, ends_on=${input.endsOn}::date, starts_at=${input.startsAt}::time,
          place=${input.place}, closes_on=${input.startsOn}::date, price_cents=${input.priceCents}, places=${input.places}, details=${input.details}, contact=${input.contact},
          seen_by=${input.seenBy}, reviewed_at=null, revision=revision+1, updated_at=clock_timestamp() where id=${eventId}::uuid`
    );
    if (input.seenBy === "link" && event.seen_by !== "link") await cutSaves(tx, eventId);
    const now = { title: event.title, startsOn: event.starts_on, endsOn: event.ends_on, startsAt: event.starts_at, place: event.place, priceCents: event.price_cents, teamPriceCents: null, closesOn: null };
    const told = changesOf(now, { ...input, teamPriceCents: null, closesOn: null });
    await tell(tx, event, told);
    return told;
  });
  if (changes.length) await announceEventChange(eventId, changes.map(({ field }) => field), userId);
}

/** The one of a club is cancelled from its own page, with what it does to the names. */
export async function cancelCoachEvent(userId: string, eventId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockRun(tx, userId, eventId);
    if (event.organization_id) throw notFound();
    isAlive(event);
    await rows(tx, sql`update zaltyko.club_events set status='cancelled', link_token=null, revision=revision+1, updated_at=clock_timestamp() where id=${eventId}::uuid`);
    await tell(tx, event, [{ field: "status", before: event.status, after: "cancelled" }]);
  });
  await announceEventChange(eventId, "cancelled", userId);
}

/** Who sees the event of a club and who may go. Going back to «only the link» also takes it from whoever kept it without having the link. */
export async function setOpenness(userId: string, eventId: string, next: Openness): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockRun(tx, userId, eventId);
    if (!event.organization_id) throw notFound();
    isAlive(event);
    if (!next.forClubs) {
      const [clubs] = await rows(tx, sql`select 1 from zaltyko.club_event_clubs where event_id=${eventId}::uuid limit 1`);
      if (clubs) throw conflict("INVALID_RELATION", "Ya va algún club con sus gimnastas: no se puede quitar.");
    }
    if (!next.forPeople && (await countPeople(tx, eventId))) throw conflict("INVALID_RELATION", "Ya se ha apuntado gente por su cuenta: no se puede quitar.");
    await rows(tx, sql`update zaltyko.club_events set seen_by=${next.seenBy}, for_clubs=${next.forClubs}, for_people=${next.forPeople}, updated_at=clock_timestamp() where id=${eventId}::uuid`);
    if (next.seenBy === "link" && event.seen_by !== "link") await cutSaves(tx, eventId);
    await audit(tx, event, userId, "club_event.openness", next);
  });
}

export async function keepOpen(userId: string, eventId: string, token?: string): Promise<void> {
  await assertGoesOn(userId);
  await saveEvent(userId, async (tx) => {
    const reader = await mayRead(tx, userId, eventId, token);
    return reader && !reader.event.over && reader.event.status !== "cancelled" ? reader.event : null;
  });
}

/** A session goes on after Zaltyko stops somebody: nothing is written for her. */
async function assertGoesOn(userId: string): Promise<void> {
  const [{ stopped }] = await rows<{ stopped: boolean }>(db, sql`select not ${notSuspended(sql`${userId}::uuid`)} as stopped`);
  if (stopped) throw new OperationalError("FORBIDDEN", "Tu cuenta está parada. Escríbenos a hola@zaltyko.com.", 403);
}

export async function goToEvent(userId: string, eventId: string, name: string, token?: string): Promise<void> {
  await assertGoesOn(userId);
  await db.transaction(async (tx) => {
    if (!UUID.test(eventId) || !(await areOpenEventsAvailable())) throw notFound();
    // One at a time: the places are counted.
    await rows(tx, sql`select 1 from zaltyko.club_events where id=${eventId}::uuid for update`);
    const reader = await mayRead(tx, userId, eventId, token);
    if (!reader) throw notFound();
    const { event, goes, runs } = reader;
    isAlive(event);
    if (runs) throw conflict("INVALID_RELATION", "Lo organizas tú.");
    if (!event.for_people) throw conflict("INVALID_STATE_TRANSITION", "A este evento van clubes. Habla con el tuyo.");
    if (!goes) {
      if (!event.taking) throw conflict("INVALID_STATE_TRANSITION", "Ya no se puede apuntar nadie a este evento.");
      if ((await countPeople(tx, eventId)) >= mostPeople(event)) throw conflict("CAPACITY_FULL", "No quedan plazas. Guárdalo por si alguien se da de baja.");
    }
    await rows(tx, sql`insert into zaltyko.club_event_people (event_id, user_id, name) values (${eventId}::uuid, ${userId}::uuid, ${name}) on conflict (event_id, user_id) do update set name=excluded.name`);
  });
}

/** Already out: what she asked for is done. */
export async function leaveEvent(userId: string, eventId: string): Promise<void> {
  if (!UUID.test(eventId) || !(await areOpenEventsAvailable())) throw notFound();
  await rows(db, sql`delete from zaltyko.club_event_people where event_id=${eventId}::uuid and user_id=${userId}::uuid`);
}

/** The row first: without it the file is on nobody's page. */
export async function addFile(userId: string, eventId: string, file: { name: string; type: FileType; bytes: Uint8Array; onlyGoing: boolean }): Promise<string> {
  const { eventFilePath, putEventFile, removeEventFiles } = await import("../infrastructure/event-file-storage");
  let put: string | null = null;
  const adding = db.transaction(async (tx) => {
    const event = await lockRun(tx, userId, eventId);
    if (event.status === "cancelled") throw conflict("INVALID_STATE_TRANSITION", "Este evento está cancelado.");
    if (event.over) throw conflict("INVALID_STATE_TRANSITION", "Este evento ya ha pasado.");
    const [{ many }] = await rows<{ many: number }>(tx, sql`select count(*)::int as many from zaltyko.club_event_files where event_id=${eventId}::uuid`);
    if (many >= FILES_MAX) throw conflict("CAPACITY_FULL", `Caben ${FILES_MAX} documentos. Quita alguno.`);
    const [added] = await rows<{ id: string }>(
      tx,
      sql`insert into zaltyko.club_event_files (event_id, name, content_type, bytes, only_going)
        values (${eventId}::uuid, ${file.name}, ${file.type}, ${file.bytes.byteLength}, ${file.onlyGoing}) returning id::text`
    );
    put = eventFilePath(eventId, added!.id, file.type);
    await putEventFile(eventId, added!.id, file.type, file.bytes);
    // Something that nobody has looked at.
    await rows(tx, sql`update zaltyko.club_events set reviewed_at=null where id=${eventId}::uuid`);
    await audit(tx, event, userId, "club_event.file_added", { type: file.type, onlyGoing: file.onlyGoing });
    return added!.id;
  });
  // Its row was not written: the file goes too.
  return adding.catch(async (error: unknown) => {
    if (put) await removeEventFiles([put]).catch(() => undefined);
    throw error;
  });
}

export async function removeFile(userId: string, eventId: string, fileId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockRun(tx, userId, eventId);
    const gone = UUID.test(fileId) ? await rows(tx, sql`delete from zaltyko.club_event_files where id=${fileId}::uuid and event_id=${eventId}::uuid returning 1`) : [];
    if (gone.length) await audit(tx, event, userId, "club_event.file_removed");
  });
  await emptyTrash();
}

/** A link of a minute for whoever may read this document; null, there is none for her. */
export async function fileLink(userId: string | null, fileId: string, token?: string): Promise<string | null> {
  if (!UUID.test(fileId) || !(await areOpenEventsAvailable())) return null;
  const [file] = await rows<{ event_id: string; name: string; content_type: FileType; only_going: boolean }>(
    db,
    sql`select event_id::text, name, content_type, only_going from zaltyko.club_event_files where id=${fileId}::uuid`
  );
  const reader = file && (await mayRead(db, userId, file.event_id, token));
  if (!file || !reader || (file.only_going && !readsAll(reader))) return null;
  const { eventFileLink } = await import("../infrastructure/event-file-storage");
  return eventFileLink(file.event_id, fileId, file.content_type, file.name);
}

/** The documents that go with the link: whoever has it reads them before keeping the event. */
export async function listFilesFor(userId: string | null, eventId: string, token?: string): Promise<EventFile[]> {
  const reader = await mayRead(db, userId, eventId, token);
  return reader ? readFiles(db, eventId, readsAll(reader)) : [];
}

/** Files whose row is gone. One that cannot be deleted now stays for the next time. */
export async function emptyTrash(): Promise<number> {
  const [{ installed }] = await rows<{ installed: boolean }>(db, sql`select to_regclass('zaltyko.club_event_trash') is not null as installed`);
  if (!installed) return 0;
  const waiting = await rows<{ path: string }>(db, sql`select path from zaltyko.club_event_trash order by created_at limit 200`);
  if (!waiting.length) return 0;
  const { removeEventFiles } = await import("../infrastructure/event-file-storage");
  const paths = waiting.map(({ path }) => path);
  await removeEventFiles(paths);
  await rows(db, sql`delete from zaltyko.club_event_trash where path in (${sql.join(paths.map((path) => sql`${path}`), sql`,`)})`);
  return paths.length;
}

/** With the daily run, looking at the tables and not at the switch: the names of people at thirty days, the documents at a year, the event of a coach with them. */
export async function eraseOldOpenEvents(): Promise<{ people: number; files: number }> {
  const [{ installed }] = await rows<{ installed: boolean }>(db, sql`select to_regclass('zaltyko.club_event_people') is not null as installed`);
  if (!installed) return { people: 0, files: 0 };
  const people = await rows(
    db,
    sql`delete from zaltyko.club_event_people p using zaltyko.club_events e where e.id=p.event_id
      and (${today(sql`e`)} > e.ends_on + ${sql.raw(String(NAMES_DAYS))} or (e.status='cancelled' and e.updated_at < clock_timestamp() - make_interval(days => ${NAMES_DAYS}))) returning 1`
  );
  await rows(db, sql`delete from zaltyko.club_event_files f using zaltyko.club_events e where e.id=f.event_id and not ${isKept(sql`e`)}`);
  await rows(db, sql`delete from zaltyko.club_events e where e.owner_user_id is not null and not ${isKept(sql`e`)}`);
  return { people: people.length, files: await emptyTrash() };
}

export interface ShownForReview extends OpenSummary {
  seenBy: SeenBy;
  checked: boolean;
  hidden: boolean;
  reviewed: boolean;
  /** Its club, to check it; null, a coach. */
  organizationId: string | null;
}

/** For Zaltyko: what others find without being given the link, and what was taken away. */
export async function listForReview(): Promise<ShownForReview[]> {
  if (!(await areOpenEventsAvailable())) return [];
  return rows<ShownForReview>(
    db,
    sql`select e.id::text, e.kind, e.title, ${organiserName(sql`e`, sql`o`)} as organiser, e.starts_on::text as "startsOn", e.ends_on::text as "endsOn", to_char(e.starts_at, 'HH24:MI') as "startsAt",
        e.place, e.status, false as over, e.seen_by as "seenBy", e.hidden_at is not null as hidden, e.reviewed_at is not null as reviewed, e.organization_id::text as "organizationId",
        exists (select 1 from zaltyko.club_checks k where k.organization_id=e.organization_id and k.checked_name=o.name) as checked
      from zaltyko.club_events e left join zaltyko.organizations o on o.id=e.organization_id
      where e.status<>'cancelled' and (e.seen_by<>'link' or e.hidden_at is not null) and ${today(sql`e`)} <= e.ends_on order by (e.reviewed_at is null) desc, e.created_at desc limit 200`
  );
}

export async function reviewEvent(eventId: string, action: "hide" | "show" | "fine"): Promise<void> {
  if (!UUID.test(eventId) || !(await areOpenEventsAvailable())) throw notFound();
  const done = await rows(
    db,
    sql`update zaltyko.club_events set hidden_at=${action === "hide" ? sql`clock_timestamp()` : sql`null`}, reviewed_at=${action === "hide" ? sql`null` : sql`clock_timestamp()`}
      where id=${eventId}::uuid returning 1`
  );
  if (!done.length) throw new OperationalError("NOT_FOUND", "No encontramos ese evento.", 404);
}
