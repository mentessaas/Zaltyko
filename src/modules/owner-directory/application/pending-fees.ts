import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import { extraJoin, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import type { ExtraKind } from "@/modules/extra-charges/domain/extra-charge";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { type DirectoryAccess, directoryAccess, displayName, inSites } from "./access";

export type PendingCharge = {
  chargeId: string;
  invoiceReference: string;
  /** Null for a line with no gymnast, such as a bank return fee. */
  athleteId: string | null;
  athleteName: string | null;
  /** What it is when it is not the month: «Matrícula 2026-27». */
  name?: string | null;
  /** Her open groups at the sites the member sees, by name. */
  groupIds: string[];
  locationId: string | null;
  servicePeriodStart: string;
  dueAt: string;
  overdue: boolean;
  totalCents: number;
  /** Already paid of this charge. */
  paidCents: number;
  outstandingCents: number;
};
export type FamilyPendingFees = {
  familyId: string;
  payerName: string | null;
  athleteNames: string[];
  /** Amounts in different currencies are never added together. */
  currency: string;
  outstandingCents: number;
  overdueCents: number;
  /** Already paid of the charges still open. */
  paidCents: number;
  /** Since when: the oldest due date still open. */
  oldestDueAt: string;
  charges: PendingCharge[];
};
export type PendingFees = {
  items: FamilyPendingFees[];
  /** Of everything that is pending, not only this page. */
  totals: Array<{
    currency: string;
    families: number;
    overdueFamilies: number;
    outstandingCents: number;
    overdueCents: number;
  }>;
  total: number;
  page: number;
  pageSize: number;
};

/** Ids of the open groups of `athlete`, an alias with her organization, by name. */
export const openGroupIds = (access: DirectoryAccess, athlete: SQL) => sql`coalesce((
  select jsonb_agg(academy_group.id order by lower(academy_group.name), academy_group.id)
  from zaltyko.group_memberships as member
  join zaltyko.groups as academy_group
    on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
  where member.organization_id = ${athlete}.organization_id and member.athlete_id = ${athlete}.id
    and member.status in ('pending', 'active', 'paused') and ${inSites(access, sql`academy_group.location_id`)}
), '[]'::jsonb)`;

/** One thing the club charged besides the month. */
export interface ExtraFilter {
  kind: ExtraKind;
  name: string;
}

/**
 * Fees still owed, one entry per family and currency, overdue first, the oldest
 * due day before and, the same day, by the surname of who pays. Same rule as registering a payment: issued invoices,
 * charges due or partly paid, minus what is already allocated to them.
 */
export async function pendingFeesByFamily(
  access: DirectoryAccess,
  input: { page: number; pageSize: number; familyIds?: string[]; groupId?: string; extra?: ExtraFilter; monthOnly?: boolean }
): Promise<PendingFees> {
  if (!access.canSeeMoney) {
    throw new OperationalError("FORBIDDEN", "Solo la propiedad o la administración pueden ver las cuotas", 403);
  }
  const families = input.familyIds
    ? sql`and charge.family_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(input.familyIds)}::jsonb))`
    : sql``;
  const there = await isExtraChargesInstalled();
  // Only one thing: the list and what each family owes are of it; the totals stay of everything.
  const thing = input.extra
    ? sql`where owed.extra_kind = ${input.extra.kind} and lower(owed.extra_name) = lower(${input.extra.name})`
    : input.monthOnly
      ? sql`where owed.extra_kind is null`
      : sql``;
  // The list and its count are of the group; the totals stay of everything.
  const inGroup = input.groupId
    ? sql`where exists (
        select 1 from asked as owed
        join zaltyko.invoice_lines as line on line.organization_id = owed.organization_id and line.id = owed.invoice_line_id
        left join zaltyko.enrollments as enrollment
          on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
        join zaltyko.group_memberships as member
          on member.organization_id = owed.organization_id and member.group_id = ${input.groupId}::uuid
         and member.athlete_id = coalesce(line.athlete_id, enrollment.athlete_id, owed.extra_athlete_id)
         and member.status in ('pending', 'active', 'paused')
        where owed.family_id = family.family_id and owed.currency = family.currency
      )`
    : sql``;
  const result = await db.execute(sql`
    with open_charge as (
      select charge.*, extra.athlete_id as extra_athlete_id, extra.kind as extra_kind, extra.name as extra_name,
             invoice.reference, coalesce(charge.family_payer_id, invoice.family_payer_id) as payer_id,
             charge.amount_cents - coalesce(paid.cents, 0) as outstanding_cents,
             charge.due_at < now() as overdue,
             lower(coalesce(nullif(btrim(payer_person.family_name), ''), payer_person.given_name)) as payer_sort
      from zaltyko.charges as charge
      join zaltyko.invoices as invoice
        on invoice.organization_id = charge.organization_id and invoice.id = charge.invoice_id
      join zaltyko.invoice_lines as own_line
        on own_line.organization_id = charge.organization_id and own_line.id = charge.invoice_line_id
      ${extraJoin(there, sql`own_line`)}
      left join lateral (
        select sum(allocation.amount_cents) as cents from zaltyko.payment_allocations as allocation
        where allocation.organization_id = charge.organization_id and allocation.charge_id = charge.id
      ) as paid on true
      left join zaltyko.family_payers as payer
        on payer.organization_id = charge.organization_id
       and payer.id = coalesce(charge.family_payer_id, invoice.family_payer_id)
      left join zaltyko.guardians as payer_guardian
        on payer_guardian.organization_id = payer.organization_id and payer_guardian.id = payer.guardian_id
      left join zaltyko.people as payer_person
        on payer_person.organization_id = payer_guardian.organization_id and payer_person.id = payer_guardian.person_id
      where charge.organization_id = ${access.organizationId}::uuid
        and charge.status in ('due', 'partially_paid')
        and invoice.status not in ('draft', 'void')
        and charge.amount_cents > coalesce(paid.cents, 0)
        and ${inSites(access, sql`charge.location_id`)}
        ${families}
    ), asked as (
      select owed.* from open_charge as owed ${thing}
    ), family as (
      select family_id, currency,
             sum(outstanding_cents) as outstanding_cents,
             coalesce(sum(outstanding_cents) filter (where overdue), 0) as overdue_cents,
             sum(amount_cents - outstanding_cents) as paid_cents,
             min(due_at) as oldest_due_at, min(payer_sort) as payer_sort
      from asked group by family_id, currency
    ), owing as (
      select family_id, currency, sum(outstanding_cents) as outstanding_cents,
             coalesce(sum(outstanding_cents) filter (where overdue), 0) as overdue_cents
      from open_charge group by family_id, currency
    ), matching as (
      select * from family ${inGroup}
    ), page as (
      select * from matching
      order by overdue_cents > 0 desc, oldest_due_at::date, payer_sort nulls last, family_id, currency
      limit ${input.pageSize} offset ${(input.page - 1) * input.pageSize}
    )
    select
      (select count(*)::int from matching) as total,
      coalesce((
        select jsonb_agg(to_jsonb(line) order by line.currency) from (
          select currency, count(*)::int as families, count(*) filter (where overdue_cents > 0)::int as "overdueFamilies",
                 sum(outstanding_cents)::bigint as "outstandingCents", sum(overdue_cents)::bigint as "overdueCents"
          from owing group by currency
        ) as line
      ), '[]'::jsonb) as totals,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'familyId', page.family_id, 'currency', page.currency,
          'outstandingCents', page.outstanding_cents, 'overdueCents', page.overdue_cents,
          'paidCents', page.paid_cents,
          'oldestDueAt', page.oldest_due_at, 'payerName', detail.payer_name,
          'athleteNames', coalesce(to_jsonb(detail.athlete_names), '[]'::jsonb), 'charges', detail.charges
        ) order by page.overdue_cents > 0 desc, page.oldest_due_at::date, page.payer_sort nulls last, page.family_id, page.currency)
        from page
        cross join lateral (
          select
            (array_agg(payer.name order by open_charge.due_at desc) filter (where payer.name is not null))[1] as payer_name,
            array_agg(distinct athlete.name) filter (where athlete.name is not null) as athlete_names,
            jsonb_agg(jsonb_build_object(
              'name', open_charge.extra_name,
              'chargeId', open_charge.id, 'invoiceReference', open_charge.reference, 'athleteId', athlete.id, 'athleteName', athlete.name,
              'groupIds', coalesce(athlete.group_ids, '[]'::jsonb),
              'locationId', open_charge.location_id, 'servicePeriodStart', open_charge.service_period_start,
              'dueAt', open_charge.due_at, 'overdue', open_charge.overdue,
              'totalCents', open_charge.amount_cents, 'outstandingCents', open_charge.outstanding_cents,
              'paidCents', open_charge.amount_cents - open_charge.outstanding_cents
            ) order by open_charge.due_at, open_charge.reference, open_charge.id) as charges
          from asked as open_charge
          left join lateral (
            select ${displayName(sql.raw("person"))} as name
            from zaltyko.family_payers as family_payer
            join zaltyko.guardians as guardian
              on guardian.organization_id = family_payer.organization_id and guardian.id = family_payer.guardian_id
            join zaltyko.people as person
              on person.organization_id = guardian.organization_id and person.id = guardian.person_id
            where family_payer.organization_id = open_charge.organization_id and family_payer.id = open_charge.payer_id
          ) as payer on true
          left join lateral (
            select gymnast.id, ${displayName(sql.raw("person"))} as name, ${openGroupIds(access, sql.raw("gymnast"))} as group_ids
            from zaltyko.invoice_lines as line
            left join zaltyko.enrollments as enrollment
              on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
            join zaltyko.athletes as gymnast
              on gymnast.organization_id = line.organization_id
             and gymnast.id = coalesce(line.athlete_id, enrollment.athlete_id, open_charge.extra_athlete_id)
            join zaltyko.people as person
              on person.organization_id = gymnast.organization_id and person.id = gymnast.person_id
            where line.organization_id = open_charge.organization_id and line.id = open_charge.invoice_line_id
          ) as athlete on true
          where open_charge.family_id = page.family_id and open_charge.currency = page.currency
        ) as detail
      ), '[]'::jsonb) as items
  `);
  const row = result.rows[0] as Pick<PendingFees, "items" | "totals" | "total">;
  return { items: row.items, totals: row.totals, total: row.total, page: input.page, pageSize: input.pageSize };
}

/**
 * The telephone of who pays what each family owes. Apart, so nobody else who reads what is owed carries it. Nothing when two people
 * pay: the message has one total. A telephone is a contact of the family, so it needs every site, as in the record.
 */
export async function payerPhones(access: DirectoryAccess, familyIds: readonly string[]): Promise<Record<string, string>> {
  if (!access.canSeeMoney || !access.canSeeFamily || !familyIds.length) return {};
  const { rows } = await db.execute(sql`
    with payer as (
      select charge.family_id, min(who.guardian_id::text)::uuid as guardian_id
      from zaltyko.charges as charge
      join zaltyko.invoices as invoice on invoice.organization_id = charge.organization_id and invoice.id = charge.invoice_id
      left join zaltyko.family_payers as who
        on who.organization_id = charge.organization_id and who.id = coalesce(charge.family_payer_id, invoice.family_payer_id)
      where charge.organization_id = ${access.organizationId}::uuid and charge.status in ('due', 'partially_paid')
        and invoice.status not in ('draft', 'void') and ${inSites(access, sql`charge.location_id`)}
        and charge.family_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(familyIds)}::jsonb))
      group by charge.family_id
      having count(distinct who.guardian_id) = 1 and count(*) = count(who.guardian_id)
    )
    select payer.family_id::text as "familyId", contact.value as phone
    from payer
    join zaltyko.guardians as guardian on guardian.organization_id = ${access.organizationId}::uuid and guardian.id = payer.guardian_id and guardian.is_active
    join zaltyko.guardian_contacts as contact
      on contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id and contact.kind = 'phone' and contact.is_primary
  `);
  return Object.fromEntries((rows as Array<{ familyId: string; phone: string }>).map(({ familyId, phone }) => [familyId, phone]));
}

export function listPendingFees(
  scope: OwnerScope,
  input: { page: number; pageSize: number; groupId?: string; extra?: ExtraFilter; monthOnly?: boolean }
): Promise<PendingFees> {
  return pendingFeesByFamily(directoryAccess(scope), input);
}
