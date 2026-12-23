import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { canSetGroupFees } from "@/modules/owner-directory/application/group-fees";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { ClubShell } from "../ClubShell";
import { MonthFees } from "./ClubFeesLazy";
import { sortMonth } from "./month";

/** The group each gymnast of the academy wears: the first one by name when she is in several. */
async function readLooks(organizationId: string): Promise<Record<string, LeotardLook>> {
  const [looks, members] = await Promise.all([
    getAcademyLooks(organizationId),
    db.execute(sql`
      select distinct on (member.athlete_id) member.athlete_id::text as "athleteId", academy_group.id::text as "groupId"
      from zaltyko.group_memberships member
      join zaltyko.groups academy_group
        on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
       and academy_group.status = 'active'
      where member.organization_id = ${organizationId}::uuid and member.status in ('pending', 'active', 'paused')
      order by member.athlete_id, lower(academy_group.name), academy_group.id
    `),
  ]);
  return Object.fromEntries(
    (members.rows as Array<{ athleteId: string; groupId: string }>).flatMap(({ athleteId, groupId }) => {
      const look = looks.get(groupId);
      return look ? [[athleteId, look]] : [];
    })
  );
}

/** The fees of a month at one site. Server-only: `scope` is the one the page already checked for this person. */
export async function MonthFeesScreen({
  scope,
  userId,
  locationId,
  period,
}: {
  scope: OwnerScope;
  userId: string;
  locationId: string;
  period: string;
}) {
  const organizationId = scope.organization.id;
  const [quote, looks, groupFees] = await Promise.all([
    getMonthlyInvoiceOptions({
      organizationId,
      locationId,
      servicePeriod: period,
      actor: { userId, memberId: scope.member.id },
    }),
    readLooks(organizationId),
    canSetGroupFees(),
  ]);
  return (
    <ClubShell
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      {/* Another month or another site starts from nothing. */}
      <MonthFees
        key={`${locationId}:${period}`}
        organizationId={organizationId}
        locationId={locationId}
        sites={scope.locations.length > 1 ? scope.locations.map(({ id, name }) => ({ id, name })) : []}
        period={period}
        today={todayIn(quote.timezone)}
        month={sortMonth(quote)}
        looks={looks}
        groupFees={groupFees}
      />
    </ClubShell>
  );
}
