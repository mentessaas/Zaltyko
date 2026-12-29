/**
 * What the Cobros screen adds to the pending fees: who has paid this month,
 * how each group is going and the total of the month. Owner and admin only,
 * within the sites of the scope, as everything about money.
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { extraJoin, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { type DirectoryAccess, directoryAccess, displayName, inSites } from "./access";
import { type ExtraFilter, openGroupIds } from "./pending-fees";

export interface FeeAthlete {
  athleteId: string;
  name: string;
  groupIds: string[];
}

export interface PaidFamily {
  familyId: string;
  payerName: string | null;
  athletes: FeeAthlete[];
  currency: string;
  paidCents: number;
  lastPaidAt: string;
}

export interface PaidFees {
  items: PaidFamily[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GroupFees {
  groupId: string;
  currency: string;
  /** Owed by who trains in it, of any month. */
  outstandingCents: number;
  /** Fees of this month, and how many are paid. */
  charges: number;
  paid: number;
}

export interface MonthFees {
  /** First day of the month at the site. */
  month: string;
  totals: Array<{ currency: string; billedCents: number; collectedCents: number }>;
  groups: GroupFees[];
  /** First day of the last month prepared ahead of this one, or null. A club that starts at the end of a month begins by the next. */
  ahead: string | null;
}

function assertMoney(access: DirectoryAccess): void {
  if (!access.canSeeMoney) {
    throw new OperationalError("FORBIDDEN", "Solo la propiedad o la administración pueden ver las cuotas", 403);
  }
}

const firstOfMonth = (scope: OwnerScope) => {
  const site = scope.locations.find(({ id }) => id === scope.selectedLocationId) ?? scope.locations[0];
  return `${todayIn(site?.timezone ?? "Europe/Madrid").slice(0, 7)}-01`;
};

/**
 * Issued charges of this month and those prepared ahead, or still open from any other, with whose they are and what is left. What is
 * not the month (`extra_kind`) is owed like the rest and is never one of the fees of a month.
 */
const charges = (access: DirectoryAccess, month: string, there: boolean, only: ExtraFilter | "month" | null = null, since = month) => sql`
  select charge.id, charge.family_id, charge.currency, charge.amount_cents,
         coalesce(charge.family_payer_id, invoice.family_payer_id) as payer_id,
         least(coalesce(paid.cents, 0), charge.amount_cents) as paid_cents,
         greatest(charge.amount_cents - coalesce(paid.cents, 0), 0) as outstanding_cents,
         charge.status in ('due', 'partially_paid') and charge.amount_cents > coalesce(paid.cents, 0) as is_open,
         extra.kind is null and charge.service_period_start >= ${month}::date
           and charge.service_period_start < ${month}::date + interval '1 month' as this_month, extra.kind as extra_kind,
         charge.service_period_start, charge.service_period_start >= ${month}::date as from_now,
         paid.last_at, coalesce(line.athlete_id, enrollment.athlete_id, extra.athlete_id) as athlete_id
  from zaltyko.charges as charge
  join zaltyko.invoices as invoice
    on invoice.organization_id = charge.organization_id and invoice.id = charge.invoice_id
  left join zaltyko.invoice_lines as line
    on line.organization_id = charge.organization_id and line.id = charge.invoice_line_id
  left join zaltyko.enrollments as enrollment
    on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
  ${extraJoin(there, sql`line`)}
  left join lateral (
    select sum(allocation.amount_cents) as cents, max(payment.received_at) as last_at
    from zaltyko.payment_allocations as allocation
    left join zaltyko.payments as payment
      on payment.organization_id = allocation.organization_id and payment.id = allocation.payment_id
    where allocation.organization_id = charge.organization_id and allocation.charge_id = charge.id
  ) as paid on true
  where charge.organization_id = ${access.organizationId}::uuid
    and charge.status <> 'void' and invoice.status not in ('draft', 'void')
    and ${inSites(access, sql`charge.location_id`)}
    ${only === "month" ? sql`and extra.kind is null` : only ? sql`and extra.kind = ${only.kind} and lower(extra.name) = lower(${only.name})` : sql``}
    and (
      charge.status in ('due', 'partially_paid')
      or charge.service_period_start >= ${since}::date
      ${only && only !== "month" ? sql`or true` : sql``}
    )`;

/** The month in figures, and each group's part. */
export async function getMonthFees(scope: OwnerScope): Promise<MonthFees> {
  const access = directoryAccess(scope);
  assertMoney(access);
  const month = firstOfMonth(scope);
  const result = await db.execute(sql`
    with charge as (${charges(access, month, await isExtraChargesInstalled())}), grouped as (
      select member.group_id, charge.currency,
             coalesce(sum(charge.outstanding_cents) filter (where charge.is_open), 0)::bigint as outstanding_cents,
             count(*) filter (where charge.this_month)::int as charges,
             count(*) filter (where charge.this_month and charge.outstanding_cents = 0)::int as paid
      from charge
      join zaltyko.group_memberships as member
        on member.organization_id = ${access.organizationId}::uuid and member.athlete_id = charge.athlete_id
       and member.status in ('pending', 'active', 'paused')
      group by member.group_id, charge.currency
    )
    select
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'currency', total.currency, 'billedCents', total.billed, 'collectedCents', total.collected
        ) order by total.currency)
        from (
          select currency, sum(amount_cents)::bigint as billed, sum(paid_cents)::bigint as collected
          from charge where this_month group by currency
        ) as total
      ), '[]'::jsonb) as totals,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'groupId', grouped.group_id, 'currency', grouped.currency, 'outstandingCents', grouped.outstanding_cents,
          'charges', grouped.charges, 'paid', grouped.paid
        ) order by grouped.group_id, grouped.currency)
        from grouped
      ), '[]'::jsonb) as groups,
      (select max(service_period_start)::text from charge where from_now and not this_month and extra_kind is null) as ahead
  `);
  const row = result.rows[0] as unknown as Pick<MonthFees, "totals" | "groups" | "ahead">;
  return { month, totals: row.totals, groups: row.groups, ahead: row.ahead };
}

/**
 * Families with every fee paid, of this month or prepared ahead, and nothing else owed, the last ones to pay first. Until there are
 * fees of this month, those of the last one: a payment written by mistake on the 31st is found on the 2nd.
 */
export async function listPaidFees(
  scope: OwnerScope,
  input: { page: number; pageSize: number; groupId?: string; extra?: ExtraFilter; monthOnly?: boolean }
): Promise<PaidFees> {
  const access = directoryAccess(scope);
  assertMoney(access);
  const org = sql`${access.organizationId}::uuid`;
  const month = firstOfMonth(scope);
  const before = new Date(`${month}T00:00:00Z`);
  before.setUTCMonth(before.getUTCMonth() - 1);
  const result = await db.execute(sql`
    with found as (${charges(access, month, await isExtraChargesInstalled(), input.extra ?? (input.monthOnly ? "month" : null), before.toISOString().slice(0, 10))}), charge as (
      select * from found where is_open or from_now or ${input.extra ? sql`true` : sql`not exists (select 1 from found as any_other where any_other.from_now)`}
    ), family as (
      select family_id, currency, sum(paid_cents)::bigint as paid_cents, max(last_at) as last_at,
             (array_agg(payer_id) filter (where payer_id is not null))[1] as payer_id,
             array_agg(distinct athlete_id) filter (where athlete_id is not null) as athlete_ids
      from charge
      group by family_id, currency
      having not bool_or(is_open) and sum(paid_cents) > 0
    ), matching as (
      select * from family
      where ${
        input.groupId
          ? sql`exists (
              select 1 from zaltyko.group_memberships as member
              where member.organization_id = ${org} and member.group_id = ${input.groupId}::uuid
                and member.athlete_id = any(family.athlete_ids) and member.status in ('pending', 'active', 'paused')
            )`
          : sql`true`
      }
    ), page as (
      select * from matching order by last_at desc nulls last, family_id, currency
      limit ${input.pageSize} offset ${(input.page - 1) * input.pageSize}
    )
    select (select count(*)::int from matching) as total,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'familyId', page.family_id, 'currency', page.currency, 'paidCents', page.paid_cents, 'lastPaidAt', page.last_at,
          'payerName', (
            select ${displayName(sql.raw("person"))}
            from zaltyko.family_payers as family_payer
            join zaltyko.guardians as guardian
              on guardian.organization_id = family_payer.organization_id and guardian.id = family_payer.guardian_id
            join zaltyko.people as person
              on person.organization_id = guardian.organization_id and person.id = guardian.person_id
            where family_payer.organization_id = ${org} and family_payer.id = page.payer_id
          ),
          'athletes', coalesce((
            select jsonb_agg(jsonb_build_object(
              'athleteId', athlete.id, 'name', ${displayName(sql.raw("person"))}, 'groupIds', ${openGroupIds(access, sql.raw("athlete"))}
            ) order by person.given_name, athlete.id)
            from zaltyko.athletes as athlete
            join zaltyko.people as person
              on person.organization_id = athlete.organization_id and person.id = athlete.person_id
            where athlete.organization_id = ${org} and athlete.id = any(page.athlete_ids)
          ), '[]'::jsonb)
        ) order by page.last_at desc nulls last, page.family_id, page.currency)
        from page
      ), '[]'::jsonb) as items
  `);
  const row = result.rows[0] as unknown as Pick<PaidFees, "items" | "total">;
  return { items: row.items, total: Number(row.total), page: input.page, pageSize: input.pageSize };
}
