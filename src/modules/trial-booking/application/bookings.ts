import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { submitTrialRequestInTx } from "@/modules/admissions/application/admission-requests";
import { hours, money } from "@/modules/business-week/domain/words";
import { readTrialRules } from "@/modules/club-rules/application/club-rules";
import type { ClubSport } from "@/modules/club-rules/domain/rules";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { fullDay } from "@/modules/group-season/domain/words-of-days";
import { localDate, localTimeLabel } from "@/modules/habitual-use/domain/local-time";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { lockOrganizationForSaasMutation } from "@/modules/saas-billing/application/entitlement-service";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import { bookingKeySchema, canDo, type BookingAction, type BookingState, type BookingView, type ClubBooking, type CreateBooking, type Experience } from "../domain/booking";
import { daysFor, dayOf, dressed, isFull, readPlaces, SHOWN, type Places } from "./offer";
import { isTrialBookingInstalled, isTrialBookingOffered } from "./storage";

const gone = () => new OperationalError("NOT_FOUND", "Esta reserva ya no existe.", 404);
const taken = () => new OperationalError("CAPACITY_FULL", "Ese día se acaba de llenar. Elige otro.", 409);
const changed = () => new OperationalError("VERSION_CONFLICT", "Tu reserva ha cambiado. Recarga la página para ver cómo está.", 409);
export const unavailable = () => new OperationalError("FEATURE_NOT_AVAILABLE", "Ahora mismo no se puede reservar por aquí. Escribe al club.", 503);

/** One email cannot fill the classes of a club. */
const MOST_OPEN = 3;

/** Whoever books, moves, waits or is offered a place in a group goes one after the other. */
async function lockGroup(tx: TransactionClient, organizationId: string, groupId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:trial-booking:${groupId}`.toLowerCase()}, 0))`);
}
const untilOf = (now: Date, hold: number) => new Date(now.getTime() + hold * 3_600_000).toISOString();

export interface Created {
  requestId: string;
  bookingId: string;
  state: BookingState;
  replayed: boolean;
}

/**
 * Writes who asks and what they want. It holds no place yet: anybody can type any address, so it counts when somebody presses in the email.
 * The key goes only in that email. `organizationId` is the one of the link, already looked for.
 */
export async function createBooking(organizationId: string, { sport, experience, want, ...request }: CreateBooking, now = new Date()): Promise<Created> {
  if (!(await isTrialBookingOffered())) throw unavailable();
  const rules = await readTrialRules(organizationId);
  const groupId = want.kind === "talk" ? null : want.groupId.toLowerCase();
  const group = groupId === null ? null : rules.groups.find(({ id }) => id === groupId);
  if (group === undefined || (group && !group.on)) throw taken();

  return withoutPersonalData("Guardar una clase de prueba", () => db.transaction(async (tx) => {
    if (groupId) await lockGroup(tx, organizationId, groupId);
    // The same sent again, because the first answer got lost, gets what it got.
    const before = await tx.execute(sql`
      select booking.request_id::text as "requestId", booking.id::text as "bookingId", booking.state
      from zaltyko.trial_bookings as booking
      join zaltyko.admission_requests as asked on asked.organization_id = booking.organization_id and asked.id = booking.request_id
      where asked.organization_id = ${organizationId}::uuid and asked.submission_id = ${request.submissionId}::uuid and asked.contact_email = ${request.contactEmail}
    `);
    if (before.rows[0]) return { ...(before.rows[0] as unknown as Omit<Created, "replayed">), replayed: true };

    const places = groupId ? (await readPlaces(tx, organizationId, now, [groupId])).get(groupId) : null;
    if (groupId && !places) throw taken();
    const state: BookingState = want.kind === "talk" ? "talk" : "sent";
    let sessionId: string | null = null;
    if (want.kind === "book") {
      const day = isFull(places!) ? undefined : daysFor(places!, group!.most).find((one) => one.sessionId === want.sessionId.toLowerCase());
      if (!day) throw taken();
      sessionId = day.sessionId;
    } else if (want.kind === "wait") {
      if (!isFull(places!)) throw new OperationalError("INVALID_STATE_TRANSITION", "Acaba de quedar sitio. Vuelve atrás y elige día.", 409);
    }
    const open = await tx.execute(sql`
      select count(*)::int as n from zaltyko.trial_bookings as booking
      join zaltyko.admission_requests as asked on asked.organization_id = booking.organization_id and asked.id = booking.request_id
      where asked.organization_id = ${organizationId}::uuid and asked.contact_email = ${request.contactEmail} and booking.state in ('sent', 'talk', 'asked', 'booked', 'waiting', 'offered', 'accepted')
        and asked.status in ('new', 'contacted') and booking.created_at > ${now.toISOString()}::timestamptz - interval '30 days'
    `);
    if (Number(open.rows[0]?.n) >= MOST_OPEN) throw new OperationalError("ASKED_TOO_OFTEN", "Con ese correo ya hay varias pruebas pedidas. Escribe al club y lo vemos.", 429);

    const { requestId } = await submitTrialRequestInTx(tx, { ...request, locationId: places?.locationId ?? null, message: null }, now);
    const key = randomBytes(16).toString("hex");
    const { rows } = await tx.execute(sql`
      insert into zaltyko.trial_bookings (organization_id, request_id, group_id, session_id, sport, experience, state, key, turn_at, mail)
      values (${organizationId}::uuid, ${requestId}::uuid, ${groupId}::uuid, ${sessionId}::uuid, ${group?.sport ?? sport}, ${experience}, ${state}, ${key}, ${now.toISOString()}::timestamptz,
        ${state === "talk" ? null : "prove"})
      returning id::text as id
    `);
    return { requestId, bookingId: (rows[0] as { id: string }).id, state, replayed: false };
  }));
}

interface Row {
  id: string;
  organizationId: string;
  requestId: string;
  groupId: string | null;
  sessionId: string | null;
  state: BookingState;
  offeredUntil: string | null;
  name: string;
  club: string;
  currency: string;
  timezone: string;
  group: string | null;
  place: string;
  manySites: boolean;
  date: string | null;
  time: string | null;
  begun: boolean;
  discarded: boolean;
}
/** A booking by its key, with nobody's name but the gymnast's. A request whose data was erased opens nothing. */
async function readByKey(executor: Pick<TransactionClient, "execute">, key: string, now: Date, lock = false): Promise<Row | null> {
  const parsed = bookingKeySchema.safeParse(key);
  if (!parsed.success) return null;
  const { rows } = await executor.execute(sql`
    select booking.id::text as id, booking.organization_id::text as "organizationId", booking.request_id::text as "requestId", booking.group_id::text as "groupId",
      booking.session_id::text as "sessionId", booking.state, booking.offered_until::text as "offeredUntil", request.athlete_given_name as name, club.name as club,
      club.default_currency as currency, site.timezone, academy_group.name as "group", site.name as place,
      (select count(*) > 1 from zaltyko.locations as other where other.organization_id = booking.organization_id and other.is_active) as "manySites",
      to_char(session.starts_at at time zone site.timezone, 'YYYY-MM-DD') as date, to_char(session.starts_at at time zone site.timezone, 'HH24:MI') as time,
      coalesce(session.starts_at <= ${now.toISOString()}::timestamptz, false) as begun, request.status = 'declined' as discarded
    from zaltyko.trial_bookings as booking
    join zaltyko.admission_requests as request on request.organization_id = booking.organization_id and request.id = booking.request_id and request.anonymized_at is null
    join zaltyko.organizations as club on club.id = booking.organization_id and club.status::text in ('trial', 'active')
    join zaltyko.locations as site on site.organization_id = booking.organization_id and site.id = request.location_id
    left join zaltyko.groups as academy_group on academy_group.organization_id = booking.organization_id and academy_group.id = booking.group_id
    left join zaltyko.sessions as session on session.organization_id = booking.organization_id and session.id = booking.session_id
    where booking.key = ${parsed.data} ${lock ? sql`for update of booking` : sql``}
  `);
  return (rows[0] as unknown as Row | undefined) ?? null;
}
const momentText = (value: string, timezone: string) => {
  const at = new Date(value);
  return `${fullDay(localDate(at, timezone))} a las ${localTimeLabel(at, timezone)}`;
};

/** The page of a booking. It only reads: a mail reader that opens the link changes nothing. */
export async function readBooking(key: string, now = new Date()): Promise<BookingView | null> {
  if (!(await isTrialBookingOffered())) return null;
  return withoutPersonalData("Leer una clase de prueba", () => viewOf(key, now));
}
async function viewOf(key: string, now: Date): Promise<BookingView | null> {
  const row = await readByKey(db, key, now);
  if (!row) return null;
  const [rules, looks, places] = await Promise.all([
    readTrialRules(row.organizationId),
    getAcademyLooks(row.organizationId),
    row.groupId ? readPlaces(db, row.organizationId, now, [row.groupId]) : new Map<string, Places>(),
  ]);
  const at = row.groupId ? places.get(row.groupId) : undefined;
  const group = rules.groups.find(({ id }) => id === row.groupId);
  const look = row.groupId ? looks.get(row.groupId) : undefined;
  const free = at && group?.on && !row.begun && !isFull(at) ? at.days.filter(({ tries }) => tries < group.most) : [];
  const late = row.state === "offered" && row.offeredUntil !== null && Date.parse(row.offeredUntil) <= now.getTime();
  return {
    key: key.trim().toLowerCase(), club: row.club, name: row.name, hold: rules.hold,
    // The round that passes the place on may not have gone by yet.
    state: late ? "passed" : row.state,
    group: row.group && look ? { name: row.group, look: dressed(look, group?.sport ?? null), hours: at?.slots.length ? hours(at) : "", place: row.manySites ? row.place : null } : null,
    day: row.sessionId && row.date && row.time ? dayOf({ sessionId: row.sessionId, date: row.date, time: row.time }, localDate(now, row.timezone)) : null,
    over: row.begun,
    until: row.offeredUntil && !late ? momentText(row.offeredUntil, row.timezone) : null,
    bring: group?.sport ? rules.bring[group.sport] || null : null,
    price: rules.cents ? money(rules.cents, row.currency) : null,
    open: row.state !== "sent" || row.sessionId === null || free.some(({ sessionId }) => sessionId === row.sessionId),
    others: canDo("move", row.state) && row.sessionId ? free.filter(({ sessionId }) => sessionId !== row.sessionId).slice(0, SHOWN).map((day) => dayOf(day, at!.today)) : [],
  };
}

/** What the family decides from its page. `proved`: it has just said that the email is theirs, so the club hears of it now. */
export async function actOnBooking(key: string, action: BookingAction, now = new Date()): Promise<{ bookingId: string; requestId: string; state: BookingState; proved: boolean }> {
  if (!(await isTrialBookingOffered())) throw unavailable();
  return withoutPersonalData("Cambiar una clase de prueba", () => act(key, action, now));
}
async function act(key: string, action: BookingAction, now: Date): Promise<{ bookingId: string; requestId: string; state: BookingState; proved: boolean }> {
  const found = await readByKey(db, key, now);
  if (!found) throw gone();
  const rules = await readTrialRules(found.organizationId);
  const at = now.toISOString();

  const { state, proved } = await db.transaction(async (tx): Promise<{ state: BookingState; proved: boolean }> => {
    if (found.groupId) await lockGroup(tx, found.organizationId, found.groupId);
    const row = await readByKey(tx, key, now, true);
    if (!row) throw gone();
    if (row.discarded || !canDo(action.action, row.state) || (row.begun && ["sent", "asked", "booked"].includes(row.state))) throw changed();
    if (action.action === "accept" && Date.parse(row.offeredUntil!) <= now.getTime()) throw new OperationalError("INVALID_STATE_TRANSITION", "La plaza ya ha pasado a otra familia. Puedes volver a la lista.", 409);
    let next: BookingState = action.action === "cancel" ? "cancelled" : action.action === "accept" ? "accepted" : "waiting";
    let sessionId = row.sessionId;
    if (action.action === "move") {
      // It would only be another round of the same.
      if (row.state !== "sent" && action.sessionId.toLowerCase() === row.sessionId) throw changed();
      const group = rules.groups.find(({ id }) => id === row.groupId);
      const places = (await readPlaces(tx, row.organizationId, now, [row.groupId!])).get(row.groupId!);
      const day = places && group?.on && !isFull(places) ? places.days.find((one) => one.sessionId === action.sessionId.toLowerCase() && one.tries < group.most) : undefined;
      if (!day) throw taken();
      next = rules.auto ? "booked" : "asked";
      sessionId = day.sessionId;
    }
    await tx.execute(sql`
      update zaltyko.trial_bookings set state = ${next}::text, session_id = ${next === "cancelled" || next === "waiting" ? null : sessionId}::uuid, offered_until = null, reminded_at = null,
        turn_at = case when ${next}::text in ('accepted', 'waiting') then ${at}::timestamptz else turn_at end,
        mail = null, version = version + 1, updated_at = now()
      where id = ${row.id}::uuid
    `);
    return { state: next, proved: row.state === "sent" && next !== "cancelled" };
  });
  // What they leave is for the next one in the line, and there may be a place already for whoever enters it.
  if ((state === "cancelled" || state === "waiting") && found.groupId) await passPlaces(found.organizationId, found.groupId, now);
  return { bookingId: found.id, requestId: found.requestId, state, proved };
}

/** Offers the places that are free to who waits, in order, and takes back the ones that nobody answered. Returns how many it offered. */
export async function passPlaces(organizationId: string, groupId: string, now = new Date()): Promise<number> {
  const rules = await readTrialRules(organizationId);
  const group = rules.groups.find(({ id }) => id === groupId);
  const at = now.toISOString();
  return db.transaction(async (tx) => {
    await lockGroup(tx, organizationId, groupId);
    await tx.execute(sql`
      update zaltyko.trial_bookings set state = 'passed', offered_until = null, mail = null, version = version + 1, updated_at = now()
      where organization_id = ${organizationId}::uuid and group_id = ${groupId}::uuid and state = 'offered' and offered_until <= ${at}::timestamptz
    `);
    // The club has closed it to new people: who waits goes on waiting, and nobody is told that there is a place.
    if (!group?.wanted) return 0;
    const places = (await readPlaces(tx, organizationId, now, [groupId])).get(groupId);
    if (!places?.waiting) return 0;
    const free = places.capacity === null ? places.waiting : Math.max(0, places.capacity - places.taken);
    if (!free) return 0;
    const { rows } = await tx.execute(sql`
      update zaltyko.trial_bookings set state = 'offered', offered_until = ${untilOf(now, rules.hold)}::timestamptz, mail = 'offered', version = version + 1, updated_at = now()
      -- Asked again of the row itself: the club may be discarding it at this moment.
      where state = 'waiting' and id in (select next.id from zaltyko.trial_bookings as next
        where next.organization_id = ${organizationId}::uuid and next.group_id = ${groupId}::uuid and next.state = 'waiting'
        order by next.turn_at, next.id limit ${free})
      returning id
    `);
    return rows.length;
  });
}

/** Whoever runs that site says yes to a trial that waited for her. */
export async function confirmBooking({ scope, userId, requestId, version }: { scope: OwnerScope; userId: string; requestId: string; /** The one she saw: the family may have changed the day. */ version: number }, now = new Date()): Promise<string> {
  if (!(await isTrialBookingOffered())) throw unavailable();
  const organizationId = scope.organization.id;
  return db.transaction(async (tx) => {
    // The academy first, as everywhere: whoever discards the same request takes them in that order.
    await lockOrganizationForSaasMutation(tx, organizationId);
    const { rows } = await tx.execute(sql`
      update zaltyko.trial_bookings as booking set state = 'booked', mail = 'booked', version = booking.version + 1, updated_at = now()
      from zaltyko.admission_requests as request, zaltyko.sessions as session
      where booking.organization_id = ${organizationId}::uuid and booking.request_id = ${requestId}::uuid and booking.state = 'asked' and booking.version = ${version}
        and request.organization_id = booking.organization_id and request.id = booking.request_id and request.status in ('new', 'contacted')
        and request.location_id = any(${sqlUuidArray(scope.locations.map(({ id }) => id))})
        and session.organization_id = booking.organization_id and session.id = booking.session_id and session.status = 'scheduled' and session.starts_at > ${now.toISOString()}::timestamptz
      returning booking.id::text as id, request.location_id::text as "locationId", booking.version
    `);
    const done = rows[0] as { id: string; locationId: string; version: number } | undefined;
    if (!done) throw new OperationalError("VERSION_CONFLICT", "Esta prueba ha cambiado. Recarga la página para ver cómo está.", 409);
    await appendAuditEntry(tx, {
      organizationId, locationId: done.locationId, actorUserId: userId, action: "trial_booking.confirmed", targetType: "admission_request", targetId: requestId,
      idempotencyKey: `trial-booking:${done.id}:v${done.version}`, after: { state: "booked" },
    });
    return done.id;
  });
}

/** The club discards a request: its day or its place are free again, and the family is told. Inside the transaction that discards it. */
export async function dropBookingInTx(tx: TransactionClient, organizationId: string, requestId: string): Promise<{ bookingId: string; groupId: string | null } | null> {
  if (!(await isTrialBookingOffered())) return null;
  const { rows } = await tx.execute(sql`
    update zaltyko.trial_bookings as booking set state = 'dropped', session_id = null, offered_until = null, version = version + 1, updated_at = now(),
      mail = case when booking.state in ('waiting', 'offered', 'accepted') then 'dropped'
        when booking.state in ('asked', 'booked') and exists (select 1 from zaltyko.sessions as session where session.organization_id = booking.organization_id
          and session.id = booking.session_id and session.starts_at > now()) then 'dropped' end
    where organization_id = ${organizationId}::uuid and request_id = ${requestId}::uuid and state in ('sent', 'talk', 'asked', 'booked', 'waiting', 'offered', 'accepted', 'passed')
    returning id::text as "bookingId", group_id::text as "groupId"
  `);
  return (rows[0] as { bookingId: string; groupId: string | null } | undefined) ?? null;
}

/** The club has made its record: it no longer waits for anything here. A trial that is booked and a place that it wants go on. */
export async function closeBookingInTx(tx: TransactionClient, organizationId: string, requestId: string): Promise<void> {
  if (!(await isTrialBookingOffered())) return;
  await tx.execute(sql`
    update zaltyko.trial_bookings set state = 'dropped', session_id = null, offered_until = null, mail = null, version = version + 1, updated_at = now()
    where organization_id = ${organizationId}::uuid and request_id = ${requestId}::uuid and state in ('sent', 'talk', 'asked', 'waiting', 'offered', 'passed')
  `);
}

/** The data of a request is erased: neither its address stays in the log of emails nor anything goes out to it. */
export async function eraseBookingMailsInTx(tx: TransactionClient, organizationId: string, requestId: string): Promise<void> {
  if (!(await isTrialBookingInstalled(tx))) return;
  const { rows } = await tx.execute(sql`
    update zaltyko.trial_bookings set mail = null where organization_id = ${organizationId}::uuid and request_id = ${requestId}::uuid returning id::text as id
  `);
  for (const { id } of rows as Array<{ id: string }>) await tx.execute(sql`delete from public.email_logs where starts_with(idempotency_key, ${`email:trial-booking:${id}:`}) or starts_with(metadata ->> 'dedupeKey', ${`trial-booking:${id}:`})`);
}

/** What there is booked for some requests, for the list of the club. `requestIds` are of requests that the caller may see. */
export async function readClubBookings(organizationId: string, requestIds: readonly string[], now = new Date()): Promise<Map<string, ClubBooking>> {
  if (!requestIds.length || !(await isTrialBookingOffered())) return new Map();
  const { rows } = await db.execute(sql`
    select booking.request_id::text as "requestId", booking.state, booking.sport, booking.experience, booking.version, booking.offered_until::text as "offeredUntil", academy_group.name as "group", site.timezone,
      session.starts_at::text as "startsAt"
    from zaltyko.trial_bookings as booking
    join zaltyko.admission_requests as request on request.organization_id = booking.organization_id and request.id = booking.request_id
    join zaltyko.locations as site on site.organization_id = booking.organization_id and site.id = request.location_id
    left join zaltyko.groups as academy_group on academy_group.organization_id = booking.organization_id and academy_group.id = booking.group_id
    left join zaltyko.sessions as session on session.organization_id = booking.organization_id and session.id = booking.session_id
    where booking.organization_id = ${organizationId}::uuid and booking.request_id = any(${sqlUuidArray([...requestIds])})
  `);
  type Found = { requestId: string; state: BookingState; sport: ClubSport | null; experience: Experience; version: number; offeredUntil: string | null; group: string | null; timezone: string; startsAt: string | null };
  return new Map((rows as unknown as Found[]).map((one) => [one.requestId, {
    state: one.state, group: one.group, sport: one.sport, experience: one.experience, version: Number(one.version),
    when: one.startsAt && momentText(one.startsAt, one.timezone), over: one.startsAt !== null && Date.parse(one.startsAt) <= now.getTime(),
    until: one.offeredUntil && momentText(one.offeredUntil, one.timezone),
  }]));
}

/** Who comes to try each of these classes, by the name that was written. `sessionIds` are of classes that the caller may see. */
export async function readVisitors(organizationId: string, sessionIds: readonly string[]): Promise<Map<string, string[]>> {
  if (!sessionIds.length || !(await isTrialBookingOffered())) return new Map();
  const { rows } = await db.execute(sql`
    select booking.session_id::text as id, array_agg(request.athlete_given_name order by booking.created_at) as names
    from zaltyko.trial_bookings as booking
    join zaltyko.admission_requests as request on request.organization_id = booking.organization_id and request.id = booking.request_id and request.anonymized_at is null
    where booking.organization_id = ${organizationId}::uuid and booking.state = 'booked' and booking.session_id = any(${sqlUuidArray([...sessionIds])})
    group by booking.session_id
  `);
  return new Map((rows as Array<{ id: string; names: string[] }>).map(({ id, names }) => [id, names]));
}
