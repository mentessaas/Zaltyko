import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { notSuspended } from "@/lib/authz/not-suspended";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { areTablesExact, rows } from "@/modules/coach-account/application/coach-account";
import { COUNTRY_OPTIONS } from "@/modules/organizations/domain/country-catalog";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError, type OperationalErrorCode } from "@/modules/shared/domain/operational-error";

import {
  EVENT_WRITERS,
  isClubEventsFlagOn,
  NAMES_DAYS,
  type ChangedField,
  type EventCategory,
  type EventKind,
  type EventPoster,
  type EventStatus,
} from "../domain/club-event";
import type { EventDiscipline } from "../domain/competition";
import { isOpenEventsFlagOn, type EventFile, type FileType, type SeenBy } from "../domain/open-event";

/**
 * What both sides of an event between clubs share (ADR-0038). It needs the flag, the candidate
 * docs/deployment/candidates/20261228180000_club_events_candidate.sql and `club_checks`; without them there are no events.
 *
 * `organization_id` is the club that organises in the event, its categories and its changes, and the club that JOINED in
 * the participations and the entries. Nothing here reads entries: each side has its own file.
 */
export const CLUB_EVENTS_TABLES = {
  club_checks: ["checked_at", "checked_name", "organization_id"],
  club_event_categories: ["born_from", "born_to", "event_id", "groups", "id", "name", "organization_id", "pass_of", "passes_at", "passes_on", "places", "position", "programme", "ranked"],
  club_event_changes: ["changes", "created_at", "event_id", "id", "organization_id"],
  club_event_clubs: [
    "confirmed_at",
    "confirmed_by_member_id",
    "confirmed_organiser",
    "confirmed_version",
    "created_at",
    "event_id",
    "id",
    "judge",
    "organization_id",
    "paid_at",
  ],
  club_event_entries: [
    "athlete_id",
    "birth_year",
    "category_id",
    "coach_name",
    "created_at",
    "event_club_id",
    "event_id",
    "family_name",
    "given_name",
    "id",
    "organization_id",
    "pass_order",
    "revision",
    "status",
    "team",
    "updated_at",
  ],
  club_event_scores: ["created_at", "entry_id", "event_id", "line", "organization_id", "score", "updated_at"],
  club_events: [
    "asks_judge",
    "client_request_id",
    "closes_on",
    "club_places",
    "contact",
    "created_at",
    "currency",
    "details",
    "discipline",
    "ends_on",
    "id",
    "kind",
    "link_token",
    "names_erased_at",
    "order_published_at",
    "organization_id",
    "place",
    "places",
    "price_cents",
    "results_published_at",
    "revision",
    "starts_at",
    "starts_on",
    "status",
    "team_counts",
    "team_price_cents",
    "time_zone",
    "title",
    "updated_at",
  ],
} as const;

/** What 20261231200000_open_events_candidate.sql adds (ADR-0042). */
export const OPEN_EVENTS_COLUMNS = ["files_erased_at", "for_clubs", "for_people", "hidden_at", "owner_name", "owner_user_id", "reviewed_at", "seen_by"] as const;
export const OPEN_EVENTS_TABLES = {
  club_events: [...CLUB_EVENTS_TABLES.club_events, ...OPEN_EVENTS_COLUMNS].sort(),
  club_event_files: ["bytes", "content_type", "created_at", "event_id", "id", "name", "only_going"],
  club_event_people: ["created_at", "event_id", "name", "user_id"],
  club_event_trash: ["created_at", "path"],
} as const;

/** With and without the columns of the open events: the code is published before them. */
export const isClubEventsStorageAvailable = async (client: DatabaseClient = db): Promise<boolean> =>
  (await areTablesExact(client, CLUB_EVENTS_TABLES)) || (await areTablesExact(client, { ...CLUB_EVENTS_TABLES, club_events: OPEN_EVENTS_TABLES.club_events }));

let known: { available: boolean; until: number } | null = null;
let knownOpen: { available: boolean; until: number } | null = null;

/** Off, or without its SQL, an event is what it was: of a checked club, and only with its link. */
export async function areOpenEventsAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isOpenEventsFlagOn() || !(await areClubEventsAvailable())) return false;
  if (knownOpen && knownOpen.until > Date.now()) return knownOpen.available;
  try {
    knownOpen = { available: await areTablesExact(db, OPEN_EVENTS_TABLES), until: Date.now() + ttlMs };
    return knownOpen.available;
  } catch (error) {
    logger.error("open_events.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

/** For the timetable and the pages: not knowing means that there are no events. */
export async function areClubEventsAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isClubEventsFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await isClubEventsStorageAvailable(), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("club_events.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

/** The same answer for what is off, what does not exist and what belongs to somebody else. */
export const notFound = () => new OperationalError("NOT_FOUND", "No encontramos ese evento.", 404);
export const conflict = (code: OperationalErrorCode, words: string) => new OperationalError(code, words, 409);
export const changedMeanwhile = () => conflict("VERSION_CONFLICT", "Ha cambiado mientras lo mirabas. Recarga la página y vuelve a mirarlo.");

export interface EventActor {
  userId: string;
  organizationId: string;
  memberId: string;
  clubName: string;
  mayWrite: boolean;
}

/**
 * Who is asking, in a club that is open and with access to every site of it: an event sees gymnasts of all of them.
 * The coordination reads; the direction and the office do the rest.
 */
export async function resolveEventActor(input: { userId: string; organizationId: string; write?: boolean }): Promise<EventActor> {
  if (!(await areClubEventsAvailable())) throw notFound();
  const scope = await resolveOwnerScope({ userId: input.userId, organizationId: input.organizationId });
  const [club] = await rows<{ open: boolean }>(
    db,
    sql`select status in ('trial','active') as open from zaltyko.organizations where id=${scope.organization.id}::uuid`
  );
  if (!club?.open || scope.member.locationScopeMode !== "all") {
    throw new OperationalError("FORBIDDEN", "Los eventos los lleva quien ve todas las sedes del club.", 403);
  }
  const mayWrite = EVENT_WRITERS.has(scope.member.role);
  if (input.write && !mayWrite) {
    throw new OperationalError("FORBIDDEN", "Solo la dirección y la administración del club pueden hacer esto.", 403);
  }
  return {
    userId: input.userId,
    organizationId: scope.organization.id,
    memberId: scope.member.id,
    clubName: scope.organization.name,
    mayWrite,
  };
}

/**
 * First lock of every command: her own club, never the other one. Closing the club waits, or is waited for. `alone`, nobody else of the club
 * does the same meanwhile: what counts how many there are needs it.
 */
export async function lockOwnClub(tx: TransactionClient, organizationId: string, alone = false): Promise<{ name: string; timeZone: string; currency: string }> {
  const [club] = await rows<{ name: string; time_zone: string; currency: string }>(
    tx,
    sql`select name, default_timezone as time_zone, default_currency as currency from zaltyko.organizations
      where id=${organizationId}::uuid and status in ('trial','active') for ${sql.raw(alone ? "no key update" : "share")}`
  );
  if (!club) throw notFound();
  return { name: club.name, timeZone: club.time_zone, currency: club.currency };
}

/** Zaltyko has looked at who is behind this club, under the name it has today. */
export const isChecked = (organizationId: SQL): SQL => sql`exists (select 1 from zaltyko.club_checks k
  join zaltyko.organizations o on o.id=k.organization_id and o.name=k.checked_name and o.status in ('trial','active')
  where k.organization_id=${organizationId})`;
/** Zaltyko has not taken the check away. With another name it keeps what it has, and nothing new arrives. */
const keepsCheck = (organizationId: SQL): SQL => sql`exists (select 1 from zaltyko.club_checks k where k.organization_id=${organizationId})`;

const today = (event: SQL): SQL => sql`(clock_timestamp() at time zone ${event}.time_zone)::date`;

/** Names are shown until thirty days after, also if the run that empties them has failed. */
export const showsNames = (event: SQL): SQL =>
  sql`(${event}.status<>'cancelled' and ${event}.names_erased_at is null and ${today(event)} <= ${event}.ends_on + ${sql.raw(String(NAMES_DAYS))})`;
/** Without the check, or taken away by Zaltyko, only while there is nobody but its own gymnasts. */
export const organiserShowsNames = (event: SQL): SQL => sql`(${showsNames(event)} and ((${keepsCheck(sql`${event}.organization_id`)} and ${later(event, "hidden_at")} is null)
  or not exists (select 1 from zaltyko.club_event_clubs c where c.event_id=${event}.id and c.organization_id<>${event}.organization_id)))`;

/** A column that may not be there yet: null without it. */
const later = (event: SQL, column: (typeof OPEN_EVENTS_COLUMNS)[number]): SQL => sql`(to_jsonb(${event})->>${sql.raw(`'${column}'`)})`;
export const organiserName = (event: SQL, club: SQL): SQL => sql`coalesce(${club}.name, ${later(event, "owner_name")})`;
/** Whoever may read it, may: its club is open and Zaltyko has not taken it away. Before the open events, a checked club. */
export const isReadable = (event: SQL, open: boolean): SQL =>
  // What was taken away stays away with the switch off too.
  open
    ? sql`(${later(event, "hidden_at")} is null and ((${event}.organization_id is null and ${coachGoesOn(event)}) or exists (select 1 from zaltyko.organizations o where o.id=${event}.organization_id and o.status in ('trial','active'))))`
    : sql`(${later(event, "hidden_at")} is null and ${isChecked(sql`${event}.organization_id`)})`;
/** Nobody has stopped the coach who opened it. */
const coachGoesOn = (event: SQL): SQL => {
  const owner = sql`${later(event, "owner_user_id")}::uuid`;
  return sql`(${notSuspended(owner)} and not exists (select 1 from zaltyko.coach_accounts a where a.user_id=${owner} and a.suspended_at is not null))`;
};

export interface EventRow {
  id: string;
  /** Null, it is of a coach by herself. */
  organization_id: string | null;
  owner_user_id: string | null;
  organiser: string;
  organiser_country: string | null;
  checked: boolean;
  /** Somebody else may read it, by the way that its organiser chose. */
  readable: boolean;
  seen_by: SeenBy;
  for_clubs: boolean;
  for_people: boolean;
  hidden: boolean;
  /** Somebody at Zaltyko has looked at it. */
  reviewed: boolean;
  kind: EventKind;
  discipline: EventDiscipline | null;
  title: string;
  starts_on: string;
  ends_on: string;
  starts_at: string | null;
  place: string;
  closes_on: string;
  price_cents: number | null;
  team_price_cents: number | null;
  team_counts: number;
  currency: string;
  places: number | null;
  club_places: number | null;
  asks_judge: boolean;
  details: string | null;
  contact: string | null;
  status: EventStatus;
  link_token: string | null;
  revision: number;
  order_published: boolean;
  results_published: boolean;
  /** The day after its last one has begun. */
  over: boolean;
  /** A club may still send. */
  taking: boolean;
  shows_names: boolean;
  organiser_shows_names: boolean;
}

/** One event as it is now. Inside a command it is read again after the lock, so what it says is what will be written. */
export async function readEvent(client: DatabaseClient, where: SQL): Promise<EventRow | null> {
  const open = await areOpenEventsAvailable();
  const [event] = await rows<EventRow>(
    client,
    sql`select e.id::text, e.organization_id::text, ${later(sql`e`, "owner_user_id")} as owner_user_id, ${organiserName(sql`e`, sql`o`)} as organiser,
        upper(o.country_code) as organiser_country, ${isChecked(sql`e.organization_id`)} as checked, ${isReadable(sql`e`, open)} as readable,
        ${open ? sql`coalesce(${later(sql`e`, "seen_by")}, 'link')` : sql`'link'`} as seen_by, coalesce(${later(sql`e`, "for_clubs")}::boolean, true) as for_clubs,
        ${open ? sql`coalesce(${later(sql`e`, "for_people")}::boolean, false)` : sql`false`} as for_people,
        ${later(sql`e`, "hidden_at")} is not null as hidden, ${later(sql`e`, "reviewed_at")} is not null as reviewed,
        e.kind, e.discipline, e.title, e.starts_on::text, e.ends_on::text, to_char(e.starts_at, 'HH24:MI') as starts_at, e.place, e.closes_on::text,
        e.price_cents, e.team_price_cents, e.team_counts, e.currency, e.places, e.club_places, e.asks_judge, e.details, e.contact, e.status, e.link_token, e.revision,
        e.order_published_at is not null as order_published, e.results_published_at is not null as results_published,
        ${today(sql`e`)} > e.ends_on as over,
        (e.status='open' and ${today(sql`e`)} <= e.closes_on) as taking,
        ${showsNames(sql`e`)} as shows_names, ${organiserShowsNames(sql`e`)} as organiser_shows_names
      from zaltyko.club_events e left join zaltyko.organizations o on o.id=e.organization_id
      where ${where}`
  );
  return event ?? null;
}

/** A link that works: 43 letters, an event that goes on, and nobody has said that it may not be read. */
export async function eventByLink(client: DatabaseClient, token: string): Promise<EventRow | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const event = await readEvent(client, sql`e.link_token=${token}`);
  return event && event.status !== "cancelled" && !event.over && event.readable ? event : null;
}

export async function readCategories(client: DatabaseClient, eventId: string): Promise<EventCategory[]> {
  // unbounded-read-ok: at most CATEGORIES_MAX in an event.
  const found = await rows<{
    id: string;
    name: string;
    born_from: number | null;
    born_to: number | null;
    places: number | null;
    programme: string[];
    ranked: boolean;
    groups: number;
    pass_of: number | null;
    passes_on: string | null;
    passes_at: string | null;
  }>(
    client,
    sql`select id::text, name, born_from, born_to, places, to_jsonb(programme) as programme, ranked, groups, pass_of, passes_on::text, to_char(passes_at, 'HH24:MI') as passes_at from zaltyko.club_event_categories where event_id=${eventId}::uuid order by position, name`
  );
  return found.map((one) => ({
    id: one.id,
    name: one.name,
    bornFrom: one.born_from,
    bornTo: one.born_to,
    places: one.places,
    programme: one.programme,
    ranked: one.ranked,
    groups: one.groups,
    passOf: one.pass_of,
    passesOn: one.passes_on,
    passesAt: one.passes_at,
  }));
}

/** The hours of each category are part of the order: whoever has the link does not read them before it is published. */
/** The European Economic Area: names may be sent there with the same law (contrato-datos, 13). */
const SAME_LAW = new Set("AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" "));
/** From here to there the club has to look first at whether it may send them. Not knowing where the other is counts too. */
export const leavesItsLaw = (from: string | null, to: string | null): boolean => from !== null && SAME_LAW.has(from) && !(to !== null && SAME_LAW.has(to));

export const toPoster = (event: EventRow, categories: EventCategory[], logoUrl: string | null): EventPoster => ({
  kind: event.kind,
  discipline: event.discipline,
  title: event.title,
  organiser: event.organiser,
  organiserCountry: COUNTRY_OPTIONS.find(({ code }) => code === event.organiser_country)?.name ?? null,
  logoUrl,
  startsOn: event.starts_on,
  endsOn: event.ends_on,
  startsAt: event.starts_at,
  place: event.place,
  closesOn: event.closes_on,
  priceCents: event.price_cents,
  teamPriceCents: event.team_price_cents,
  currency: event.currency,
  places: event.places,
  clubPlaces: event.club_places,
  asksJudge: event.asks_judge,
  details: event.details,
  contact: event.contact,
  categories: event.order_published ? categories : categories.map((one) => ({ ...one, groups: 1, passOf: null, passesOn: null, passesAt: null })),
});

/** What an open event says besides its poster. */
export interface OpenFacts {
  forClubs: boolean;
  forPeople: boolean;
  /** Its club is one that Zaltyko has checked. False for a coach: there is nobody to check yet. */
  checked: boolean;
  byCoach: boolean;
}
export const openFacts = (event: EventRow): OpenFacts => ({ forClubs: event.for_clubs, forPeople: event.for_people, checked: event.checked, byCoach: event.organization_id === null });

/** The logo of whoever organises. A poster without it is still a poster: a failure of the storage does not stop the page. */
export async function organiserLogo(event: EventRow): Promise<string | null> {
  try {
    // Only when there is a poster to draw: the frame of the club reads this file too, and it does not need the storage.
    const { createOrganizationLogoUrlForOrganization } = await import("@/modules/organizations/infrastructure/organization-logo-storage");
    return event.organization_id ? await createOrganizationLogoUrlForOrganization(event.organization_id) : null;
  } catch (error) {
    logger.error("club_events.logo_failed", error instanceof Error ? error : undefined);
    return null;
  }
}

export interface EventChange {
  at: string;
  changes: { field: ChangedField | "status"; before: string | number | null; after: string | number | null }[];
}

/** For a club that goes, only since it joined: an older one would tell that somebody was there before. */
export async function readChanges(client: DatabaseClient, eventId: string, participationId: string | null): Promise<EventChange[]> {
  const found = await rows<{ at: string; changes: EventChange["changes"] }>(
    client,
    sql`select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, changes from zaltyko.club_event_changes
      where event_id=${eventId}::uuid
        and (${participationId}::uuid is null or created_at >= (select c.created_at from zaltyko.club_event_clubs c where c.id=${participationId}::uuid))
      order by created_at desc, id desc limit 40`
  );
  return found;
}

/** One entry as the order and the results see it: no name, no birth, no file. Only the server reads these of everybody. */
export interface PassingRow {
  id: string;
  categoryId: string;
  clubId: string;
  team: string | null;
  order: number | null;
  scores: (number | null)[];
}

/** Those that are in, with what they were given in each line of the programme of their category. */
export async function readPassing(client: DatabaseClient, eventId: string, categories: readonly EventCategory[]): Promise<PassingRow[]> {
  // unbounded-read-ok: at most CLUBS_MAX clubs of CLUB_ENTRIES_MAX entries in one event.
  const found = await rows<{ id: string; category_id: string; club_id: string; team: string | null; pass_order: number | null; scores: { line: number; score: number }[] }>(
    client,
    sql`select n.id::text, n.category_id::text, n.event_club_id::text as club_id, n.team, n.pass_order,
        coalesce((select jsonb_agg(jsonb_build_object('line', s.line, 'score', s.score)) from zaltyko.club_event_scores s where s.entry_id=n.id), '[]'::jsonb) as scores
      from zaltyko.club_event_entries n where n.event_id=${eventId}::uuid and n.status='accepted' order by n.pass_order nulls last, n.id`
  );
  const lines = new Map(categories.map(({ id, programme }) => [id, programme.length]));
  return found.map((one) => ({
    id: one.id,
    categoryId: one.category_id,
    clubId: one.club_id,
    team: one.team,
    order: one.pass_order,
    scores: Array.from({ length: lines.get(one.category_id) ?? 0 }, (_, line) => one.scores.find((given) => given.line === line)?.score ?? null),
  }));
}

/** The documents of an event; `all`, also those for whoever goes. */
export const readFiles = (client: DatabaseClient, eventId: string, all: boolean) =>
  // unbounded-read-ok: at most FILES_MAX in an event.
  rows<{ id: string; name: string; content_type: FileType; bytes: number; only_going: boolean }>(
    client,
    sql`select id::text, name, content_type, bytes, only_going from zaltyko.club_event_files where event_id=${eventId}::uuid and (${all} or not only_going) order by created_at, id`
  ).then((found) => found.map(({ content_type, only_going, ...one }): EventFile => ({ ...one, type: content_type, onlyGoing: only_going })));

/** Who goes by herself. Only for whoever organises it, and only while names are shown. */
export const readPeople = (client: DatabaseClient, eventId: string) =>
  // unbounded-read-ok: at most PEOPLE_MAX in an event.
  rows<{ name: string }>(client, sql`select name from zaltyko.club_event_people where event_id=${eventId}::uuid order by name, user_id`);
