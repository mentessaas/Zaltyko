import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { EVENT, changed, offered, prepareInTx, type PreparedExtra } from "@/modules/extra-charges/application/extra-charges";
import { isExtraChargesOffered } from "@/modules/extra-charges/application/extra-charge-storage";
import { AT_ONCE, MAX_CENTS } from "@/modules/extra-charges/domain/extra-charge";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { displayName } from "@/modules/owner-directory/application/access";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { assertAmounts } from "@/modules/shared/application/assert-amounts";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import { findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { isSeasonFeesEnabled } from "../config";
import { canPayAtOnce, dueIn, instalmentName, onceName, onceOf, seasonFeeSchema, standsFor, type Payer, type SeasonDue, type SeasonFee } from "../domain/season-fee";

type Executor = Pick<TransactionClient, "execute">;
const ROLES = ["owner", "admin"] as const;

/**
 * What each group agreed lives in the audit log, one line for each change, and the last one counts, as the rules of the club: who changed
 * the price and when is kept, and it needs no table. The charges themselves are in the ledger.
 */
const CHANGED = "group_season_fee.changed";
const TARGET = "group_season_fee";

export const isSeasonFeesOffered = async (): Promise<boolean> => isSeasonFeesEnabled() && (await isExtraChargesOffered());

export interface KeptSeasonFee {
  /** The line it was read from: two people cannot change it at once without knowing. */
  seen: string;
  /** Null: it went back to paying by the month. */
  fee: SeasonFee | null;
}

/** The last word of each group. */
export async function readSeasonFees(executor: Executor, organizationId: string): Promise<Map<string, KeptSeasonFee>> {
  const { rows } = await executor.execute(sql`
    select distinct on (target_id) id::text as id, target_id::text as "groupId", metadata from zaltyko.audit_log
    where organization_id = ${organizationId}::uuid and target_type = ${TARGET} and action = ${CHANGED}
    order by target_id, created_at desc, id desc
  `);
  return new Map((rows as Array<{ id: string; groupId: string; metadata: { fee?: unknown } | null }>).map(({ id, groupId, metadata }) => {
    const read = seasonFeeSchema.nullable().safeParse(metadata?.fee ?? null);
    if (!read.success) logger.error("season_fees.unreadable", undefined, { organizationId, groupId });
    return [groupId, { seen: id, fee: read.success ? read.data : null }];
  }));
}

export const saveSeasonFeeSchema = z.object({ organizationId: z.guid(), seen: z.guid().nullable(), fee: seasonFeeSchema.nullable() }).strict();
const saveCommand = saveSeasonFeeSchema.extend({ groupId: z.guid(), actor: operationalActorSchema.strict() }).strict();

/** Says how a group pays. It charges nobody and touches nothing that is already written down. */
export async function saveSeasonFee(command: z.input<typeof saveCommand>): Promise<void> {
  const { organizationId, groupId, seen, fee, actor } = saveCommand.parse(command);
  if (!(await isSeasonFeesOffered())) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede cobrar el curso a plazos.", 503);
  await db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, `${TARGET}:${groupId.toLowerCase()}`);
    const { rows } = await tx.execute(sql`
      select academy_group.location_id::text as "locationId", club.default_currency as currency
      from zaltyko.groups as academy_group join zaltyko.organizations as club on club.id = academy_group.organization_id
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.id = ${groupId}::uuid and academy_group.status = 'active'
    `);
    const group = rows[0] as { locationId: string; currency: string } | undefined;
    if (!group) throw new OperationalError("NOT_FOUND", "Ese grupo ya no está. Recarga la página.", 404);
    await assertOperationalAccess(tx, { organizationId, locationId: group.locationId, actor, intent: "write", allowedRoles: ROLES });
    const last = (await readSeasonFees(tx, organizationId)).get(groupId.toLowerCase());
    // The same sent twice, because the first answer got lost, is one.
    if (JSON.stringify(last?.fee ?? null) === JSON.stringify(fee)) return;
    if ((last?.seen ?? null) !== (seen?.toLowerCase() ?? null))
      throw new OperationalError("VERSION_CONFLICT", "Alguien del club ha cambiado esto mientras lo mirabas. Recarga la página y vuelve a hacerlo.", 409);
    if (fee) {
      if (fee.currency !== group.currency) throw changed();
      assertAmounts(group.currency, MAX_CENTS, ...fee.instalments.map(({ cents }) => cents), fee.onceCents);
    }
    await tx.execute(sql`
      insert into zaltyko.audit_log (organization_id, location_id, actor_user_id, action, target_type, target_id, metadata, created_at)
      values (${organizationId}::uuid, ${group.locationId}::uuid, ${actor.userId}::uuid, ${CHANGED}, ${TARGET}, ${groupId}::uuid, ${JSON.stringify({ fee })}::jsonb, clock_timestamp())
    `);
  });
}

/** For the fees of the month: without the classes of a group that pays its course in instalments, for who is in that group. */
export async function withoutSeasonPayers<Row extends { athleteId: string; classTemplateId: string }>(tx: Executor, organizationId: string, period: string, rows: Row[]): Promise<Row[]> {
  if (!rows.length || !(await isSeasonFeesOffered())) return rows;
  const groups = [...(await readSeasonFees(tx, organizationId))].flatMap(([groupId, { fee }]) => (fee && standsFor(fee, period) ? [groupId] : []));
  if (!groups.length) return rows;
  const { rows: found } = await tx.execute(sql`
    select member.athlete_id::text as "athleteId", link.class_template_id::text as "classTemplateId"
    from zaltyko.group_memberships as member
    join zaltyko.class_template_groups as link on link.organization_id = member.organization_id and link.group_id = member.group_id
    where member.organization_id = ${organizationId}::uuid and member.group_id = any(${sqlUuidArray(groups)}) and member.status in ('pending', 'active', 'paused')
  `);
  const covered = new Set((found as Array<{ athleteId: string; classTemplateId: string }>).map((one) => `${one.athleteId} ${one.classTemplateId}`));
  return rows.filter(({ athleteId, classTemplateId }) => !covered.has(`${athleteId} ${classTemplateId}`));
}

export interface SeasonGymnast extends Payer {
  name: string;
  /** Whether it can be written down: she has one home, and somebody who pays in it. */
  ready: boolean;
  /** Her home, when it is only one. */
  familyId: string | null;
}

/** Who is in each group and what of the course she has been charged. A site of the screen, and only what is not voided. */
async function readPayers(executor: Executor, organizationId: string, groupIds: string[]): Promise<Map<string, SeasonGymnast[]>> {
  if (!groupIds.length) return new Map();
  const { rows } = await executor.execute(sql`
    select member.group_id::text as "groupId", athlete.id::text as "athleteId", ${displayName(sql.raw("person"))} as name, member.starts_on::text as since,
      coalesce((select jsonb_agg(extra.name) from zaltyko.extra_charges as extra
        where extra.organization_id = athlete.organization_id and extra.athlete_id = athlete.id and extra.kind = 'other' and lower(extra.name) like 'curso %'), '[]') as has,
      (select count(distinct home.id) = 1 and bool_or(payer.is_primary or payer.alone) from zaltyko.family_members as kin
        join zaltyko.families as home on home.organization_id = kin.organization_id and home.id = kin.family_id and home.is_active
        left join lateral (
          select one.is_primary, count(*) over () = 1 as alone from zaltyko.family_payers as one
          join zaltyko.guardians as adult on adult.organization_id = one.organization_id and adult.id = one.guardian_id and adult.is_active
          where one.organization_id = home.organization_id and one.family_id = home.id and one.ends_on is null
        ) as payer on true
        where kin.organization_id = athlete.organization_id and kin.athlete_id = athlete.id and kin.ends_on is null) is true as ready,
      (select case when count(distinct home.id) = 1 then min(home.id::text) end from zaltyko.family_members as kin
        join zaltyko.families as home on home.organization_id = kin.organization_id and home.id = kin.family_id and home.is_active
        where kin.organization_id = athlete.organization_id and kin.athlete_id = athlete.id and kin.ends_on is null) as "familyId"
    from zaltyko.group_memberships as member
    join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where member.organization_id = ${organizationId}::uuid and member.group_id = any(${sqlUuidArray(groupIds)}) and member.status in ('pending', 'active', 'paused')
    order by lower(person.given_name), lower(person.family_name), athlete.id limit 3000
  `);
  const all = new Map<string, SeasonGymnast[]>();
  for (const { groupId, ...one } of rows as unknown as Array<SeasonGymnast & { groupId: string }>) all.set(groupId, [...(all.get(groupId) ?? []), one]);
  return all;
}

export interface SeasonMonthGroup {
  groupId: string;
  name: string;
  currency: string;
  onceCents: number;
  due: SeasonDue[];
  /** Names of everybody in `due`. */
  names: Record<string, string>;
  /** Who may pay the whole course now. */
  once: string[];
  /** They owe it and it cannot be written down yet: who pays is missing. */
  held: Array<{ name: string; familyId: string | null }>;
}

/** What the groups of one site that pay by the course have to prepare in a month. The caller has checked who asks. */
export async function readSeasonMonth(executor: Executor, organizationId: string, locationId: string, period: string, today: string): Promise<SeasonMonthGroup[]> {
  if (!(await isSeasonFeesOffered())) return [];
  const fees = new Map([...(await readSeasonFees(executor, organizationId))].flatMap(([id, { fee }]) => (fee && standsFor(fee, period) ? [[id, fee] as const] : [])));
  if (!fees.size) return [];
  const [groups, payers] = await Promise.all([
    executor.execute(sql`select id::text as id, name from zaltyko.groups where organization_id = ${organizationId}::uuid and location_id = ${locationId}::uuid
      and status = 'active' and id = any(${sqlUuidArray([...fees.keys()])}) order by lower(name), id`),
    readPayers(executor, organizationId, [...fees.keys()]),
  ]);
  return (groups.rows as Array<{ id: string; name: string }>).map(({ id, name }) => {
    const fee = fees.get(id)!;
    const all = payers.get(id) ?? [];
    const ready = all.filter((one) => one.ready);
    const due = dueIn(fee, ready, period, today);
    return {
      groupId: id, name, currency: fee.currency, onceCents: onceOf(fee), due, once: canPayAtOnce(fee, ready, due),
      names: Object.fromEntries(ready.map((one) => [one.athleteId, one.name])),
      held: dueIn(fee, all.filter((one) => !one.ready), period, today).flatMap(({ athleteIds }) => athleteIds).filter((athleteId, at, them) => them.indexOf(athleteId) === at).map((athleteId) => {
        const one = all.find((girl) => girl.athleteId === athleteId)!;
        return { name: one.name, familyId: one.familyId };
      }),
    };
  });
}

export const prepareSeasonSchema = z
  .object({
    organizationId: z.guid(),
    locationId: z.guid(),
    groupId: z.guid(),
    period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u),
    /** Which instalment, from 0; null: the whole course at once. */
    at: z.number().int().min(0).max(3).nullable(),
    athleteIds: z.array(z.guid()).min(1).max(AT_ONCE).refine((all) => new Set(all.map((id) => id.toLowerCase())).size === all.length),
    /** What each one pays and until when, as she saw it. */
    cents: z.number().int().min(1),
    dueOn: z.iso.date(),
  })
  .strict();
const prepareCommand = prepareSeasonSchema.extend({ actor: operationalActorSchema.strict(), sites: z.array(z.guid()).max(500).nullable(), idempotencyKey: z.string().trim().min(8).max(120) }).strict();

/** Writes down an instalment for some gymnasts of a group. What each one owes is worked out again here, never taken from the browser. */
export async function prepareSeason(command: z.input<typeof prepareCommand>): Promise<PreparedExtra> {
  const input = prepareCommand.parse(command);
  await offered();
  if (!isSeasonFeesEnabled()) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede cobrar el curso a plazos.", 503);
  const { organizationId, locationId, groupId, period, at, athleteIds, cents, dueOn, actor, sites, idempotencyKey } = input;
  return withoutPersonalData("Preparar un plazo", () => db.transaction(async (tx) => {
    await assertOperationalAccess(tx, { organizationId, locationId, actor, intent: "write", allowedRoles: ROLES });
    // One at a time in each group: whoever pays at once is not charged an instalment by somebody else meanwhile.
    await lockCommand(tx, organizationId, `${TARGET}:${groupId.toLowerCase()}`);
    const extra = (name: string) => ({
      organizationId, locationId, kind: "other" as const, name, cents, returningCents: null, federationCents: null, dueDate: dueOn, athleteIds,
      expectedCents: cents * athleteIds.length, actor, sites, idempotencyKey,
    });
    const fee = (await readSeasonFees(tx, organizationId)).get(groupId.toLowerCase())?.fee;
    if (!fee) throw changed();
    // Asked again because the answer got lost: `prepareInTx` knows it by its key and says the same.
    const again = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    if (!again) {
      const zone = ((await tx.execute(sql`select timezone from zaltyko.locations where organization_id = ${organizationId}::uuid and id = ${locationId}::uuid`)).rows[0] as { timezone: string }).timezone;
      const group = (await readSeasonMonth(tx, organizationId, locationId, period, todayIn(zone))).find((one) => one.groupId === groupId.toLowerCase());
      const asked = athleteIds.map((id) => id.toLowerCase());
      const due = group?.due.find((one) => one.at === (at ?? 0));
      const right = at === null
        ? group && cents === group.onceCents && due && asked.every((id) => group.once.includes(id))
        : due && cents === due.cents && asked.every((id) => due.athleteIds.includes(id));
      if (!right || dueOn !== due!.dueOn) throw changed();
    }
    return prepareInTx(tx, extra(at === null ? onceName(fee) : instalmentName(fee, at)));
  }));
}
