import { sql } from "drizzle-orm";
import { notFound } from "next/navigation";

import { db } from "@/db";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";
import { adultsWithoutPayer } from "@/modules/families/application/family-adults";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { canSetGroupFees } from "@/modules/owner-directory/application/group-fees";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { readSeasonMonth } from "@/modules/season-fees/application/season-fees";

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
  locationId: asked,
  period,
}: {
  scope: OwnerScope;
  userId: string;
  locationId: string;
  period: string;
}) {
  const organizationId = scope.organization.id;
  // A closed site has no months to prepare.
  const open = await db.execute(sql`
    select id::text from zaltyko.locations where organization_id = ${organizationId}::uuid and is_active = true
  `);
  const active = new Set((open.rows as Array<{ id: string }>).map(({ id }) => id));
  const sites = scope.locations.filter(({ id }) => active.has(id));
  const locationId = active.has(asked) ? asked : sites[0]?.id;
  if (!locationId) notFound();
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
  const month = sortMonth(quote);
  const today = todayIn(quote.timezone);
  const season = await readSeasonMonth(db, organizationId, locationId, period, today);
  const groupLooks = season.length ? await getAcademyLooks(organizationId) : null;
  // The page lets in the owner and administrators; saying who pays asks for every site too.
  const adults =
    scope.member.locationScopeMode === "all"
      ? await adultsWithoutPayer(db, organizationId, [...new Set([...month.held.flatMap(({ key, payer }) => (payer ? [key] : [])), ...season.flatMap(({ held }) => held.flatMap(({ familyId }) => familyId ?? []))])])
      : undefined;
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
        sites={sites.length > 1 ? sites.map(({ id, name }) => ({ id, name })) : []}
        period={period}
        today={today}
        season={season.map((group) => ({ ...group, look: groupLooks?.get(group.groupId) }))}
        month={month}
        looks={Object.fromEntries(
          month.ready.flatMap(({ girls }) =>
            girls.flatMap(({ athleteId }) => (looks[athleteId] ? [[athleteId, looks[athleteId]]] : []))
          )
        )}
        groupFees={groupFees}
        adults={adults}
      />
    </ClubShell>
  );
}
