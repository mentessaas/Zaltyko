import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { organizationMembers } from "@/db/zaltyko-schema";
import { notSuspended } from "@/lib/authz/not-suspended";
import type { TransactionClient } from "@/lib/db-transactions";
import { rows } from "@/modules/coach-account/application/coach-account";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import {
  CLUB_ENTRIES_MAX,
  CLUBS_MAX,
  DATA_CONFIRM_VERSION,
  line,
  type EntryStatus,
  type EventCategory,
  type EventKind,
  type EventPoster,
  type EventStatus,
} from "../domain/club-event";
import { isArtistic, places, rotationOf, teamPlaces, totalOf, unitOf } from "../domain/competition";
import { linkOfSaved } from "./follow";
import {
  areClubEventsAvailable,
  areOpenEventsAvailable,
  changedMeanwhile,
  conflict,
  eventByLink,
  lockOwnClub,
  notFound,
  leavesItsLaw,
  openFacts,
  type OpenFacts,
  organiserLogo,
  readCategories,
  readChanges,
  readEvent,
  readPassing,
  toPoster,
  type EventActor,
  type EventChange,
  type EventRow,
} from "./shared";

/**
 * The side of a club that joined. Every statement asks for its own participation or its own entries by
 * `organization_id`, which here is this club. The only thing that counts the others is `howTheyPass`, once the organiser has published the
 * order or the results, and it gives back numbers of its own gymnasts and nothing else (ADR-0039).
 */

const NOT_YET = "Zaltyko todavía no ha comprobado al club que lo organiza. Guárdalo y vuelve a intentarlo en unos días.";

/** The clubs that look in Eventos: its organiser said that they may, and nobody has taken it away. */
async function seenInside(tx: TransactionClient, eventId: string): Promise<EventRow | null> {
  if (!(await areOpenEventsAvailable())) return null;
  const event = await readEvent(tx, sql`e.id=${eventId}::uuid`);
  return event && event.seen_by !== "link" && event.readable && event.status !== "cancelled" && !event.over ? event : null;
}

/** For whoever has the link, signed in or not: what a poster says, and nothing about who comes. */
export async function readPoster(token: string): Promise<{ poster: EventPoster; taking: boolean; open?: OpenFacts } | null> {
  if (!(await areClubEventsAvailable())) return null;
  const event = await eventByLink(db, token);
  if (!event) return null;
  const open = (await areOpenEventsAvailable()) ? openFacts(event) : undefined;
  return { poster: toPoster(event, await readCategories(db, event.id), await organiserLogo(event)), taking: event.taking, ...(open ? { open } : {}) };
}

/** The clubs that this person may enter: what `resolveEventActor` asks for, looked at again when she does it. */
export async function clubsThatMayJoin(userId: string): Promise<{ id: string; name: string }[]> {
  return rows<{ id: string; name: string }>(
    db,
    sql`select o.id::text, o.name from ${organizationMembers} join zaltyko.organizations o on o.id=${organizationMembers.organizationId} and o.status in ('trial','active')
      where ${organizationMembers.userId}=${userId}::uuid and ${organizationMembers.status}='active' and ${organizationMembers.role} in ('owner','admin')
        and ${organizationMembers.locationScopeMode}='all' and ${notSuspended(organizationMembers.userId)} order by o.name, o.id limit 100`
  );
}

function audit(tx: TransactionClient, actor: EventActor, action: string, participationId: string, metadata: Record<string, unknown>) {
  return appendAuditEntry(tx, {
    organizationId: actor.organizationId,
    locationId: null,
    actorUserId: actor.userId,
    action,
    targetType: "club_event_participation",
    targetId: participationId,
    idempotencyKey: `${action}:${randomUUID()}`,
    metadata,
  });
}

/**
 * By the link, by an event that she follows, which is the link that she had, or by its own event when the club that organises brings its
 * gymnasts too. Twice is the same one.
 */
export async function joinEvent(actor: EventActor, way: { token: string } | { savedId: string } | { eventId: string } | { openId: string }): Promise<string> {
  // Asked before the transaction: without the table there is nothing saved.
  const by = "savedId" in way ? { token: (await linkOfSaved(actor.userId, way.savedId)) ?? "" } : way;
  return db.transaction(async (tx) => {
    await lockOwnClub(tx, actor.organizationId);
    const found =
      "token" in by
        ? await eventByLink(tx, by.token)
        : "openId" in by
          ? await seenInside(tx, by.openId)
          : await readEvent(tx, sql`e.id=${by.eventId}::uuid and e.organization_id=${actor.organizationId}::uuid`);
    if (!found) throw notFound();
    await rows(tx, sql`select 1 from zaltyko.club_events where id=${found.id}::uuid for update`);
    const [already] = await rows<{ id: string }>(
      tx,
      sql`select id::text from zaltyko.club_event_clubs where event_id=${found.id}::uuid and organization_id=${actor.organizationId}::uuid`
    );
    if (already) return already.id;
    // Changed, stopped or closed while she waited for the lock: it is read again.
    const event = "token" in by ? await eventByLink(tx, by.token) : "openId" in by ? await seenInside(tx, by.openId) : await readEvent(tx, sql`e.id=${found.id}::uuid`);
    if (!event || event.id !== found.id) throw notFound();
    if (!event.taking) throw conflict("INVALID_STATE_TRANSITION", "Ya no se puede apuntar nadie a este evento.");
    if (!event.for_clubs) throw conflict("INVALID_STATE_TRANSITION", "A este evento no van clubes con sus gimnastas.");
    // Its own gymnasts are its own; those of another club wait until Zaltyko knows who asks for them (ADR-0042).
    if (!receives(event) && event.organization_id !== actor.organizationId) throw conflict("INVALID_STATE_TRANSITION", NOT_YET);
    const [{ clubs }] = await rows<{ clubs: number }>(tx, sql`select count(*)::int as clubs from zaltyko.club_event_clubs where event_id=${event.id}::uuid`);
    if (clubs >= CLUBS_MAX) throw conflict("CAPACITY_FULL", "Este evento no admite más clubes. Habla con quien lo organiza.");
    const [joined] = await rows<{ id: string }>(
      tx,
      sql`insert into zaltyko.club_event_clubs (organization_id, event_id) values (${actor.organizationId}::uuid, ${event.id}::uuid) returning id::text`
    );
    await audit(tx, actor, "club_event.joined", joined.id, { organiser: event.organiser });
    return joined.id;
  });
}

interface Participation {
  id: string;
  event_id: string;
  confirmed_version: string | null;
  confirmed_organiser: string | null;
}

/** Her club, then the event. Never the club that organises. */
async function lockParticipation(tx: TransactionClient, actor: EventActor, participationId: string) {
  await lockOwnClub(tx, actor.organizationId);
  await rows(
    tx,
    sql`select 1 from zaltyko.club_events where id=(select event_id from zaltyko.club_event_clubs
      where id=${participationId}::uuid and organization_id=${actor.organizationId}::uuid) for update`
  );
  const [participation] = await rows<Participation>(
    tx,
    sql`select id::text, event_id::text, confirmed_version, confirmed_organiser from zaltyko.club_event_clubs
      where id=${participationId}::uuid and organization_id=${actor.organizationId}::uuid for update`
  );
  const event = participation && (await readEvent(tx, sql`e.id=${participation.event_id}::uuid`));
  if (!participation || !event) throw notFound();
  return { participation, event };
}

const isConfirmed = (participation: Participation, event: EventRow) =>
  participation.confirmed_version === DATA_CONFIRM_VERSION && participation.confirmed_organiser === event.organiser;

export const joinedActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("send"),
      organizationId: z.guid(),
      /** The name of the organiser she read when she confirmed that these names may be sent; null, it was confirmed before. */
      confirm: z.object({ version: z.string().max(20), organiser: z.string().max(400) }).strict().nullable(),
      coachId: z.guid().nullable(),
      /** All of these go as one: «Conjunto A». */
      team: line(60, "Ponle nombre al conjunto.").nullable().default(null),
      gymnasts: z
        .array(z.object({ athleteId: z.guid(), categoryId: z.guid(), birthYear: z.number().int().min(1930).max(2100).nullable() }).strict())
        .min(1)
        .max(CLUB_ENTRIES_MAX),
    })
    .strict(),
  z.object({ action: z.literal("judge"), organizationId: z.guid(), judge: line(200, "Escribe quién va a puntuar.").nullable() }).strict(),
  z.object({ action: z.enum(["withdraw", "forget", "correct"]), organizationId: z.guid(), entryId: z.guid(), revision: z.number().int().positive() }).strict(),
]);
export type JoinedAction = z.output<typeof joinedActionSchema>;

/** Her name and year as they are today in the file of her club. */
const files = (organizationId: string) => sql`(select a.id, btrim(p.given_name) as given_name, btrim(p.family_name) as family_name,
    extract(year from p.date_of_birth)::int as birth_year, a.is_active
  from zaltyko.athletes a join zaltyko.people p on p.organization_id=a.organization_id and p.id=a.person_id
  where a.organization_id=${organizationId}::uuid)`;

export async function actAsJoined(actor: EventActor, participationId: string, command: JoinedAction): Promise<void> {
  await db.transaction(async (tx) => {
    const { participation, event } = await lockParticipation(tx, actor, participationId);
    if (event.status === "cancelled") throw conflict("INVALID_STATE_TRANSITION", "Este evento está cancelado.");
    if (command.action === "send") return send(tx, actor, participation, event, command);
    if (command.action === "judge") {
      if (event.over) throw conflict("INVALID_STATE_TRANSITION", "Este evento ya ha pasado.");
      await rows(tx, sql`update zaltyko.club_event_clubs set judge=${command.judge} where id=${participation.id}::uuid and organization_id=${actor.organizationId}::uuid`);
      return;
    }
    return change(tx, actor, participation, event, command);
  });
}

/** Names of another club only go to an organiser that Zaltyko has checked, and to an event that it has not taken away. */
const receives = (event: EventRow): boolean => event.checked && event.readable;

async function send(
  tx: TransactionClient,
  actor: EventActor,
  participation: Participation,
  event: EventRow,
  command: Extract<JoinedAction, { action: "send" }>
) {
  if (!event.taking) throw conflict("INVALID_STATE_TRANSITION", "Ya ha pasado el plazo para apuntar gimnastas. Habla con quien organiza.");
  if (!receives(event) && event.organization_id !== actor.organizationId) throw conflict("INVALID_STATE_TRANSITION", "Ahora mismo no se pueden mandar gimnastas a este evento.");
  if (command.confirm) {
    if (command.confirm.version !== DATA_CONFIRM_VERSION || command.confirm.organiser !== event.organiser) throw changedMeanwhile();
    await rows(
      tx,
      sql`update zaltyko.club_event_clubs set confirmed_by_member_id=${actor.memberId}::uuid, confirmed_at=clock_timestamp(),
          confirmed_version=${DATA_CONFIRM_VERSION}, confirmed_organiser=${event.organiser}
        where id=${participation.id}::uuid and organization_id=${actor.organizationId}::uuid`
    );
  } else if (!isConfirmed(participation, event)) {
    throw new OperationalError("INVALID_RELATION", "Antes de mandar los nombres, confirma que puedes hacerlo.", 422);
  }
  if (command.team && !isArtistic(event.discipline) && new Set(command.gymnasts.map(({ categoryId }) => categoryId)).size > 1) {
    throw new OperationalError("INVALID_RELATION", "Un conjunto va entero en una categoría. Elige la misma para todos sus nombres.", 422);
  }
  const coach = command.coachId ? await coachName(tx, actor.organizationId, command.coachId) : null;
  const categories = new Set((await readCategories(tx, event.id)).map(({ id }) => id));
  if (command.gymnasts.some(({ categoryId }) => !categories.has(categoryId))) throw changedMeanwhile();

  const asked = JSON.stringify(command.gymnasts.map(({ athleteId, categoryId, birthYear }) => ({ athlete: athleteId, category: categoryId, year: birthYear })));
  const [{ missing, without_year: withoutYear }] = await rows<{ missing: number; without_year: string | null }>(
    tx,
    sql`select count(*) filter (where f.id is null or not f.is_active)::int as missing,
        min(f.given_name || ' ' || f.family_name) filter (where f.id is not null and coalesce(f.birth_year, g.year) is null) as without_year
      from jsonb_to_recordset(${asked}::jsonb) as g(athlete uuid, category uuid, year int) left join ${files(actor.organizationId)} f on f.id=g.athlete`
  );
  if (missing) throw changedMeanwhile();
  if (withoutYear) throw new OperationalError("INVALID_RELATION", `Falta el año de nacimiento de ${withoutYear}.`, 422);
  // The year of her file wins over the one that is written by hand.
  const sent = await rows(
    tx,
    sql`insert into zaltyko.club_event_entries (organization_id, event_id, event_club_id, category_id, athlete_id, given_name, family_name, birth_year, coach_name, team)
      select ${actor.organizationId}::uuid, ${event.id}::uuid, ${participation.id}::uuid, g.category, f.id, f.given_name, f.family_name, coalesce(f.birth_year, g.year), ${coach}, ${command.team}
      from jsonb_to_recordset(${asked}::jsonb) as g(athlete uuid, category uuid, year int) join ${files(actor.organizationId)} f on f.id=g.athlete
      on conflict (event_id, category_id, athlete_id) where athlete_id is not null do nothing
      returning id`
  );
  // The limit of the club counts gymnasts: whoever goes alone and in a group is one.
  const [{ total, going }] = await rows<{ total: number; going: number }>(
    tx,
    sql`select count(*)::int as total, count(distinct athlete_id) filter (where status in ('sent','accepted'))::int as going from zaltyko.club_event_entries where event_club_id=${participation.id}::uuid and organization_id=${actor.organizationId}::uuid`
  );
  if (total > CLUB_ENTRIES_MAX) throw conflict("CAPACITY_FULL", `Como mucho, ${CLUB_ENTRIES_MAX} gimnastas de un club en un evento.`);
  if (event.club_places && going > event.club_places) {
    throw conflict("CAPACITY_FULL", `Cada club puede llevar ${event.club_places} como mucho, y con estos nombres seríais ${going}.`);
  }
  if (sent.length) await audit(tx, actor, "club_event.entries_sent", participation.id, { entries: sent.length, organiser: event.organiser });
}

/** Chosen from the team of the club, never typed. */
async function coachName(tx: TransactionClient, organizationId: string, staffProfileId: string): Promise<string> {
  const [coach] = await rows<{ name: string }>(
    tx,
    sql`select btrim(p.given_name || ' ' || p.family_name) as name from zaltyko.staff_profiles s
      join zaltyko.people p on p.organization_id=s.organization_id and p.id=s.person_id
      where s.organization_id=${organizationId}::uuid and s.id=${staffProfileId}::uuid and s.is_active`
  );
  if (!coach) throw changedMeanwhile();
  return coach.name;
}

async function change(
  tx: TransactionClient,
  actor: EventActor,
  participation: Participation,
  event: EventRow,
  command: Extract<JoinedAction, { entryId: string }>
) {
  const hers = sql`id=${command.entryId}::uuid and organization_id=${actor.organizationId}::uuid and event_club_id=${participation.id}::uuid`;
  const [entry] = await rows<{ revision: number; status: EntryStatus; athlete_id: string | null; birth_year: number | null }>(
    tx,
    sql`select revision, status, athlete_id::text, birth_year from zaltyko.club_event_entries where ${hers} for update`
  );
  if (!entry) throw notFound();
  if (entry.revision !== command.revision) throw changedMeanwhile();
  switch (command.action) {
    case "withdraw":
      // What happened, happened: afterwards only a name may be erased.
      if (event.over) throw conflict("INVALID_STATE_TRANSITION", "Este evento ya ha pasado.");
      // In time nobody has printed anything: she is simply not there. Afterwards she stays crossed out.
      if (event.taking || entry.status === "refused") {
        await rows(tx, sql`delete from zaltyko.club_event_entries where ${hers}`);
      } else if (entry.status !== "withdrawn") {
        await rows(tx, sql`update zaltyko.club_event_entries set status='withdrawn', revision=revision+1, updated_at=clock_timestamp() where ${hers}`);
        await rows(tx, sql`delete from zaltyko.club_event_scores where entry_id=${command.entryId}::uuid and organization_id=${actor.organizationId}::uuid`);
      }
      return audit(tx, actor, "club_event.entry_withdrawn", participation.id, { organiser: event.organiser });
    case "forget":
      await rows(
        tx,
        sql`update zaltyko.club_event_entries set given_name=null, family_name=null, birth_year=null, coach_name=null, athlete_id=null,
            team=case when ${event.over} then team end,
            -- After the event she was there, and the places of the others do not move because her name goes.
            status=case when status='refused' or ${event.over} then status else 'withdrawn' end, revision=revision+1, updated_at=clock_timestamp() where ${hers}`
      );
      if (!event.over) await rows(tx, sql`delete from zaltyko.club_event_scores where entry_id=${command.entryId}::uuid and organization_id=${actor.organizationId}::uuid`);
      return audit(tx, actor, "club_event.entry_emptied", participation.id, { organiser: event.organiser });
    case "correct": {
      if (!entry.athlete_id || (!receives(event) && event.organization_id !== actor.organizationId) || event.over || entry.status === "withdrawn") throw changedMeanwhile();
      // Another year may be another category: the organiser looks at her again.
      const done = await rows(
        tx,
        sql`update zaltyko.club_event_entries n set given_name=f.given_name, family_name=f.family_name, birth_year=coalesce(f.birth_year, n.birth_year),
            status=case when n.status='accepted' and coalesce(f.birth_year, n.birth_year)<>n.birth_year then 'sent' else n.status end,
            pass_order=case when n.status='accepted' and coalesce(f.birth_year, n.birth_year)<>n.birth_year then null else n.pass_order end,
            revision=n.revision+1, updated_at=clock_timestamp()
          from ${files(actor.organizationId)} f where f.id=n.athlete_id and n.id=${command.entryId}::uuid and n.organization_id=${actor.organizationId}::uuid returning 1`
      );
      if (!done.length) throw changedMeanwhile();
      // She waits again: neither her number nor her scores are hers any more.
      await rows(
        tx,
        sql`delete from zaltyko.club_event_scores s using zaltyko.club_event_entries n where s.entry_id=n.id and n.status='sent' and n.id=${command.entryId}::uuid and n.organization_id=${actor.organizationId}::uuid`
      );
      return audit(tx, actor, "club_event.entry_corrected", participation.id, { organiser: event.organiser });
    }
  }
}

/** In artistic, her group and the apparatus where she starts; in rhythmic there is one floor and only a number. */
function rotates(event: EventRow, order: number, of: number, groups: number, programme: readonly string[]) {
  if (!isArtistic(event.discipline) || groups < 2) return { group: null, place: order, startsWith: null };
  const { group, place } = rotationOf(order, of, groups);
  return { group, place, startsWith: programme[group - 1] ?? null };
}

/**
 * The number of each one and how many pass with her; her scores and her place. It counts everybody to know it, and gives back only the ones of the
 * club that asks.
 */
async function howTheyPass(
  event: EventRow,
  categories: readonly EventCategory[],
  participationId: string
): Promise<{ of: Map<string, Pick<OwnEntry, "passes" | "result">>; teams: JoinedEvent["teams"] }> {
  const teams: JoinedEvent["teams"] = [];
  if (!event.shows_names || (!event.order_published && !event.results_published)) return { of: new Map(), teams };
  const passing = await readPassing(db, event.id, categories);
  const found = new Map<string, Pick<OwnEntry, "passes" | "result">>();
  for (const { id, ranked, groups, passOf, programme } of categories) {
    const same = passing.filter(({ categoryId }) => categoryId === id);
    const units = [...new Map(same.map((one) => [unitOf(one, event.discipline), { unit: unitOf(one, event.discipline), scores: one.scores }])).values()];
    const place = ranked ? places(units) : new Map<string, number>();
    if (event.results_published && ranked && isArtistic(event.discipline)) {
      const hers = teamPlaces(same, event.team_counts).filter(({ clubId }) => clubId === participationId);
      teams.push(...hers.map(({ team, total, place }) => ({ categoryId: id, team, total, place })));
    }
    for (const one of same) {
      // Only what belongs to the club that asks leaves this function.
      if (one.clubId !== participationId) continue;
      const total = totalOf(one);
      found.set(one.id, {
        passes: event.order_published && one.order ? { order: one.order, of: Math.max(units.length, ...same.map(({ order }) => order ?? 0)), ...rotates(event, one.order, passOf ?? units.length, groups, programme) } : null,
        result: event.results_published && total !== null ? { scores: one.scores, total, place: place.get(unitOf(one, event.discipline)) ?? null } : null,
      });
    }
  }
  return { of: found, teams };
}

/* ------------------------------------------------------------------------ */
/* Reading                                                                   */
/* ------------------------------------------------------------------------ */

export interface JoinedSummary {
  id: string;
  kind: EventKind;
  title: string;
  organiser: string;
  startsOn: string;
  endsOn: string;
  place: string;
  status: EventStatus;
  over: boolean;
  entries: number;
}

export async function listJoined(actor: EventActor): Promise<JoinedSummary[]> {
  const found = await rows<Record<string, never>>(
    db,
    sql`select c.id::text, e.kind, e.title, o.name as organiser, e.starts_on::text, e.ends_on::text, e.place, e.status,
        (clock_timestamp() at time zone e.time_zone)::date > e.ends_on as over,
        (select count(*)::int from zaltyko.club_event_entries n where n.event_club_id=c.id and n.organization_id=c.organization_id and n.status in ('sent','accepted')) as entries
      from zaltyko.club_event_clubs c join zaltyko.club_events e on e.id=c.event_id join zaltyko.organizations o on o.id=e.organization_id
      where c.organization_id=${actor.organizationId}::uuid and e.organization_id<>c.organization_id order by e.starts_on desc, c.id limit 200`
  );
  return found.map((row) => ({ ...row, startsOn: row.starts_on, endsOn: row.ends_on }) as unknown as JoinedSummary);
}

export interface OwnEntry {
  id: string;
  revision: number;
  /** Null once it was emptied. */
  name: string | null;
  birthYear: number | null;
  coachName: string | null;
  categoryId: string;
  team: string | null;
  status: EntryStatus;
  /** When she passes: only once the organiser has published the order. */
  passes: { order: number; of: number; group: number | null; place: number; startsWith: string | null } | null;
  /** How she did: only once the results are published. */
  result: { scores: (number | null)[]; total: number; place: number | null } | null;
  /** What her file says now, when it is not what was sent. */
  nowSays: string | null;
}
export interface GymnastChoice {
  id: string;
  name: string;
  birthYear: number | null;
  groups: { id: string; name: string }[];
  /** The categories where she is already: in rhythmic it is usual to go alone and in a group. */
  inside: string[];
}
export interface JoinedEvent {
  id: string;
  eventId: string;
  poster: EventPoster;
  status: EventStatus;
  over: boolean;
  /** The time to send goes on, whoever is looking. */
  open: boolean;
  /** Whoever is looking may send now. */
  taking: boolean;
  /** The club that organises is this one. */
  own: boolean;
  /** Who organises is under another law: look first at whether the names may be sent. */
  abroad: boolean;
  ownEventId: string | null;
  confirmed: boolean;
  paid: boolean;
  /** Who this club brings to judge. */
  judge: string | null;
  categories: EventCategory[];
  entries: OwnEntry[];
  changes: EventChange[];
  /** How many gymnasts of the club go, each one once. */
  going: number;
  /** Artistic: how its teams did, once the results are published. */
  teams: { categoryId: string; team: string; total: number; place: number }[];
  gymnasts: GymnastChoice[];
  coaches: { id: string; name: string }[];
}

export async function getJoined(actor: EventActor, participationId: string): Promise<JoinedEvent> {
  const [participation] = await rows<Participation & { paid: boolean; judge: string | null }>(
    db,
    sql`select id::text, event_id::text, confirmed_version, confirmed_organiser, judge, paid_at is not null as paid from zaltyko.club_event_clubs
      where id=${participationId}::uuid and organization_id=${actor.organizationId}::uuid`
  );
  const event = participation && (await readEvent(db, sql`e.id=${participation.event_id}::uuid`));
  if (!participation || !event) throw notFound();
  const own = event.organization_id === actor.organizationId;
  const open = event.taking && (receives(event) || (own && event.readable));
  const taking = open && actor.mayWrite;
  const categories = await readCategories(db, event.id);
  const [howIs, entries, changes, gymnasts, coaches] = await Promise.all([
    howTheyPass(event, categories, participation.id),
    // unbounded-read-ok: at most CLUB_ENTRIES_MAX of one club in one event.
    rows<{
      id: string;
      revision: number;
      name: string | null;
      birth_year: number | null;
      coach_name: string | null;
      category_id: string;
      team: string | null;
      status: EntryStatus;
      now_says: string | null;
    }>(
      db,
      sql`select n.id::text, n.revision, n.category_id::text, case when ${event.shows_names} then n.team end as team, n.status,
          case when ${event.shows_names} then n.given_name || ' ' || n.family_name end as name,
          case when ${event.shows_names} then n.birth_year end as birth_year,
          case when ${event.shows_names} then n.coach_name end as coach_name,
          case when ${event.shows_names} and (f.given_name, f.family_name, coalesce(f.birth_year, n.birth_year)) is distinct from (n.given_name, n.family_name, n.birth_year::int)
            and f.id is not null then f.given_name || ' ' || f.family_name || ', ' || coalesce(f.birth_year, n.birth_year) end as now_says
        from zaltyko.club_event_entries n left join ${files(actor.organizationId)} f on f.id=n.athlete_id
        where n.organization_id=${actor.organizationId}::uuid and n.event_club_id=${participation.id}::uuid
        order by n.family_name, n.given_name, n.id`
    ),
    readChanges(db, event.id, participation.id),
    // unbounded-read-ok: the gymnasts of one club, as in its own list, only while they can be sent.
    taking
      ? rows<{ id: string; name: string; birth_year: number | null; groups: GymnastChoice["groups"]; inside: string[] }>(
          db,
          sql`select f.id::text, f.given_name || ' ' || f.family_name as name, f.birth_year,
              coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name, g.id) from zaltyko.group_memberships m join zaltyko.groups g on g.organization_id=m.organization_id and g.id=m.group_id
                where m.organization_id=${actor.organizationId}::uuid and m.athlete_id=f.id and m.status='active'), '[]'::jsonb) as groups,
              coalesce((select jsonb_agg(n.category_id) from zaltyko.club_event_entries n where n.event_club_id=${participation.id}::uuid and n.athlete_id=f.id), '[]'::jsonb) as inside
            from ${files(actor.organizationId)} f where f.is_active
            order by f.family_name, f.given_name, f.id`
        )
      : [],
    taking
      ? rows<{ id: string; name: string }>(
          db,
          sql`select s.id::text, btrim(p.given_name || ' ' || p.family_name) as name from zaltyko.staff_profiles s
            join zaltyko.people p on p.organization_id=s.organization_id and p.id=s.person_id
            where s.organization_id=${actor.organizationId}::uuid and s.is_active order by name, s.id limit 200`
        )
      : [],
  ]);
  const poster = toPoster(event, categories, await organiserLogo(event));
  const [{ going: goingNow, country }] = await rows<{ going: number; country: string | null }>(
    db,
    sql`select count(distinct athlete_id)::int as going, (select upper(country_code) from zaltyko.organizations where id=${actor.organizationId}::uuid) as country
      from zaltyko.club_event_entries
      where event_club_id=${participation.id}::uuid and organization_id=${actor.organizationId}::uuid and status in ('sent','accepted')`
  );
  return {
    id: participation.id,
    eventId: event.id,
    poster,
    status: event.status,
    over: event.over,
    open,
    taking,
    own,
    abroad: !own && leavesItsLaw(country, event.organiser_country),
    ownEventId: own ? event.id : null,
    confirmed: isConfirmed(participation, event),
    paid: participation.paid,
    judge: event.shows_names ? participation.judge : null,
    categories: poster.categories,
    entries: entries.map((row) => ({
      id: row.id,
      revision: row.revision,
      name: row.name,
      birthYear: row.birth_year,
      coachName: row.coach_name,
      categoryId: row.category_id,
      team: row.team,
      status: row.status,
      ...(howIs.of.get(row.id) ?? { passes: null, result: null }),
      nowSays: (event.checked || own) && !event.over && ["sent", "accepted"].includes(row.status) ? row.now_says : null,
    })),
    changes,
    going: goingNow,
    teams: howIs.teams,
    gymnasts: gymnasts.map(({ id, name, birth_year, groups, inside }) => ({ id, name, birthYear: birth_year, groups, inside })),
    coaches,
  };
}
