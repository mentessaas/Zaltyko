import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logger } from "@/lib/logger";
import { listExtraThings } from "@/modules/extra-charges/application/extra-charges";
import { isExtraChargesOffered } from "@/modules/extra-charges/application/extra-charge-storage";
import { listJoinedWithout } from "@/modules/extra-charges/application/joining";
import { sameThing } from "@/modules/extra-charges/domain/extra-charge";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getMonthFees, listPaidFees } from "@/modules/owner-directory/application/club-fees";
import { canSetGroupFees } from "@/modules/owner-directory/application/group-fees";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { directoryAccess } from "@/modules/owner-directory/application/access";
import { listPendingFees, payerPhones } from "@/modules/owner-directory/application/pending-fees";
import { getPaymentReminderOverview } from "@/modules/payment-reminders/application/service";
import { arePaymentRemindersAvailable } from "@/modules/payment-reminders/application/storage";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { ClubShell } from "../ClubShell";
import type { FeeReminders } from "./ClubFees";
import { ClubFees } from "./ClubFeesLazy";
import type { ThingFilter } from "./ExtraThings";

const PAGE = 100;

export interface FeeFilters {
  groupId?: string;
  paid: boolean;
  /** Pages open so far. */
  pages: number;
  /** Only the month, or only one of the other things that are charged. */
  thing?: ThingFilter;
}

/** Which charges can be reminded. An extra: without it the screen works the same. */
async function readReminders(scope: OwnerScope, userId: string): Promise<FeeReminders | null> {
  try {
    if (!(await arePaymentRemindersAvailable(db))) return null;
    const overview = await getPaymentReminderOverview({
      userId,
      organizationId: scope.organization.id,
      locationId: scope.selectedLocationId ?? undefined,
    });
    return {
      more: overview.truncated,
      of: Object.fromEntries(
        overview.items.map((item) => [
          item.chargeId,
          { can: item.canRemind, why: item.blockedReason, last: item.lastRemindedAt },
        ])
      ),
    };
  } catch (error) {
    logger.error("Club fees reminders failed", error);
    return null;
  }
}

/** Who owes, how much and since when. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubFeesScreen({
  scope,
  userId,
  filters: asked,
}: {
  scope: OwnerScope;
  userId: string;
  filters: FeeFilters;
}) {
  const oneSite = !scope.canViewOrganizationAggregate;
  const offered = await isExtraChargesOffered();
  const reading = offered ? listExtraThings(scope) : Promise.resolve(null);
  // A link to something that is no longer there shows everything, not an empty list that looks like nobody owes.
  const wanted = asked.thing ?? null;
  const known = wanted === null || wanted === "month" ? offered : (await reading)?.some(({ kind, name }) => kind === wanted.kind && sameThing(name, wanted.name));
  const thing = known ? wanted : null;
  const filters = { ...asked, thing };
  const list = { page: 1, groupId: filters.groupId, ...(thing === "month" ? { monthOnly: true } : thing ? { extra: thing } : {}) };
  const pageSize = PAGE * filters.pages;
  const [pending, paid, month, looks, groups, reminders, groupFees, things, joined] = await Promise.all([
    listPendingFees(scope, { ...list, pageSize: filters.paid ? 1 : pageSize }),
    listPaidFees(scope, { ...list, pageSize: filters.paid ? pageSize : 1 }),
    getMonthFees(scope),
    getAcademyLooks(scope.organization.id),
    db.execute(sql`
      select id::text, name, location_id::text as "locationId" from zaltyko.groups
      where organization_id = ${scope.organization.id}::uuid and status = 'active' order by lower(name), id limit 300
    `),
    readReminders(scope, userId),
    canSetGroupFees(),
    reading,
    // An extra: without it the screen works the same.
    offered ? listJoinedWithout(scope).catch((error: unknown) => (logger.error("Joined without enrolment failed", error), [])) : [],
  ]);
  // An extra too: without it she is reminded by e-mail, as always.
  const phones = filters.paid
    ? {}
    : await payerPhones(directoryAccess(scope), pending.items.map(({ familyId }) => familyId)).catch((error: unknown) => (logger.error("Club fees phones failed", error instanceof Error ? new Error(error.name) : undefined), {}));
  const sites = new Set(scope.selectedLocationId ? [scope.selectedLocationId] : scope.locations.map(({ id }) => id));
  const site = scope.locations.find(({ id }) => id === scope.selectedLocationId) ?? scope.locations[0];
  const timezone = site?.timezone ?? "Europe/Madrid";
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <ClubFees
        organizationId={scope.organization.id}
        locationId={scope.selectedLocationId}
        sites={scope.locations.length > 1 ? scope.locations.map(({ id, name }) => ({ id, name })) : []}
        allSites={!oneSite}
        filters={filters}
        pending={pending}
        paid={paid}
        canUndo
        month={month}
        groups={(groups.rows as Array<{ id: string; name: string; locationId: string }>).flatMap((group) => {
          const look = looks.get(group.id);
          return look && sites.has(group.locationId) ? [{ groupId: group.id, name: group.name, look }] : [];
        })}
        reminders={reminders}
        phones={phones}
        clubName={scope.organization.name}
        groupFees={groupFees}
        things={things}
        joined={joined}
        today={todayIn(timezone)}
        timezone={timezone}
      />
    </ClubShell>
  );
}
