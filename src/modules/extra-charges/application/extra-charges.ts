/**
 * What a club charges besides the month: enrolment, federation licence, competition, leotard or whatever it names.
 * Each one is an ordinary invoice of the ledger, so it is owed, paid, reminded and seen like the rest; `zaltyko.extra_charges` says
 * what each line is and whose. Always by hand: automatic collection is only for the month. Only owner and administrator, each site
 * checked by the ledger again.
 */
import { createHash } from "node:crypto";

import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { issueInvoiceInTransaction } from "@/modules/billing/application/ledger-service";
import { calendarDueDateToUtc } from "@/modules/billing/domain/calendar-due-date";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { directoryAccess, displayName, inSites } from "@/modules/owner-directory/application/access";
import { readCourse } from "@/modules/club-rules/application/club-rules";
import type { Course } from "@/modules/club-rules/domain/course";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import { appendAuditEntry, appendOutboxEvent, assertIdempotencyPayload, findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";
import { HARD_MAX_CENTS } from "@/modules/organizations/domain/currencies";
import { assertAmounts } from "@/modules/shared/application/assert-amounts";

import { AT_ONCE, cleanName, EXTRA_KINDS, EXTRA_LINE_TYPE, type ExtraGymnast, type ExtraKind, later, linesOf, MAX_CENTS, NAME_MAX } from "../domain/extra-charge";
import { readEnrolment } from "./enrolment";
import { readSisterPercents } from "@/modules/sister-discount/application/sister-discount";

import { isExtraChargesOffered } from "./extra-charge-storage";

type Executor = Pick<TransactionClient, "execute">;
const ROLES = ["owner", "admin"] as const;
const LAST_DAY = 366;

/** A thing the club has charged, by its name, whoever it was for. */
export interface ExtraThing {
  kind: ExtraKind;
  name: string;
  currency: string;
  families: number;
  paidFamilies: number;
  billedCents: number;
  outstandingCents: number;
  /** What the club has to pay the federation for these licences. Null when it was not written down for all of them. */
  federationCents: number | null;
}

export interface ExtraOptions {
  gymnasts: ExtraGymnast[];
  /** Who has each thing already, by its name in small letters. */
  has: Array<{ kind: ExtraKind; name: string; athleteIds: string[] }>;
  /** What the club calls the enrolment of this season, when it has already charged it: another name would charge everybody again. */
  enrolmentName?: string;
  /** The last price of each kind, to begin with. */
  last: Partial<Record<ExtraKind, { cents: number; federationCents: number | null }>>;
  currency: string;
  /** The one of the club: it says who was already here last season. */
  course: Course;
}

/** The sites of the screen: what she sees there is what she charges or takes back, and nothing of another site. Null: the whole club. */
export type Sites = string[] | null;
export function sitesOf(scope: OwnerScope): Sites {
  const { wholeAcademy, locationIds } = directoryAccess(scope);
  return wholeAcademy ? null : locationIds;
}
export const at = (sites: Sites) => (column: SQL): SQL => (sites ? sql`${column} = any(${sqlUuidArray(sites)})` : sql`true`);

export async function offered(): Promise<void> {
  if (!(await isExtraChargesOffered())) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede cobrar otra cosa.", 503);
}

/** Gymnasts of the club that are in a group, with who pays for them. Whoever pays is the main one or, if nobody is, the only one. */
export async function readGymnasts(executor: Executor, organizationId: string, where: { athletes?: SQL; site: (column: SQL) => SQL }): Promise<ExtraGymnast[]> {
  const org = sql`${organizationId}::uuid`;
  const result = await executor.execute(sql`
    select athlete.id::text as "athleteId", ${displayName(sql.raw("person"))} as name,
      place.group_ids as "groupIds", place.location_id::text as "locationId", family.id::text as "familyId",
      payer.id::text as "familyPayerId", payer.name as "payerName", coalesce(cardinality(homes.ids), 0) > 1 as "twoFamilies",
      least(place.since, (select min(class.starts_on) from zaltyko.enrollments as class
        where class.organization_id = athlete.organization_id and class.athlete_id = athlete.id))::text as since
    from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    join lateral (
      select jsonb_agg(academy_group.id order by lower(academy_group.name), academy_group.id) as group_ids,
        (array_agg(academy_group.location_id order by lower(academy_group.name), academy_group.id))[1] as location_id,
        (select min(ever.starts_on) from zaltyko.group_memberships as ever
          where ever.organization_id = athlete.organization_id and ever.athlete_id = athlete.id) as since
      from zaltyko.group_memberships as member
      join zaltyko.groups as academy_group on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id and academy_group.status = 'active'
      where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id
        and member.status in ('pending', 'active', 'paused') and ${where.site(sql`academy_group.location_id`)}
    ) as place on place.group_ids is not null
    cross join lateral (
      select array_agg(distinct home.id) as ids from zaltyko.family_members as member
      join zaltyko.families as home on home.organization_id = member.organization_id and home.id = member.family_id and home.is_active
      where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id and member.ends_on is null
    ) as homes
    -- In two homes nobody is chosen for them, as with the fee of the month.
    cross join lateral (select case when cardinality(homes.ids) = 1 then homes.ids[1] end as id) as family
    left join lateral (
      select one.id, one.name from (
        select payer.id, payer.is_primary, count(*) over () as several, ${displayName(sql.raw("adult"))} as name
        from zaltyko.family_payers as payer
        join zaltyko.guardians as guardian on guardian.organization_id = payer.organization_id and guardian.id = payer.guardian_id and guardian.is_active
        join zaltyko.people as adult on adult.organization_id = guardian.organization_id and adult.id = guardian.person_id
        where payer.organization_id = athlete.organization_id and payer.family_id = family.id and payer.ends_on is null
      ) as one where one.is_primary or one.several = 1
      order by one.is_primary desc, one.id limit 1
    ) as payer on true
    where athlete.organization_id = ${org} and athlete.is_active ${where.athletes ? sql`and athlete.id = any(${where.athletes})` : sql``}
    order by lower(person.given_name), lower(person.family_name), athlete.id
    limit 2000
  `);
  return result.rows as unknown as ExtraGymnast[];
}

export const currencyOf = async (executor: Executor, organizationId: string): Promise<string> =>
  ((await executor.execute(sql`select default_currency as currency from zaltyko.organizations where id = ${organizationId}::uuid`)).rows[0] as { currency: string }).currency;

/** Less in the enrolment for the sisters. By the month that comes: whoever has just joined pays her first fee then. */
export const enrolmentPercents = (executor: Executor, organizationId: string, today: string, familyIds: string[] | null) =>
  readSisterPercents(executor, organizationId, later(`${today.slice(0, 7)}-28`, 7).slice(0, 7), familyIds, { enrolment: true });

/** Null when it is not offered here. `scope` is already checked, and only owner and administrator get here. */
export async function getExtraOptions(scope: OwnerScope): Promise<ExtraOptions | null> {
  const access = directoryAccess(scope);
  if (!access.canSeeMoney || !(await isExtraChargesOffered())) return null;
  const org = sql`${access.organizationId}::uuid`;
  const [gymnasts, has, last, currency, course, enrolment] = await Promise.all([
    readGymnasts(db, access.organizationId, { site: (column) => inSites(access, column) }),
    db.execute(sql`
      select kind, lower(name) as name, jsonb_agg(athlete_id) as "athleteIds" from zaltyko.extra_charges
      where organization_id = ${org} group by kind, lower(name) order by max(created_at) desc limit 200
    `),
    db.execute(sql`
      select distinct on (extra.kind) extra.kind, line.unit_amount_cents::float8 as cents, extra.federation_cents as "federationCents"
      from zaltyko.extra_charges as extra
      join zaltyko.invoice_lines as line on line.organization_id = extra.organization_id and line.id = extra.invoice_line_id
      where extra.organization_id = ${org} and extra.kind in ('enrolment', 'licence')
      order by extra.kind, extra.created_at desc, line.unit_amount_cents desc
    `),
    currencyOf(db, access.organizationId),
    readCourse(db, access.organizationId),
    readEnrolment(db, access.organizationId, todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid")),
  ]);
  const here = new Set(gymnasts.map(({ athleteId }) => athleteId));
  const percents = await enrolmentPercents(db, access.organizationId, todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid"), null);
  return {
    gymnasts: gymnasts.map((one) => ({ ...one, ...(percents.has(one.athleteId) ? { percentOff: percents.get(one.athleteId) } : {}) })),
    ...(enrolment?.firstAt ? { enrolmentName: enrolment.name } : {}),
    has: (has.rows as unknown as ExtraOptions["has"]).map((thing) => ({ ...thing, athleteIds: thing.athleteIds.filter((id) => here.has(id)) })).filter(({ athleteIds }) => athleteIds.length),
    last: Object.fromEntries((last.rows as unknown as Array<{ kind: ExtraKind; cents: number; federationCents: number | null }>).map(({ kind, ...price }) => [kind, price])),
    currency,
    course,
  };
}

/** What has been charged besides the month and is still open or of these last two months, the newest first. */
export async function listExtraThings(scope: OwnerScope): Promise<ExtraThing[]> {
  const access = directoryAccess(scope);
  if (!access.canSeeMoney || !(await isExtraChargesOffered())) return [];
  const result = await db.execute(sql`
    with line as (
      select extra.kind, extra.name, extra.created_at, extra.federation_cents, charge.family_id, charge.currency, charge.amount_cents,
        greatest(charge.amount_cents - coalesce((select sum(allocation.amount_cents) from zaltyko.payment_allocations as allocation
          where allocation.organization_id = charge.organization_id and allocation.charge_id = charge.id), 0), 0) as outstanding
      from zaltyko.extra_charges as extra
      join zaltyko.charges as charge on charge.organization_id = extra.organization_id and charge.invoice_line_id = extra.invoice_line_id and charge.status <> 'void'
      where extra.organization_id = ${access.organizationId}::uuid and ${inSites(access, sql`charge.location_id`)}
    )
    select kind, (array_agg(name order by created_at desc))[1] as name, currency,
      count(distinct family_id)::int as families,
      (count(distinct family_id) - count(distinct family_id) filter (where outstanding > 0))::int as "paidFamilies",
      sum(amount_cents)::float8 as "billedCents", sum(outstanding)::float8 as "outstandingCents",
      case when kind = 'licence' and count(*) = count(federation_cents) then sum(federation_cents)::float8 end as "federationCents"
    from line group by kind, lower(name), currency
    having sum(outstanding) > 0 or max(created_at) > now() - interval '60 days'
    order by max(created_at) desc, lower(min(name)) limit 300
  `);
  return result.rows as unknown as ExtraThing[];
}

const actor = operationalActorSchema.strict();
/** What fits. The limit of the currency of the club comes with the club, in `prepareInTx`. */
const money = z.number().int().min(1).max(HARD_MAX_CENTS);
export const extraNameSchema = z.string().max(400).transform(cleanName).pipe(z.string().min(1).max(NAME_MAX).refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)));
const siteSchema = z.guid().nullable();
export const prepareExtraSchema = z
  .object({
    organizationId: z.guid(),
    /** The site chosen on the screen. Null: every one of hers. */
    locationId: siteSchema,
    kind: z.enum(EXTRA_KINDS),
    name: extraNameSchema,
    cents: money,
    returningCents: money.nullable(),
    federationCents: z.number().int().min(0).max(HARD_MAX_CENTS).nullable(),
    dueDate: z.iso.date(),
    athleteIds: z.array(z.guid()).min(1).max(AT_ONCE).refine((all) => new Set(all.map((id) => id.toLowerCase())).size === all.length),
    /** What she saw. If it is no longer that, somebody else changed something meanwhile. */
    expectedCents: z.number().int().min(1).max(HARD_MAX_CENTS * AT_ONCE),
  })
  .strict()
  .refine(({ kind, federationCents }) => kind === "licence" || federationCents === null);
/** From her scope, never from what the browser says. */
const sites = z.array(z.guid()).max(500).nullable();
const prepareCommand = prepareExtraSchema.and(z.object({ actor, sites, idempotencyKey: z.string().trim().min(8).max(120) }));

export const EVENT = "extra_charges.prepared";
export const changed = () => new OperationalError("QUOTE_STALE", "Algo ha cambiado mientras lo preparabas. Míralo otra vez.", 409);
const print = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export interface PreparedExtra {
  gymnasts: number;
  families: number;
  totalCents: number;
}

/** Writes down what each family owes for this. All or nothing, and asking twice for the same is the same request. */
export async function prepareExtraCharges(command: z.input<typeof prepareCommand>): Promise<PreparedExtra> {
  const input = prepareCommand.parse(command);
  await offered();
  return withoutPersonalData("Preparar otro cobro", () => db.transaction((tx) => prepareInTx(tx, input, { sisters: true })));
}

/** The same inside the caller's transaction, with everything it checks. */
export async function prepareInTx(tx: TransactionClient, input: z.output<typeof prepareCommand>, { each = false, sisters = false }: { /** An invoice for each gymnast, also between sisters. */ each?: boolean; /** The price is the one of the club, and the discount is still to be taken off. */ sisters?: boolean } = {}): Promise<PreparedExtra> {
  const { organizationId } = input;
  const org = sql`${organizationId}::uuid`;
  const { actor: who, idempotencyKey, sites: hers, ...asked } = input;
  const commandFingerprint = print({ ...asked, athleteIds: [...asked.athleteIds].map((id) => id.toLowerCase()).sort() });
  await lockCommand(tx, organizationId, idempotencyKey);

  const currency = await currencyOf(tx, organizationId);
  assertAmounts(currency, MAX_CENTS, asked.cents, asked.returningCents, asked.federationCents);
  const athletes = sqlUuidArray(asked.athleteIds);
  const found = await readGymnasts(tx, organizationId, { athletes, site: at(hers) });
  if (found.length !== asked.athleteIds.length) throw changed();
  // Each of their sites, before anything is said about them.
  for (const locationId of new Set(found.map((one) => one.locationId))) await assertOperationalAccess(tx, { organizationId, locationId, actor: who, allowedRoles: ROLES });

  const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
  if (prior) {
    assertIdempotencyPayload(prior.payload, { commandFingerprint });
    return { gymnasts: Number(prior.payload.gymnasts), families: Number(prior.payload.families), totalCents: Number(prior.payload.totalCents) };
  }

  const already = await tx.execute(sql`select 1 from zaltyko.extra_charges
    where organization_id = ${org} and kind = ${asked.kind} and lower(name) = lower(${asked.name}) and athlete_id = any(${athletes}) limit 1`);
  if (already.rows.length) throw changed();
  if (found.some(({ twoFamilies }) => twoFamilies)) throw changed();
  if (found.some((one) => !one.familyId || !one.familyPayerId)) throw new OperationalError("FAMILY_PAYER_REQUIRED", "Falta decir quién paga en alguna familia. Recarga la página.", 422);

  const zones = new Map(((await tx.execute(sql`select id::text as id, timezone from zaltyko.locations where organization_id = ${org}`)).rows as Array<{ id: string; timezone: string }>).map(({ id, timezone }) => [id, timezone]));
  const today = todayIn(zones.get(found[0]!.locationId)!);
  const latest = new Date(Date.parse(`${today}T00:00:00Z`) + LAST_DAY * 86_400_000).toISOString().slice(0, 10);
  if (asked.dueDate < today) throw new OperationalError("INVALID_DATE_RANGE", "Esa fecha ya ha pasado.", 422);
  if (asked.dueDate > latest) throw new OperationalError("INVALID_DATE_RANGE", "Esa fecha está muy lejos. Mira el año.", 422);
  if (sisters && asked.kind === "enrolment") {
    const percents = await enrolmentPercents(tx, organizationId, today, found.flatMap(({ familyId }) => familyId ?? []));
    for (const one of found) one.percentOff = percents.get(one.athleteId);
  }
  const cents = new Map(linesOf(found, asked, today, await readCourse(tx, organizationId)).map((line) => [line.athleteId, line.cents]));
  const totalCents = [...cents.values()].reduce((sum, one) => sum + one, 0);
  if (totalCents !== asked.expectedCents) throw changed();

  // One invoice for each family and site: its sisters together.
  const bills = new Map<string, ExtraGymnast[]>();
  for (const one of found) {
    const at = `${one.familyId} ${one.locationId}${each ? ` ${one.athleteId}` : ""}`;
    bills.set(at, [...(bills.get(at) ?? []), one]);
  }
  for (const [at, girls] of [...bills].sort(([one], [other]) => one.localeCompare(other))) {
    const { familyId, familyPayerId, locationId } = girls[0]!;
    const key = `extra:${print([idempotencyKey, at]).slice(0, 48)}`;
    const invoice = await issueInvoiceInTransaction(tx, {
      organizationId,
      locationId,
      familyId: familyId!,
      familyPayerId: familyPayerId!,
      reference: `COBRO-${today.replaceAll("-", "")}-${print([organizationId, key]).slice(0, 12).toUpperCase()}`,
      currency,
      dueAt: calendarDueDateToUtc(asked.dueDate, zones.get(locationId)!),
      idempotencyKey: key,
      actor: who,
      lines: girls.map(({ athleteId }) => ({ lineType: EXTRA_LINE_TYPE, quantity: 1, unitAmountCents: cents.get(athleteId)!, servicePeriodStart: today, servicePeriodEnd: today })),
    }, { collectionMode: "manual" });
    await tx.execute(sql`
      insert into zaltyko.extra_charges (organization_id, invoice_line_id, athlete_id, kind, name, federation_cents, created_by_member_id)
      select charge.organization_id, charge.invoice_line_id, item.athlete_id, ${asked.kind}, ${asked.name}, ${asked.federationCents}::integer, ${who.memberId}::uuid
      from jsonb_to_recordset(${JSON.stringify(girls.map(({ athleteId }, index) => ({ athlete_id: athleteId, charge_key: `${key}:charge:${index}` })))}::jsonb) as item(athlete_id uuid, charge_key text)
      join zaltyko.charges as charge on charge.organization_id = ${org} and charge.invoice_id = ${invoice.id}::uuid and charge.idempotency_key = item.charge_key
    `);
  }
  const written = await tx.execute(sql`select count(*)::int as lines from zaltyko.extra_charges
    where organization_id = ${org} and kind = ${asked.kind} and lower(name) = lower(${asked.name}) and athlete_id = any(${athletes})`);
  if ((written.rows[0] as { lines: number }).lines !== found.length) throw new Error("extra charges: a line was left without its gymnast");

  const done = { gymnasts: found.length, families: new Set(found.map((one) => one.familyId)).size, totalCents };
  // Neither the name the club gave it nor any person: the log and the events never carry them (ADR 0006).
  const about = { kind: asked.kind, ...done, currency };
  await appendOutboxEvent(tx, { organizationId, locationId: null, eventName: EVENT, aggregateType: "organization", aggregateId: organizationId, idempotencyKey, payload: { ...about, commandFingerprint } });
  await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: who.userId, action: EVENT, targetType: "organization", targetId: organizationId, idempotencyKey, after: about });
  return done;
}

/** Voids invoices of extra charges that nobody has paid any of, after the checks of the caller, and forgets what their lines were. */
export async function voidBills(tx: TransactionClient, input: { organizationId: string; actor: { userId: string }; key: string; kind: ExtraKind; bills: ReadonlyArray<{ id: string; locationId: string }> }): Promise<void> {
  const org = sql`${input.organizationId}::uuid`;
  const ids = sqlUuidArray(input.bills.map(({ id }) => id));
  await tx.execute(sql`delete from zaltyko.extra_charges as extra using zaltyko.invoice_lines as line
    where extra.organization_id = ${org} and line.organization_id = extra.organization_id and line.id = extra.invoice_line_id and line.invoice_id = any(${ids})`);
  await tx.execute(sql`update zaltyko.charges set status = 'void', version = version + 1, updated_at = now() where organization_id = ${org} and invoice_id = any(${ids})`);
  await tx.execute(sql`update zaltyko.invoices set status = 'void', voided_at = now(), version = version + 1, updated_at = now() where organization_id = ${org} and id = any(${ids})`);
  for (const [index, { id, locationId }] of input.bills.entries()) {
    const records = { organizationId: input.organizationId, locationId, idempotencyKey: `${input.key}:${index}` };
    await appendOutboxEvent(tx, { ...records, eventName: "invoice.voided", aggregateType: "invoice", aggregateId: id, payload: { invoiceId: id, reason: "extra_charge_undone" } });
    await appendAuditEntry(tx, { ...records, actorUserId: input.actor.userId, action: "invoice.voided", targetType: "invoice", targetId: id, before: { status: "issued" }, after: { status: "void", kind: input.kind } });
  }
}

export const undoExtraSchema = z.object({ organizationId: z.guid(), locationId: siteSchema, kind: z.enum(EXTRA_KINDS), name: extraNameSchema }).strict();
const undoCommand = undoExtraSchema.extend({ actor, sites }).strict();

/**
 * It was a mistake: takes back what nobody has paid any of. The invoices stay, voided, and those gymnasts can be charged again.
 * An invoice with something paid is left as it is, with its sisters. Only of the sites she has on the screen.
 */
export async function undoExtraCharges(command: z.input<typeof undoCommand>): Promise<{ undone: number; kept: number }> {
  const input = undoCommand.parse(command);
  await offered();
  return withoutPersonalData("Quitar otro cobro", () => db.transaction(async (tx) => {
    const org = sql`${input.organizationId}::uuid`;
    const key = `extra-undo:${crypto.randomUUID()}`;
    await lockCommand(tx, input.organizationId, key);
    const bills = (await tx.execute(sql`
      select invoice.id::text as id, invoice.location_id::text as "locationId", count(distinct extra.invoice_line_id)::int as lines,
        bool_or(exists (select 1 from zaltyko.payment_allocations as allocation
          where allocation.organization_id = charge.organization_id and allocation.charge_id = charge.id)) or invoice.status <> 'issued' as touched
      from zaltyko.extra_charges as extra
      join zaltyko.invoice_lines as line on line.organization_id = extra.organization_id and line.id = extra.invoice_line_id
      join zaltyko.invoices as invoice on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
      join zaltyko.charges as charge on charge.organization_id = invoice.organization_id and charge.invoice_id = invoice.id
      where extra.organization_id = ${org} and extra.kind = ${input.kind} and lower(extra.name) = lower(${input.name})
        and ${at(input.sites)(sql`invoice.location_id`)}
      group by invoice.id, invoice.location_id, invoice.status order by invoice.id
    `)).rows as Array<{ id: string; locationId: string; lines: number; touched: boolean }>;
    if (!bills.length) throw new OperationalError("NOT_FOUND", "Eso ya no está. Recarga la página.", 404);
    for (const locationId of new Set(bills.map((bill) => bill.locationId)))
      await assertOperationalAccess(tx, { organizationId: input.organizationId, locationId, actor: input.actor, intent: "write", allowedRoles: ROLES });
    const free = bills.filter(({ touched }) => !touched);
    if (!free.length) throw new OperationalError("INVALID_STATE_TRANSITION", "No queda nada que quitar: lo que hay ya tiene algo pagado.", 409);
    await voidBills(tx, { organizationId: input.organizationId, actor: input.actor, key, kind: input.kind, bills: free });
    const undone = free.reduce((sum, { lines }) => sum + lines, 0);
    const kept = bills.reduce((sum, { lines }) => sum + lines, 0) - undone;
    return { undone, kept };
  }));
}
