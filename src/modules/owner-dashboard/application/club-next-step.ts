/**
 * What a club that already takes its lists has not set up yet, read from what
 * it has: nothing is kept about it. In the order it is offered; the screen
 * shows one at a time (docs/producto/hoy-y-pasar-lista.md).
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logger } from "@/lib/logger";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { canSetGroupFees } from "@/modules/owner-directory/application/group-fees";
import { isCanonicalTeamAccessAvailableCached } from "@/modules/staff/application/canonical-team-access";

import { canSetUp } from "./club-setup";
import type { OwnerScope } from "./owner-scope";

export type NextStep = "equipo" | "cuotas" | "familias";

/** For who sets the club up. An extra: if it cannot be read, the day is shown without it. */
export async function getClubNextSteps(scope: OwnerScope): Promise<NextStep[]> {
  if (!canSetUp(scope)) return [];
  const organizationId = scope.organization.id;
  try {
    const [team, families, fees] = await Promise.all([
      isCanonicalTeamAccessAvailableCached(),
      isFamilyAccessAvailableForPage(),
      canSetGroupFees(),
    ]);
    const result = await db.execute(sql`
      select
        exists (select 1 from zaltyko.attendance_records where organization_id = academy.id and recorded_by_member_id is not null) as "firstList",
        exists (select 1 from zaltyko.attendance_records as record
                join zaltyko.sessions as session on session.organization_id = record.organization_id and session.id = record.session_id
                where record.organization_id = academy.id and record.recorded_by_member_id is not null and session.starts_at < now() - interval '7 days') as "secondWeek",
        (select count(*) from zaltyko.organization_members where organization_id = academy.id and status = 'active') > 1
          ${team ? sql`or exists (select 1 from zaltyko.organization_member_invitations where organization_id = academy.id and status = 'pending')` : sql``}
          as "hasTeam",
        exists (select 1 from zaltyko.guardians where organization_id = academy.id and auth_user_id is not null)
          ${families ? sql`or exists (select 1 from zaltyko.guardian_access_invitations where organization_id = academy.id)` : sql``}
          as "hasFamilies",
        -- A group with a class to charge for, and nobody with a fee yet, not even one by one.
        ${
          fees
            ? sql`exists (select 1 from zaltyko.class_template_groups as link
                join zaltyko.class_templates as class on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
                join zaltyko.groups as academy_group on academy_group.organization_id = link.organization_id and academy_group.id = link.group_id and academy_group.status = 'active'
                where link.organization_id = academy.id)
              and not exists (select 1 from zaltyko.groups where organization_id = academy.id and monthly_price_plan_id is not null)
              and not exists (select 1 from zaltyko.enrollment_price_assignments where organization_id = academy.id)`
            : sql`false`
        } as "needsFees",
        exists (select 1 from zaltyko.guardian_contacts where organization_id = academy.id and kind = 'email') as "hasEmails"
      from zaltyko.organizations as academy where academy.id = ${organizationId}::uuid
    `);
    const club = result.rows[0] as
      | {
          firstList: boolean;
          secondWeek: boolean;
          hasTeam: boolean;
          hasFamilies: boolean;
          needsFees: boolean;
          hasEmails: boolean;
        }
      | undefined;
    // Before the first list there is one thing to do, and it is already the screen.
    if (!club?.firstList) return [];
    return [
      ...(team && !club.hasTeam ? (["equipo"] as const) : []),
      ...(club.needsFees ? (["cuotas"] as const) : []),
      // The invitation goes by email: without any there is nobody to invite.
      ...(families && club.secondWeek && !club.hasFamilies && club.hasEmails ? (["familias"] as const) : []),
    ];
  } catch (error) {
    logger.error("Club next steps failed", error);
    return [];
  }
}
