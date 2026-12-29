import { sql } from "drizzle-orm";

import { db } from "@/db";
import { lastDayOff } from "@/modules/family-access/domain/days-off";
import type { DaysOff } from "@/modules/scheduling/domain/days-off-reason";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { usualHolidays } from "@/modules/group-season/domain/answers";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getClassChoices, getClubWeek } from "@/modules/scheduling/application/club-week";
import { addDays, isIsoDate, startOfWeek, todayIn } from "@/modules/scheduling/domain/calendar";
import { isSessionPlanAvailableForPage } from "@/modules/session-plans/application/session-plan-service";

import { ClubShell } from "../ClubShell";
import { ClubSchedule } from "./ClubScheduleLazy";

/** The holidays there are to announce, in the country of the club: what she would have typed. */
async function holidaysAhead(organizationId: string, today: string): Promise<DaysOff[]> {
  const { rows } = await db.execute(sql`select country_code as country from zaltyko.organizations where id=${organizationId}::uuid`);
  const last = lastDayOff(today);
  return usualHolidays(today, last, (rows[0]?.country as string | undefined) ?? null)
    .filter(({ to }) => to <= last)
    .map(({ name, from, to }) => ({ name, from: from < today ? today : from, to }));
}

/** The week. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubScheduleScreen({
  scope,
  date,
  locationId,
}: {
  scope: OwnerScope;
  date?: string;
  locationId?: string;
}) {
  const coach = scope.member.role === "coach";
  // A coach works one site at a time; the direction may look at all of hers together.
  const site = coach ? scope.selectedLocationId : (scope.locations.find(({ id }) => id === locationId)?.id ?? null);
  const today = todayIn(
    (scope.locations.find(({ id }) => id === site) ?? scope.locations[0])?.timezone ?? "Europe/Madrid"
  );
  const from = startOfWeek(isIsoDate(date) ? date : today);
  const [classes, choices, tellsFamilies, hasPlans] = await Promise.all([
    getClubWeek(scope, { from, to: addDays(from, 6) }, site),
    coach ? null : getClassChoices(scope),
    coach ? false : isFamilyAccessAvailableForPage(),
    isSessionPlanAvailableForPage(db),
  ]);
  const holidays = tellsFamilies ? await holidaysAhead(scope.organization.id, today) : null;
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={site}
    >
      <ClubSchedule
        organizationId={scope.organization.id}
        coach={coach}
        locationId={site}
        from={from}
        today={today}
        readAt={new Date().toISOString()}
        classes={classes}
        sites={scope.locations.map(({ id, name, timezone }) => ({ id, name, timezone: timezone ?? "Europe/Madrid" }))}
        choices={choices}
        canCreate={!coach && isGroupClassEnrollmentEnabled()}
        canEnd={!coach && isGroupClassEnrollmentEnabled()}
        hasPlans={hasPlans}
        tellsFamilies={tellsFamilies}
        holidays={holidays}
      />
    </ClubShell>
  );
}
