/**
 * What each group pays a month, for who sets it. Only a reading: the rules are
 * in `groups/application/group-fee-service.ts` (ADR-0033).
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard } from "@/lib/club-ui/design";
import { isGroupFeeAvailable } from "@/modules/groups/application/group-fee-service";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

import { getAcademyLooks } from "./looks";

export interface GroupFeeLine {
  groupId: string;
  name: string;
  locationId: string;
  look: Leotard;
  gymnasts: number;
  /** Without one there is nothing to charge for yet. */
  hasClasses: boolean;
  fee: { amountCents: number; currency: string } | null;
  /**
   * It has a fee, but who joins would not get it: its plan was archived or a
   * class was added later. As `uncoveredClasses`, for who joins today; the join decides again.
   */
  needsReview: boolean;
}

export interface GroupFees {
  /** The one a new fee is in. */
  currency: string;
  groups: GroupFeeLine[];
}

/** Both the switch and the candidate column: an environment may have neither. */
export const canSetGroupFees = async (): Promise<boolean> =>
  isGroupClassEnrollmentEnabled() && (await isGroupFeeAvailable());

/** Null where a group cannot have a fee yet. `scope` is already checked, and only the owner or an admin gets here. */
export async function listGroupFees(scope: OwnerScope): Promise<GroupFees | null> {
  if (!(await canSetGroupFees())) return null;
  const org = sql`${scope.organization.id}::uuid`;
  const sites = scope.selectedLocationId ? [scope.selectedLocationId] : scope.locations.map(({ id }) => id);
  const [found, academy, looks] = await Promise.all([
    db.execute(sql`
      with lesson as (
        select link.group_id, link.class_template_id,
               -- First whole month of who joins today: the one its coverage has to reach.
               (date_trunc('month', greatest(current_date, class.effective_from) - 1) + interval '1 month')::date as first_day
        from zaltyko.class_template_groups as link
        join zaltyko.class_templates as class
          on class.organization_id = link.organization_id and class.id = link.class_template_id
         and class.status = 'active' and (class.effective_to is null or class.effective_to >= current_date)
        where link.organization_id = ${org}
      )
      select academy_group.id::text as "groupId", academy_group.name, academy_group.location_id::text as "locationId",
             (select count(*)::int from zaltyko.group_memberships as member
              join zaltyko.athletes as athlete
                on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
              where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
                and member.status = 'active') as gymnasts,
             exists (select 1 from lesson where lesson.group_id = academy_group.id) as "hasClasses",
             plan.amount_cents::float8 as "amountCents", plan.currency,
             (plan.id is not null and (
               not (plan.is_active and plan.cadence = 'monthly' and plan.amount_cents > 0)
               or exists (
                 select 1 from lesson
                 where lesson.group_id = academy_group.id and not exists (
                   select 1 from zaltyko.price_plan_class_template_coverage as covered
                   where covered.organization_id = academy_group.organization_id and covered.price_plan_id = plan.id
                     and covered.class_template_id = lesson.class_template_id
                     and covered.starts_on <= lesson.first_day
                     and (covered.ends_on is null or covered.ends_on >= (lesson.first_day + interval '1 month' - interval '1 day')::date)
                 )
               )
             )) as "needsReview"
      from zaltyko.groups as academy_group
      left join zaltyko.price_plans as plan
        on plan.organization_id = academy_group.organization_id and plan.id = academy_group.monthly_price_plan_id
      where academy_group.organization_id = ${org} and academy_group.status = 'active'
        and academy_group.location_id = any(${sqlUuidArray(sites)})
      order by lower(academy_group.name), academy_group.id limit 300
    `),
    db.execute(sql`select default_currency as currency from zaltyko.organizations where id = ${org}`),
    getAcademyLooks(scope.organization.id),
  ]);
  type Row = Omit<GroupFeeLine, "look" | "fee"> & { amountCents: number | null; currency: string | null };
  return {
    currency: (academy.rows[0] as { currency: string }).currency,
    groups: (found.rows as unknown as Row[]).flatMap(({ amountCents, currency, ...group }) => {
      const look = looks.get(group.groupId);
      return look ? [{ ...group, look, fee: amountCents !== null && currency ? { amountCents, currency } : null }] : [];
    }),
  };
}
