import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import type { ClubSport } from "@/modules/club-rules/domain/rules";
import { plus } from "@/modules/group-season/domain/dates";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { mayRunCamps } from "../config";
import { CAMP_AHEAD_DAYS, campCount, type Camp, type CampCommand, type CampInput, type ClubSignup, type SignupCommand } from "../domain/camp";
import { proposeCamp, type CampProposal } from "../domain/proposal";
import { CAMP_COLUMNS, clockOf, forgetMails, NOBODY, readCampRow, readSignups, todayOf } from "./read";
import { areCampsOffered } from "./storage";

export const campsOff = () => new OperationalError("FEATURE_NOT_AVAILABLE", "Los campus no están disponibles ahora.", 503);
const gone = () => new OperationalError("NOT_FOUND", "Este campus ya no existe.", 404);
const changed = () => new OperationalError("VERSION_CONFLICT", "Alguien ha cambiado este campus. Recarga la página para ver cómo está.", 409);
const tooFar = (startsOn: string, today: string) => startsOn > plus(today, CAMP_AHEAD_DAYS);
const farAway = () => new OperationalError("INVALID_DATE_RANGE", "Elige una semana de este curso o del que viene.", 400);
/** A club does not need more at once, and each one is a public page. */
const MOST_ALIVE = 12;

/** Whoever runs the whole club, with the camps on. The routes and the pages ask here. */
export async function requireCamps(scope: OwnerScope): Promise<string> {
  if (!(await areCampsOffered())) throw campsOff();
  if (!mayRunCamps(scope.member)) throw new OperationalError("FORBIDDEN", "Los campus los lleva la dirección del club.", 403);
  return scope.organization.id;
}
const settingsOf = async (organizationId: string) => {
  const { rows } = await db.execute(sql`select country_code as country, default_currency as currency, ${clockOf(sql`club.id`)} as timezone from zaltyko.organizations as club where id = ${organizationId}::uuid`);
  return rows[0] as { country: string; currency: string; timezone: string };
};

export interface CampSummary extends Pick<Camp, "id" | "sport" | "name" | "startsOn" | "endsOn" | "status" | "decideOn"> {
  count: ReturnType<typeof campCount>;
  /** The day of deciding has come and nobody has said anything. */
  due: boolean;
  over: boolean;
}
const summary = (camp: Camp, signups: readonly ClubSignup[], today: string): CampSummary => ({
  id: camp.id, sport: camp.sport, name: camp.name, startsOn: camp.startsOn, endsOn: camp.endsOn, status: camp.status, decideOn: camp.decideOn,
  count: campCount(camp, signups), due: camp.status === "open" && today >= camp.decideOn && today < camp.startsOn, over: today > camp.endsOn,
});

/** The camps of the club, and what a new one would be in each sport. */
export async function listCamps(scope: OwnerScope, now = new Date()): Promise<{ camps: CampSummary[]; proposals: Record<ClubSport, CampProposal>; currency: string; country: string; today: string }> {
  const organizationId = await requireCamps(scope);
  const [{ country, currency, timezone }, { rows }] = await Promise.all([
    settingsOf(organizationId),
    db.execute(sql`
      select ${CAMP_COLUMNS}, coalesce((select jsonb_agg(jsonb_build_object('state', one.state, 'paidOn', one.paid_on)) from zaltyko.camp_signups as one
        where one.organization_id = camp.organization_id and one.camp_id = camp.id), '[]'::jsonb) as signups
      from zaltyko.camps as camp where camp.organization_id = ${organizationId}::uuid order by camp.starts_on desc, camp.created_at desc limit 60
    `),
  ]);
  const today = todayOf({ timezone }, now);
  const propose = (sport: ClubSport) => proposeCamp(sport, country, currency, today);
  return {
    camps: (rows as unknown as Array<Camp & { signups: ClubSignup[] }>).map(({ signups, ...camp }) => summary(camp, signups, today)),
    proposals: { gaf: propose("gaf"), gam: propose("gam"), gr: propose("gr") }, currency, country, today,
  };
}

export async function getCamp(scope: OwnerScope, campId: string, now = new Date()): Promise<{ camp: Camp; signups: ClubSignup[]; summary: CampSummary; proposal: CampProposal; today: string; country: string } | null> {
  const organizationId = await requireCamps(scope);
  const row = await readCampRow(db, sql`camp.organization_id = ${organizationId}::uuid and camp.id = ${campId}::uuid`);
  if (!row) return null;
  const signups = await withoutPersonalData("Leer quién va al campus", () => readSignups(db, organizationId, campId));
  const { organizationId: _own, club: _club, country, timezone: _clock, inside: _in, waiting: _waiting, ...camp } = row;
  const today = todayOf(row, now);
  return { camp, signups, summary: summary(camp, signups, today), proposal: proposeCamp(camp.sport, country, camp.currency, today), today, country };
}

const valuesOf = (camp: CampInput) => ({
  sport: sql`${camp.sport}`, name: sql`${camp.name}`, place: sql`${camp.place}`, starts_on: sql`${camp.startsOn}::date`, ends_on: sql`${camp.endsOn}::date`, opens_at_local: sql`${camp.opensAt}::time`, closes_at_local: sql`${camp.closesAt}::time`,
  decide_on: sql`${camp.decideOn}::date`, price_cents: sql`${camp.priceCents}::int`, cost_cents: sql`${camp.costCents}::int`, places: sql`${camp.places}::int`, minimum: sql`${camp.minimum}::int`, age_from: sql`${camp.ageFrom}::int`,
  age_to: sql`${camp.ageTo}::int`, bring: sql`${camp.bring}`, outsiders: sql`${camp.outsiders}::boolean`, shows_plan: sql`${camp.showsPlan}::boolean`, day: sql`${JSON.stringify(camp.day)}::jsonb`, week: sql`${JSON.stringify(camp.week)}::jsonb`,
});
const joined = (parts: ReturnType<typeof sql>[]) => sql.join(parts, sql`, `);

export async function createCamp({ scope, userId, clientRequestId, camp }: { scope: OwnerScope; userId: string; clientRequestId: string; camp: CampInput }, now = new Date()): Promise<string> {
  const organizationId = await requireCamps(scope);
  const { currency, timezone } = await settingsOf(organizationId);
  if (camp.startsOn <= todayOf({ timezone }, now)) throw new OperationalError("INVALID_DATE_RANGE", "Elige una semana que no haya empezado.", 400);
  if (tooFar(camp.startsOn, todayOf({ timezone }, now))) throw farAway();
  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, `camp:${clientRequestId}`);
    const before = await tx.execute(sql`select id::text as id from zaltyko.camps where organization_id = ${organizationId}::uuid and client_request_id = ${clientRequestId}::uuid`);
    if (before.rows[0]) return (before.rows[0] as { id: string }).id;
    const alive = await tx.execute(sql`select count(*)::int as n from zaltyko.camps where organization_id = ${organizationId}::uuid and status <> 'cancelled' and ends_on >= ${todayOf({ timezone }, now)}::date`);
    if (Number(alive.rows[0]?.n) >= MOST_ALIVE) throw new OperationalError("CAPACITY_FULL", "Hay muchos campus abiertos a la vez. Cancela alguno antes de abrir otro.", 409);
    const values = valuesOf(camp);
    const { rows } = await tx.execute(sql`
      insert into zaltyko.camps (organization_id, client_request_id, currency, token, ${joined(Object.keys(values).map((name) => sql.raw(name)))})
      values (${organizationId}::uuid, ${clientRequestId}::uuid, ${currency}, ${randomBytes(16).toString("hex")}, ${joined(Object.values(values))})
      returning id::text as id
    `);
    const { id } = rows[0] as { id: string };
    await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: userId, action: "camp.published", targetType: "camp", targetId: id, idempotencyKey: `camp:${id}:published`, after: { startsOn: camp.startsOn, priceCents: camp.priceCents, places: camp.places } });
    return id;
  });
}

/** Whoever waits gets the places that are free, in order. Nobody pays until it is sure, so they are in and may say no. */
export async function fillPlaces(tx: TransactionClient, organizationId: string, campId: string): Promise<string[]> {
  const { rows } = await tx.execute(sql`
    update zaltyko.camp_signups set state = 'in', mail = 'place', version = version + 1, updated_at = now()
    where organization_id = ${organizationId}::uuid and state = 'waiting' and id in (
      select next.id from zaltyko.camp_signups as next where next.organization_id = ${organizationId}::uuid and next.camp_id = ${campId}::uuid and next.state = 'waiting' order by next.turn_at, next.id
      limit greatest(0, (select camp.places from zaltyko.camps as camp where camp.id = ${campId}::uuid and camp.organization_id = ${organizationId}::uuid)
        - (select count(*)::int from zaltyko.camp_signups as inside where inside.organization_id = ${organizationId}::uuid and inside.camp_id = ${campId}::uuid and inside.state = 'in')))
    returning id::text as id
  `);
  return (rows as Array<{ id: string }>).map(({ id }) => id);
}
/** Whoever signs up, leaves or changes a camp goes one after the other. */
export async function lockCamp(tx: TransactionClient, organizationId: string, campId: string) {
  await tx.execute(sql`select 1 from zaltyko.camps where organization_id = ${organizationId}::uuid and id = ${campId}::uuid for update`);
  return readCampRow(tx, sql`camp.organization_id = ${organizationId}::uuid and camp.id = ${campId}::uuid`);
}

/** Changes it, says that it goes ahead or calls it off. The families that are in hear of it. Returns who has an email to get. */
export async function commandCamp({ scope, userId, campId, command }: { scope: OwnerScope; userId: string; campId: string; command: CampCommand }, now = new Date()): Promise<string[]> {
  const organizationId = await requireCamps(scope);
  return withoutPersonalData("Cambiar el campus", () => db.transaction(async (tx) => {
    const row = await lockCamp(tx, organizationId, campId);
    if (!row) throw gone();
    if (row.version !== command.version) throw changed();
    const today = todayOf(row, now);
    if (row.status === "cancelled") throw new OperationalError("INVALID_STATE_TRANSITION", "Este campus está cancelado.", 409);
    if (today > row.endsOn) throw new OperationalError("INVALID_STATE_TRANSITION", "Este campus ya ha pasado.", 409);
    const tell = async (mail: "going" | "off" | "changed", states: string[]) =>
      ((await tx.execute(sql`
        update zaltyko.camp_signups set mail = case when ${mail}::text = 'changed' and mail in ('going', 'place') then mail else ${mail}::text end, version = version + 1, updated_at = now()
        where organization_id = ${organizationId}::uuid and camp_id = ${campId}::uuid and state in (${sql.join(states.map((state) => sql`${state}`), sql`, `)}) and given_name is not null returning id::text as id
      `)).rows as Array<{ id: string }>).map(({ id }) => id);
    const save = async (set: ReturnType<typeof sql>, action: string, after: Record<string, unknown>) => {
      await tx.execute(sql`update zaltyko.camps set ${set}, version = version + 1, updated_at = now() where organization_id = ${organizationId}::uuid and id = ${campId}::uuid`);
      await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: userId, action, targetType: "camp", targetId: campId, idempotencyKey: `camp:${campId}:v${row.version + 1}`, after });
    };
    if (command.action === "go") {
      if (row.status === "going") throw changed();
      if (!row.inside) throw new OperationalError("INVALID_STATE_TRANSITION", "Todavía no hay nadie apuntado.", 409);
      await save(sql`status = 'going'`, "camp.going", { inside: row.inside });
      return tell("going", ["in"]);
    }
    if (command.action !== "change") {
      await save(sql`status = 'cancelled'`, "camp.cancelled", { inside: row.inside });
      await tx.execute(sql`update zaltyko.camp_signups set mail = null where organization_id = ${organizationId}::uuid and camp_id = ${campId}::uuid and state = 'sent'`);
      return tell("off", ["in", "waiting"]);
    }
    const { camp } = command;
    if (camp.sport !== row.sport) throw new OperationalError("INVALID_RELATION", "La disciplina no se cambia: haz otro campus.", 400);
    if (camp.places < row.inside) throw new OperationalError("INVALID_RELATION", `Ya hay ${row.inside} dentro: no puede haber menos plazas.`, 400);
    // What has begun does not move, and nothing moves to a week that has gone.
    if (camp.startsOn !== row.startsOn && (today >= row.startsOn || camp.startsOn <= today)) throw new OperationalError("INVALID_DATE_RANGE", "Elige una semana que no haya empezado.", 400);
    if (tooFar(camp.startsOn, today)) throw farAway();
    await save(joined(Object.entries(valuesOf(camp)).map(([name, value]) => sql`${sql.raw(name)} = ${value}`)), "camp.changed", { startsOn: camp.startsOn, priceCents: camp.priceCents, places: camp.places });
    // Only what makes a family think again: the days, the hours, where and how much.
    const matters = (["startsOn", "endsOn", "opensAt", "closesAt", "place", "priceCents"] as const).some((key) => camp[key] !== row[key]);
    const told = matters ? await tell("changed", ["in", "waiting"]) : [];
    // After it, so that whoever gets a place now hears of the place, which says it all.
    return [...new Set([...told, ...(today < camp.startsOn ? await fillPlaces(tx, organizationId, campId) : [])])];
  }));
}

/** The club writes down who has paid, takes somebody out, or forgets who is already out because they ask for it. Returns who has an email to get. */
export async function commandSignup({ scope, userId, campId, signupId, action }: { scope: OwnerScope; userId: string; campId: string; signupId: string; action: SignupCommand }, now = new Date()): Promise<string[]> {
  const organizationId = await requireCamps(scope);
  return withoutPersonalData("Cambiar quién va al campus", () => db.transaction(async (tx) => {
    const row = await lockCamp(tx, organizationId, campId);
    if (!row) throw gone();
    const one = sql`organization_id = ${organizationId}::uuid and camp_id = ${campId}::uuid and id = ${signupId}::uuid`;
    // Paid or not is of no email: the number stays, or one that is going out now would go again.
    const { rows } = action === "erase"
      ? await tx.execute(sql`update zaltyko.camp_signups set ${NOBODY}, paid_on = null where ${one} and state in ('out', 'sent') and given_name is not null returning id::text as id`)
      : action === "remove"
      ? await tx.execute(sql`update zaltyko.camp_signups set state = 'out', mail = case when state <> 'sent' and given_name is not null and ${row.status !== "cancelled" && todayOf(row, now) <= row.endsOn}::boolean then 'removed' end,
          version = version + 1, updated_at = now() where ${one} and state <> 'out' returning id::text as id`)
      : await tx.execute(sql`update zaltyko.camp_signups set paid_on = ${action === "paid" ? todayOf(row, now) : null}::date, updated_at = now()
          where ${one} and state <> 'sent' and (paid_on is null) = ${action === "paid"} returning id::text as id`);
    const done = rows[0] as { id: string } | undefined;
    if (!done) throw changed();
    if (action === "erase") await forgetMails(tx, [done.id]);
    await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: userId, action: `camp_signup.${action}`, targetType: "camp_signup", targetId: signupId, idempotencyKey: `camp-signup:${signupId}:${randomUUID()}` });
    if (action !== "remove") return [];
    return [done.id, ...(row.status !== "cancelled" && todayOf(row, now) < row.startsOn ? await fillPlaces(tx, organizationId, campId) : [])];
  }));
}

/** For «Hoy»: the camp whose day of deciding has come. */
export async function campToDecide(scope: OwnerScope, now = new Date()): Promise<{ id: string; name: string; in: number; minimum: number } | null> {
  if (!mayRunCamps(scope.member) || !(await areCampsOffered())) return null;
  const { rows } = await db.execute(sql`
    select camp.id::text as id, camp.name, camp.minimum, (select count(*)::int from zaltyko.camp_signups as one where one.organization_id = camp.organization_id and one.camp_id = camp.id and one.state = 'in') as "in"
    from zaltyko.camps as camp, lateral (select (${now.toISOString()}::timestamptz at time zone ${clockOf(sql`camp.organization_id`)})::date as today) as clock
    where camp.organization_id = ${scope.organization.id}::uuid and camp.status = 'open' and camp.decide_on <= clock.today and camp.starts_on > clock.today
    order by camp.starts_on, camp.id limit 1
  `);
  return (rows[0] as { id: string; name: string; in: number; minimum: number } | undefined) ?? null;
}
