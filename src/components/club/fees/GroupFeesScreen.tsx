import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import type { GroupFees as Fees } from "@/modules/owner-directory/application/group-fees";
import { db } from "@/db";
import { readCourse } from "@/modules/club-rules/application/club-rules";
import { isSeasonFeesOffered, readSeasonFees } from "@/modules/season-fees/application/agreed";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { sql } from "drizzle-orm";
import { isExtraChargesOffered } from "@/modules/extra-charges/application/extra-charge-storage";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { totalOf } from "@/modules/season-fees/domain/season-fee";
import { firstMonth, readHomes, readSisterRule } from "@/modules/sister-discount/application/sister-discount";
import { isSisterDiscountEnabled } from "@/modules/sister-discount/config";

import { monthName } from "./amounts";
import { monthAway } from "./month";
import { ClubShell } from "../ClubShell";
import { GroupFees } from "./ClubFeesLazy";

/** What the discount changes, in the fees that come next. */
async function readSisters(organizationId: string, today: string) {
  const period = monthAway(today.slice(0, 7), 1);
  const [kept, homes, looks, groups, enrolment, from] = await Promise.all([
    readSisterRule(db, organizationId),
    readHomes(db, organizationId, period, null),
    getAcademyLooks(organizationId),
    db.execute(sql`select id::text as id, name from zaltyko.groups where organization_id = ${organizationId}::uuid and status = 'active' order by lower(name), id`),
    isExtraChargesOffered(),
    firstMonth(db, organizationId, [0, 1, 2, 3, 4].map((ahead) => monthAway(today.slice(0, 7), ahead))),
  ]);
  const names = (groups.rows as Array<{ id: string; name: string }>).map(({ id, name }) => [id, name] as const);
  return {
    kept, enrolment, from: monthName(`${from}-01`),
    homes: homes.map(({ familyId, payer, sisters }) => ({
      familyId, payer,
      sisters: sisters.map(({ athleteId, name, cents, groupIds, season }) => {
        const [groupId, group] = names.find(([id]) => groupIds.includes(id)) ?? [null, null];
        return { athleteId, name, group, look: groupId ? looks.get(groupId) : undefined, cents, pays: season ? totalOf(season) : cents, course: season !== null };
      }),
    })),
  };
}

/** What each group pays. Server-only: `scope` is the one the page already checked for this person. */
export async function GroupFeesScreen({ scope, fees }: { scope: OwnerScope; fees: Fees }) {
  const id = scope.organization.id;
  const season = (await isSeasonFeesOffered())
    ? await Promise.all([readCourse(db, id), readSeasonFees(db, id)]).then(([course, kept]) => ({ course, today: todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid"), kept: Object.fromEntries(kept) }))
    : undefined;
  const sisters = isSisterDiscountEnabled() && scope.member.locationScopeMode === "all" ? await readSisters(id, todayIn(scope.locations[0]?.timezone ?? "Europe/Madrid")) : undefined;
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <GroupFees
        organizationId={scope.organization.id}
        locationId={scope.selectedLocationId}
        fees={fees}
        season={season}
        sisters={sisters}
        siteNames={Object.fromEntries(scope.locations.map(({ id, name }) => [id, name]))}
      />
    </ClubShell>
  );
}
