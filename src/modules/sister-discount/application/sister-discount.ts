/** Who pays less in a month, for whatever writes down a price. Small on purpose: the fees of the month read it. */
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { displayName } from "@/modules/owner-directory/application/access";
import { isSeasonFeesOffered, readSeasonFees } from "@/modules/season-fees/application/agreed";
import { standsFor, totalOf, type SeasonFee } from "@/modules/season-fees/domain/season-fee";

import { isSisterDiscountEnabled } from "../config";
import { percentsOf, sisterRuleSchema, type Sister, type SisterRule } from "../domain/sister-discount";

type Executor = Pick<TransactionClient, "execute">;

/** What the club decided lives in the audit log, one line for each change, and the last one counts, as its rules and its instalments. */
export const CHANGED = "sister_discount.changed";
export const TARGET = "sister_discount";

export interface KeptRule {
  seen: string | null;
  rule: SisterRule | null;
}

export async function readSisterRule(executor: Executor, organizationId: string): Promise<KeptRule> {
  const { rows } = await executor.execute(sql`
    select id::text as id, metadata from zaltyko.audit_log
    where organization_id = ${organizationId}::uuid and target_type = ${TARGET} and action = ${CHANGED}
    order by created_at desc, id desc limit 1
  `);
  const last = rows[0] as { id: string; metadata: { rule?: unknown } | null } | undefined;
  if (!last) return { seen: null, rule: null };
  const read = sisterRuleSchema.nullable().safeParse(last.metadata?.rule ?? null);
  // Whole fees rather than a discount that nobody can read.
  if (!read.success) logger.error("sister_discount.unreadable", undefined, { organizationId });
  return { seen: last.id, rule: read.success ? read.data : null };
}

export interface HomeSister extends Sister {
  groupIds: string[];
  /** She pays her course in instalments: `cents` is then a tenth of it, only to compare. */
  season: SeasonFee | null;
}
export interface Home {
  familyId: string;
  payer: string | null;
  sisters: HomeSister[];
}

/**
 * The homes with several gymnasts who pay in a month, whatever their site and however they pay. Who stopped, who has no fee yet and who
 * starts later in the month does not count. Whoever has two homes is left out, as in the fees of the month.
 */
export async function readHomes(executor: Executor, organizationId: string, period: string, familyIds: string[] | null): Promise<Home[]> {
  if (familyIds && !familyIds.length) return [];
  const first = `${period}-01`;
  const seasons = (await isSeasonFeesOffered()) ? await readSeasonFees(executor, organizationId) : new Map<string, never>();
  const { rows } = await executor.execute(sql`
    select kin.family_id::text as "familyId", athlete.id::text as "athleteId", ${displayName(sql.raw("person"))} as name,
      (select max(price.unit_amount_cents)::float8 from zaltyko.enrollments as class
        join zaltyko.enrollment_price_assignments as price on price.organization_id = class.organization_id and price.enrollment_id = class.id
          and price.starts_on <= ${first}::date and (price.ends_on is null or price.ends_on >= ${first}::date)
        where class.organization_id = athlete.organization_id and class.athlete_id = athlete.id
          -- A class she left in the middle of the month is still paid in it.
          and (class.status = 'active' or (class.status in ('completed', 'cancelled') and class.ends_on is not null))
          and class.starts_on <= ${first}::date and (class.ends_on is null or class.ends_on >= ${first}::date)) as cents,
      coalesce((select jsonb_agg(member.group_id order by member.group_id) from zaltyko.group_memberships as member
        where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id and member.status in ('pending', 'active')), '[]') as "groupIds",
      (select ${displayName(sql.raw("adult"))} from zaltyko.family_payers as payer
        join zaltyko.guardians as guardian on guardian.organization_id = payer.organization_id and guardian.id = payer.guardian_id and guardian.is_active
        join zaltyko.people as adult on adult.organization_id = guardian.organization_id and adult.id = guardian.person_id
        where payer.organization_id = kin.organization_id and payer.family_id = kin.family_id and payer.ends_on is null
        order by payer.is_primary desc, payer.id limit 1) as payer
    from zaltyko.family_members as kin
    join zaltyko.families as home on home.organization_id = kin.organization_id and home.id = kin.family_id and home.is_active
    join zaltyko.athletes as athlete on athlete.organization_id = kin.organization_id and athlete.id = kin.athlete_id and athlete.is_active
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where kin.organization_id = ${organizationId}::uuid and kin.ends_on is null ${familyIds ? sql`and kin.family_id = any(${sqlUuidArray(familyIds)})` : sql``}
      and (select count(*) from zaltyko.family_members as more where more.organization_id = kin.organization_id and more.family_id = kin.family_id and more.ends_on is null) > 1
      and not exists (select 1 from zaltyko.family_members as other
        join zaltyko.families as elsewhere on elsewhere.organization_id = other.organization_id and elsewhere.id = other.family_id and elsewhere.is_active
        where other.organization_id = kin.organization_id and other.athlete_id = kin.athlete_id and other.family_id <> kin.family_id and other.ends_on is null)
    order by kin.family_id, athlete.id limit 5000
  `);
  const homes = new Map<string, Home>();
  for (const { familyId, payer, cents, ...one } of rows as unknown as Array<{ familyId: string; payer: string | null; athleteId: string; name: string; cents: number | null; groupIds: string[] }>) {
    const season = one.groupIds.flatMap((id) => { const fee = seasons.get(id)?.fee; return fee && standsFor(fee, period) ? [fee] : []; })[0] ?? null;
    const worth = season ? Math.round(totalOf(season) / 10) : cents;
    if (!worth) continue;
    const home = homes.get(familyId) ?? { familyId, payer, sisters: [] };
    home.sisters.push({ ...one, cents: worth, season });
    homes.set(familyId, home);
  }
  return [...homes.values()].filter(({ sisters }) => sisters.length > 1);
}

/**
 * The first month the discount goes in: the first one with no fee prepared, because a club may prepare them ahead. `months`: this one and
 * the ones that follow. This one only counts if there are sisters who pay in it.
 */
export async function firstMonth(executor: Executor, organizationId: string, months: readonly string[]): Promise<string> {
  const { rows } = await executor.execute(sql`
    select distinct to_char(line.service_period_start, 'YYYY-MM') as month from zaltyko.invoice_lines as line
    join zaltyko.invoices as invoice on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id and invoice.status <> 'void'
    where line.organization_id = ${organizationId}::uuid and line.line_type = 'monthly_fee' and line.service_period_start >= ${`${months[0]}-01`}::date
  `);
  const prepared = new Set((rows as Array<{ month: string }>).map(({ month }) => month));
  if (!prepared.has(months[0]!) && (await readHomes(executor, organizationId, months[0]!, null)).length) return months[0]!;
  return months.slice(1).find((month) => !prepared.has(month)) ?? months.at(-1)!;
}

const NOBODY: ReadonlyMap<string, number> = new Map();

/**
 * How much less each gymnast pays in a month, by her id. `enrolment`: only where the club gives it there too; it is asked for the month
 * that comes, because whoever has just joined pays her first fee then.
 */
export async function readSisterPercents(executor: Executor, organizationId: string, period: string, familyIds: string[] | null, { enrolment = false } = {}): Promise<ReadonlyMap<string, number>> {
  if (!isSisterDiscountEnabled()) return NOBODY;
  const { rule } = await readSisterRule(executor, organizationId);
  if (!rule || (enrolment && !rule.enrolment)) return NOBODY;
  return new Map((await readHomes(executor, organizationId, period, familyIds)).flatMap(({ familyId, sisters }) => [...percentsOf(familyId, sisters, rule)]));
}

/**
 * The same for what is told to a family today: this month or, while nobody has it in this one, the next. A club that begins in the middle
 * of a month has its first fees in the one after, and they may be prepared already.
 */
export async function readPercentsToTell(executor: Executor, organizationId: string, today: string, familyIds: string[]): Promise<{ from: string | null; percents: ReadonlyMap<string, number> }> {
  const now = await readSisterPercents(executor, organizationId, today.slice(0, 7), familyIds);
  if (now.size || !isSisterDiscountEnabled()) return { from: null, percents: now };
  const next = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1)).toISOString().slice(0, 7);
  return { from: next, percents: await readSisterPercents(executor, organizationId, next, familyIds) };
}
