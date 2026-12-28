import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ExtraOptions } from "@/modules/extra-charges/application/extra-charges";
import type { ExtraKind } from "@/modules/extra-charges/domain/extra-charge";
import { adultsWithoutPayer } from "@/modules/families/application/family-adults";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { ClubShell } from "../ClubShell";
import { ExtraCharge } from "./ClubFeesLazy";

/** «Cobrar otra cosa». Server-only: `scope` and `options` are the ones the page already checked for this person. */
export async function ExtraChargeScreen({ scope, kind, options }: { scope: OwnerScope; kind: ExtraKind | null; options: ExtraOptions }) {
  const organizationId = scope.organization.id;
  const sites = new Set(scope.selectedLocationId ? [scope.selectedLocationId] : scope.locations.map(({ id }) => id));
  const site = scope.locations.find(({ id }) => id === scope.selectedLocationId) ?? scope.locations[0];
  const lacking = [...new Set(options.gymnasts.flatMap(({ familyId, familyPayerId }) => (familyId && !familyPayerId ? [familyId] : [])))];
  const [looks, groups, adults] = await Promise.all([
    getAcademyLooks(organizationId),
    db.execute(sql`
      select id::text, name, location_id::text as "locationId" from zaltyko.groups
      where organization_id = ${organizationId}::uuid and status = 'active' order by lower(name), id limit 300
    `),
    // Saying who pays asks for every site.
    kind && lacking.length && scope.member.locationScopeMode === "all" ? adultsWithoutPayer(db, organizationId, lacking) : undefined,
  ]);
  return (
    <ClubShell member={scope.member} organizationId={organizationId} organizationName={scope.organization.name} locationId={scope.selectedLocationId}>
      <ExtraCharge
        organizationId={organizationId}
        locationId={scope.selectedLocationId}
        kind={kind}
        options={options}
        groups={(groups.rows as Array<{ id: string; name: string; locationId: string }>).flatMap((group) => {
          const look = looks.get(group.id);
          return look && sites.has(group.locationId) ? [{ groupId: group.id, name: group.name, look }] : [];
        })}
        adults={adults}
        today={todayIn(site?.timezone ?? "Europe/Madrid")}
      />
    </ClubShell>
  );
}
