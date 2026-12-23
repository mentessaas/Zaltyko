import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { listAthletes } from "@/modules/owner-directory/application/list-athletes";

import { ClubShell } from "../ClubShell";
import { ClubGymnasts } from "./ClubGymnasts";
import { GYMNASTS_PAGE } from "./facts";

export interface GymnastFilters {
  q?: string;
  groupId?: string;
  archived: boolean;
}

/** Every gymnast the person may see. Server-only: `scope` is the one the page checked. */
export async function ClubGymnastsScreen({ scope, filters }: { scope: OwnerScope; filters: GymnastFilters }) {
  // Who has every site sees the whole club; the rest work one site at a time.
  const oneSite = !scope.canViewOrganizationAggregate;
  const seen: OwnerScope = oneSite ? scope : { ...scope, selectedLocationId: null };
  const initial = await listAthletes(seen, {
    q: filters.q,
    groupId: filters.groupId,
    status: filters.archived ? "archived" : "active",
    page: 1,
    pageSize: GYMNASTS_PAGE,
  });
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <ClubGymnasts
        scope={{
          organizationId: scope.organization.id,
          locationId: oneSite ? (scope.selectedLocationId ?? scope.locations[0]?.id ?? null) : null,
          coach: scope.member.role === "coach",
          canPlace: ["owner", "admin"].includes(scope.member.role) && scope.member.locationScopeMode === "all",
          timezones: Object.fromEntries(scope.locations.map(({ id, timezone }) => [id, timezone ?? "Europe/Madrid"])),
        }}
        initial={initial}
        sites={oneSite ? scope.locations.map(({ id, name }) => ({ id, name })) : []}
      />
    </ClubShell>
  );
}
