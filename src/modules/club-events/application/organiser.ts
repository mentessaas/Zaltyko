import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { escapeCsvCell } from "@/modules/athlete-import/domain/athlete-import-rows";
import { rows } from "@/modules/coach-account/application/coach-account";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import {
  changesOf,
  DECIDE_MAX,
  ENTRY_WORDS,
  EVENTS_MAX,
  MONTHS_AHEAD,
  type EntryStatus,
  type EventCategory,
  type EventKind,
  type EventPoster,
  type EventPosterInput,
  type EventStatus,
} from "../domain/club-event";
import {
  changedMeanwhile,
  conflict,
  isChecked,
  lockOwnClub,
  notFound,
  readCategories,
  readChanges,
  readEvent,
  toPoster,
  type EventActor,
  type EventChange,
  type EventRow,
} from "./shared";

/**
 * The side of the club that organises. Every statement asks for the event by `organization_id`, which is this club. It is
 * the only file that reads entries of other clubs, and it never says who a gymnast is in hers.
 */

const NOT_CHECKED = "Antes de abrir un evento tenemos que comprobar tu club, porque otros te van a mandar nombres de menores. Escríbenos a hola@zaltyko.com y lo miramos.";

export async function isOrganiserChecked(organizationId: string): Promise<boolean> {
  const [row] = await rows<{ checked: boolean }>(db, sql`select ${isChecked(sql`${organizationId}::uuid`)} as checked`);
  return row?.checked === true;
}

const newToken = () => randomBytes(32).toString("base64url");

function audit(tx: TransactionClient, actor: EventActor, action: string, eventId: string, metadata: Record<string, unknown> = {}) {
  return appendAuditEntry(tx, {
    organizationId: actor.organizationId,
    locationId: null,
    actorUserId: actor.userId,
    action,
    targetType: "club_event",
    targetId: eventId,
    idempotencyKey: `${action}:${randomUUID()}`,
    metadata,
  });
}

/** Her club, then the event, then what it says once nobody else can change it. */
async function lockEvent(tx: TransactionClient, actor: EventActor, eventId: string): Promise<EventRow> {
  await lockOwnClub(tx, actor.organizationId);
  await rows(tx, sql`select 1 from zaltyko.club_events where id=${eventId}::uuid and organization_id=${actor.organizationId}::uuid for update`);
  const event = await readEvent(tx, sql`e.id=${eventId}::uuid and e.organization_id=${actor.organizationId}::uuid`);
  if (!event) throw notFound();
  return event;
}

const isAlive = (event: EventRow) => {
  if (event.status === "cancelled") throw conflict("INVALID_STATE_TRANSITION", "Este evento está cancelado.");
  if (event.over) throw conflict("INVALID_STATE_TRANSITION", "Este evento ya ha pasado.");
};

/** `created`, for one that is there already: moving it again and again does not keep the names of anybody for longer. */
async function assertDates(tx: TransactionClient, input: EventPosterInput, timeZone: string, created: string | null = null) {
  const [dates] = await rows<{ past: boolean; closed: boolean; far: boolean }>(
    tx,
    sql`select ${input.startsOn}::date < d.today as past, ${input.closesOn}::date < d.today as closed,
        ${input.endsOn}::date > coalesce(${created}::date, d.today) + make_interval(months => ${MONTHS_AHEAD}) as far
      from (select (clock_timestamp() at time zone ${timeZone})::date as today) d`
  );
  if (dates.past) throw new OperationalError("INVALID_DATE_RANGE", "Ese día ya ha pasado.", 422);
  if (dates.closed) throw new OperationalError("INVALID_DATE_RANGE", "La fecha límite para apuntarse ya ha pasado.", 422);
  if (dates.far) throw new OperationalError("INVALID_DATE_RANGE", `Como mucho, ${MONTHS_AHEAD} meses después de ${created ? "crearlo" : "hoy"}.`, 422);
}

export async function createEvent(actor: EventActor, input: EventPosterInput & { clientRequestId: string }): Promise<string> {
  return db.transaction(async (tx) => {
    const club = await lockOwnClub(tx, actor.organizationId, true);
    const [again] = await rows<{ id: string }>(
      tx,
      sql`select id::text from zaltyko.club_events where organization_id=${actor.organizationId}::uuid and client_request_id=${input.clientRequestId}::uuid`
    );
    if (again) return again.id;
    const [may] = await rows<{ checked: boolean; events: number }>(
      tx,
      sql`select ${isChecked(sql`${actor.organizationId}::uuid`)} as checked,
        (select count(*)::int from zaltyko.club_events where organization_id=${actor.organizationId}::uuid and status<>'cancelled' and names_erased_at is null) as events`
    );
    if (!may.checked) throw new OperationalError("FEATURE_NOT_AVAILABLE", NOT_CHECKED, 403);
    if (may.events >= EVENTS_MAX) throw conflict("CAPACITY_FULL", `Tienes ${EVENTS_MAX} eventos abiertos. Cancela alguno antes de crear otro.`);
    await assertDates(tx, input, club.timeZone);
    const [created] = await rows<{ id: string }>(
      tx,
      sql`insert into zaltyko.club_events (organization_id, kind, title, starts_on, ends_on, starts_at, time_zone, place, closes_on, price_cents, currency,
          places, details, contact, link_token, client_request_id)
        values (${actor.organizationId}::uuid, ${input.kind}, ${input.title}, ${input.startsOn}::date, ${input.endsOn}::date, ${input.startsAt}::time, ${club.timeZone},
          ${input.place}, ${input.closesOn}::date, ${input.priceCents}, ${club.currency}, ${input.places}, ${input.details}, ${input.contact},
          ${newToken()}, ${input.clientRequestId}::uuid)
        on conflict (organization_id, client_request_id) do update set updated_at=club_events.updated_at
        returning id::text`
    );
    await writeCategories(tx, actor.organizationId, created.id, input.categories);
    await audit(tx, actor, "club_event.opened", created.id, { kind: input.kind });
    return created.id;
  });
}

/** The ones that stay keep their id; the ones that are gone may not have anybody she can see in them. Refused ones go with it. */
async function writeCategories(tx: TransactionClient, organizationId: string, eventId: string, categories: EventPosterInput["categories"]) {
  const before = await readCategories(tx, eventId);
  const kept = new Set(categories.map(({ id }) => id).filter(Boolean));
  if ([...kept].some((id) => !before.some((category) => category.id === id))) throw changedMeanwhile();
  for (const gone of before.filter(({ id }) => !kept.has(id))) {
    const [used] = await rows(tx, sql`select 1 from zaltyko.club_event_entries where event_id=${eventId}::uuid and category_id=${gone.id}::uuid and status<>'refused' limit 1`);
    if (used) throw conflict("INVALID_RELATION", `Hay gimnastas en «${gone.name}»: no se puede quitar.`);
    await rows(tx, sql`delete from zaltyko.club_event_categories where event_id=${eventId}::uuid and id=${gone.id}::uuid`);
  }
  for (const [position, { id, name, bornFrom, bornTo, places }] of categories.entries()) {
    await rows(
      tx,
      id
        ? sql`update zaltyko.club_event_categories set name=${name}, born_from=${bornFrom}, born_to=${bornTo}, places=${places}, position=${position}
            where event_id=${eventId}::uuid and id=${id}::uuid`
        : sql`insert into zaltyko.club_event_categories (organization_id, event_id, name, born_from, born_to, places, position)
            values (${organizationId}::uuid, ${eventId}::uuid, ${name}, ${bornFrom}, ${bornTo}, ${places}, ${position})`
    );
  }
}

/** Places never go below the gymnasts that are in, in the event nor in a category. */
async function assertPlaces(tx: TransactionClient, eventId: string) {
  const [over] = await rows<{ where_: string; inside: number }>(
    tx,
    sql`select 'el evento' as where_, count(*)::int as inside from zaltyko.club_event_entries n join zaltyko.club_events e on e.id=n.event_id
          where n.event_id=${eventId}::uuid and n.status='accepted' group by e.places having count(*) > e.places
        union all
        select '«' || c.name || '»', count(*)::int from zaltyko.club_event_entries n join zaltyko.club_event_categories c on c.id=n.category_id
          where n.event_id=${eventId}::uuid and n.status='accepted' group by c.id, c.name, c.places having count(*) > c.places
        limit 1`
  );
  if (over) throw conflict("CAPACITY_FULL", `No caben: con esto habría ${over.inside} gimnastas dentro en ${over.where_}.`);
}

export async function updateEvent(actor: EventActor, eventId: string, input: EventPosterInput & { revision: number }): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockEvent(tx, actor, eventId);
    isAlive(event);
    if (event.revision !== input.revision) throw changedMeanwhile();
    // One that has begun may last longer, but it does not begin another day in the past.
    if (input.startsOn !== event.starts_on || input.endsOn !== event.ends_on || input.closesOn !== event.closes_on) {
      const [{ time_zone: timeZone, created }] = await rows<{ time_zone: string; created: string }>(
        tx,
        sql`select time_zone, (created_at at time zone time_zone)::date::text as created from zaltyko.club_events where id=${eventId}::uuid`
      );
      const startsOn = input.startsOn === event.starts_on ? input.endsOn : input.startsOn;
      await assertDates(tx, { ...input, startsOn, closesOn: input.closesOn === event.closes_on ? startsOn : input.closesOn }, timeZone, created);
    }
    await rows(
      tx,
      sql`update zaltyko.club_events set kind=${input.kind}, title=${input.title}, starts_on=${input.startsOn}::date, ends_on=${input.endsOn}::date,
          starts_at=${input.startsAt}::time, place=${input.place}, closes_on=${input.closesOn}::date, price_cents=${input.priceCents}, places=${input.places},
          details=${input.details}, contact=${input.contact}, revision=revision+1, updated_at=clock_timestamp()
        where id=${eventId}::uuid`
    );
    await writeCategories(tx, actor.organizationId, eventId, input.categories);
    await assertPlaces(tx, eventId);
    await tell(
      tx,
      event,
      changesOf(
        {
          title: event.title,
          startsOn: event.starts_on,
          endsOn: event.ends_on,
          startsAt: event.starts_at,
          place: event.place,
          closesOn: event.closes_on,
          priceCents: event.price_cents,
        },
        input
      )
    );
  });
}

/** Written only when somebody had already read the poster as a club that comes. */
async function tell(tx: TransactionClient, event: EventRow, changes: EventChange["changes"]) {
  if (!changes.length) return;
  await rows(
    tx,
    sql`insert into zaltyko.club_event_changes (organization_id, event_id, changes)
      select e.organization_id, e.id, ${JSON.stringify(changes)}::jsonb from zaltyko.club_events e
      where e.id=${event.id}::uuid and exists (select 1 from zaltyko.club_event_clubs c where c.event_id=e.id)`
  );
}

export const eventActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["close", "reopen", "cancel", "new_link", "stop_link"]), organizationId: z.guid() }).strict(),
  z
    .object({
      action: z.enum(["accept", "refuse"]),
      organizationId: z.guid(),
      // Which ones and how they were when she looked: one that arrived later is not among them.
      entries: z.array(z.object({ id: z.guid(), revision: z.number().int().positive() }).strict()).min(1).max(DECIDE_MAX),
    })
    .strict(),
  z.object({ action: z.enum(["remove_club", "paid", "not_paid"]), organizationId: z.guid(), clubId: z.guid() }).strict(),
]);
export type EventAction = z.output<typeof eventActionSchema>;

export async function actOnEvent(actor: EventActor, eventId: string, command: EventAction): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockEvent(tx, actor, eventId);
    switch (command.action) {
      case "close":
      case "reopen": {
        isAlive(event);
        const status: EventStatus = command.action === "close" ? "closed" : "open";
        if (status === event.status) return;
        await rows(tx, sql`update zaltyko.club_events set status=${status}, revision=revision+1, updated_at=clock_timestamp() where id=${eventId}::uuid`);
        return;
      }
      case "cancel": {
        if (event.status === "cancelled") return;
        isAlive(event);
        await rows(
          tx,
          sql`update zaltyko.club_events set status='cancelled', link_token=null, revision=revision+1, updated_at=clock_timestamp() where id=${eventId}::uuid`
        );
        await tell(tx, event, [{ field: "status", before: event.status, after: "cancelled" }]);
        return audit(tx, actor, "club_event.cancelled", eventId);
      }
      case "new_link":
      case "stop_link": {
        isAlive(event);
        await rows(
          tx,
          sql`update zaltyko.club_events set link_token=${command.action === "new_link" ? newToken() : null}, updated_at=clock_timestamp() where id=${eventId}::uuid`
        );
        return audit(tx, actor, `club_event.${command.action}`, eventId);
      }
      case "accept":
      case "refuse":
        return decide(tx, actor, event, command.action, command.entries);
      case "remove_club": {
        const gone = await rows<{ entries: number }>(
          tx,
          sql`with counted as (select count(*)::int as entries from zaltyko.club_event_entries where event_id=${eventId}::uuid and event_club_id=${command.clubId}::uuid)
            delete from zaltyko.club_event_clubs c using counted where c.id=${command.clubId}::uuid and c.event_id=${eventId}::uuid returning counted.entries`
        );
        if (!gone.length) throw notFound();
        return audit(tx, actor, "club_event.club_removed", eventId, { entries: gone[0].entries });
      }
      case "paid":
      case "not_paid": {
        const done = await rows(
          tx,
          sql`update zaltyko.club_event_clubs set paid_at=case when ${command.action === "paid"} then coalesce(paid_at, clock_timestamp()) end
            where id=${command.clubId}::uuid and event_id=${eventId}::uuid returning 1`
        );
        if (!done.length) throw notFound();
      }
    }
  });
}

async function decide(tx: TransactionClient, actor: EventActor, event: EventRow, action: "accept" | "refuse", asked: { id: string; revision: number }[]) {
  isAlive(event);
  if (!event.organiser_shows_names) throw notFound();
  const wanted = new Map(asked.map(({ id, revision }) => [id, revision]));
  const found = await rows<{ id: string; revision: number; status: EntryStatus; empty: boolean }>(
    tx,
    sql`select id::text, revision, status, given_name is null as empty from zaltyko.club_event_entries
      where event_id=${event.id}::uuid and id in (${sql.join([...wanted.keys()].map((id) => sql`${id}::uuid`), sql`,`)}) order by id for update`
  );
  // One that was withdrawn or corrected meanwhile stops all of them: she has not seen what is there now.
  if (found.length !== wanted.size || found.some((entry) => entry.empty || entry.revision !== wanted.get(entry.id) || !["sent", "accepted"].includes(entry.status))) {
    throw changedMeanwhile();
  }
  await rows(
    tx,
    sql`update zaltyko.club_event_entries set status=${action === "accept" ? "accepted" : "refused"}, revision=revision+1, updated_at=clock_timestamp()
      where event_id=${event.id}::uuid and id in (${sql.join(found.map(({ id }) => sql`${id}::uuid`), sql`,`)})`
  );
  if (action === "accept") await assertPlaces(tx, event.id);
  await audit(tx, actor, `club_event.entries_${action === "accept" ? "accepted" : "refused"}`, event.id, { entries: found.length });
}

/* ------------------------------------------------------------------------ */
/* Reading                                                                   */
/* ------------------------------------------------------------------------ */

export interface OrganisedSummary {
  id: string;
  kind: EventKind;
  title: string;
  startsOn: string;
  endsOn: string;
  place: string;
  status: EventStatus;
  over: boolean;
  clubs: number;
  waiting: number;
  inside: number;
}

export async function listOrganised(actor: EventActor): Promise<OrganisedSummary[]> {
  const found = await rows<Record<string, never>>(
    db,
    sql`select e.id::text, e.kind, e.title, e.starts_on::text, e.ends_on::text, e.place, e.status,
        (clock_timestamp() at time zone e.time_zone)::date > e.ends_on as over,
        (select count(*)::int from zaltyko.club_event_clubs c where c.event_id=e.id) as clubs,
        (select count(*)::int from zaltyko.club_event_entries n where n.event_id=e.id and n.status='sent') as waiting,
        (select count(*)::int from zaltyko.club_event_entries n where n.event_id=e.id and n.status='accepted') as inside
      from zaltyko.club_events e where e.organization_id=${actor.organizationId}::uuid order by e.starts_on desc, e.id limit 200`
  );
  return found.map((row) => ({ ...row, startsOn: row.starts_on, endsOn: row.ends_on }) as unknown as OrganisedSummary);
}

/** What the organiser reads of a gymnast of another club. There is no identifier of her in it. */
export interface OrganiserEntry {
  id: string;
  revision: number;
  givenName: string | null;
  familyName: string | null;
  birthYear: number | null;
  coachName: string | null;
  categoryId: string;
  status: Exclude<EntryStatus, "refused">;
}
export interface OrganiserClub {
  id: string;
  name: string;
  own: boolean;
  paid: boolean;
  entries: OrganiserEntry[];
}
export interface OrganisedEvent {
  id: string;
  revision: number;
  poster: EventPoster;
  status: EventStatus;
  over: boolean;
  taking: boolean;
  checked: boolean;
  showsNames: boolean;
  linkToken: string | null;
  categories: EventCategory[];
  clubs: OrganiserClub[];
  changes: EventChange[];
  /** The participation of the organiser's own gymnasts, when it has one. */
  ownParticipationId: string | null;
}

/**
 * Refused ones and those withdrawn in time are not in it: they are of no use to the organiser any more. Past the date,
 * cancelled or without the check of Zaltyko, there are counts and no names.
 */
async function entriesFor(event: EventRow): Promise<Map<string, OrganiserEntry[]>> {
  // unbounded-read-ok: at most CLUBS_MAX clubs of CLUB_ENTRIES_MAX entries in one event.
  const found = await rows<{
    id: string;
    club_id: string;
    revision: number;
    given_name: string | null;
    family_name: string | null;
    birth_year: number | null;
    coach_name: string | null;
    category_id: string;
    status: OrganiserEntry["status"];
  }>(
    db,
    sql`select n.id::text, n.event_club_id::text as club_id, n.revision, n.category_id::text, n.status,
        case when ${event.organiser_shows_names} then n.given_name end as given_name,
        case when ${event.organiser_shows_names} then n.family_name end as family_name,
        case when ${event.organiser_shows_names} then n.birth_year end as birth_year,
        case when ${event.organiser_shows_names} then n.coach_name end as coach_name
      from zaltyko.club_event_entries n where n.event_id=${event.id}::uuid and n.status<>'refused'
      order by n.family_name, n.given_name, n.id`
  );
  const byClub = new Map<string, OrganiserEntry[]>();
  for (const row of found) {
    const entry = {
      id: row.id,
      revision: row.revision,
      givenName: row.given_name,
      familyName: row.family_name,
      birthYear: row.birth_year,
      coachName: row.coach_name,
      categoryId: row.category_id,
      status: row.status,
    };
    byClub.set(row.club_id, [...(byClub.get(row.club_id) ?? []), entry]);
  }
  return byClub;
}

export async function getOrganised(actor: EventActor, eventId: string): Promise<OrganisedEvent> {
  const event = await readEvent(db, sql`e.id=${eventId}::uuid and e.organization_id=${actor.organizationId}::uuid`);
  if (!event) throw notFound();
  const [categories, entries, changes, clubs] = await Promise.all([
    readCategories(db, event.id),
    entriesFor(event),
    readChanges(db, event.id, null),
    // unbounded-read-ok: at most CLUBS_MAX in an event.
    rows<{ id: string; name: string; own: boolean; paid: boolean }>(
      db,
      sql`select c.id::text, o.name, c.organization_id=${actor.organizationId}::uuid as own, c.paid_at is not null as paid
        from zaltyko.club_event_clubs c join zaltyko.organizations o on o.id=c.organization_id where c.event_id=${event.id}::uuid order by o.name, c.id`
    ),
  ]);
  return {
    id: event.id,
    revision: event.revision,
    poster: toPoster(event, categories),
    status: event.status,
    over: event.over,
    taking: event.taking,
    checked: event.checked,
    showsNames: event.organiser_shows_names,
    linkToken: actor.mayWrite && event.status !== "cancelled" && !event.over && event.checked ? event.link_token : null,
    categories,
    clubs: clubs.map((club) => ({ ...club, entries: entries.get(club.id) ?? [] })),
    changes,
    ownParticipationId: clubs.find(({ own }) => own)?.id ?? null,
  };
}

/** The list for the table. The line of who took it is written before there is a file: without it there is none. */
export async function downloadList(actor: EventActor, eventId: string): Promise<string> {
  const event = await getOrganised(actor, eventId);
  if (!event.showsNames) throw conflict("INVALID_STATE_TRANSITION", "Los nombres de este evento ya se han borrado.");
  const category = new Map(event.categories.map(({ id, name }) => [id, name]));
  const lines = event.clubs.flatMap((club) =>
    club.entries
      .filter((entry) => entry.givenName && entry.status !== "sent")
      .map((entry) => [
        category.get(entry.categoryId) ?? "",
        entry.familyName ?? "",
        entry.givenName ?? "",
        String(entry.birthYear ?? ""),
        club.name,
        entry.coachName ?? "",
        ENTRY_WORDS[entry.status],
      ])
  );
  const inSpanish = new Intl.Collator("es", { sensitivity: "base", numeric: true });
  lines.sort((a, b) => inSpanish.compare(a[0], b[0]) || inSpanish.compare(a[1], b[1]) || inSpanish.compare(a[2], b[2]));
  await db.transaction((tx) => audit(tx, actor, "club_event.list_downloaded", eventId, { entries: lines.length }));
  const head = ["Categoría", "Apellidos", "Nombre", "Año", "Club", "Quién entrena", "Estado"];
  return `\uFEFF${[head, ...lines].map((cells) => cells.map(escapeCsvCell).join(";")).join("\r\n")}\r\n`;
}
