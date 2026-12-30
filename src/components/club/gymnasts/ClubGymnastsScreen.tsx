import { sql } from "drizzle-orm";

import { db } from "@/db";
import { isAthleteProgressAvailableForPage } from "@/modules/athlete-progress/application/athlete-progress-service";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { listAthletes } from "@/modules/owner-directory/application/list-athletes";

import { isSkillLevelsAvailableForPage } from "@/modules/skill-levels/application/skill-level-service";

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
  const [club, notes, levels, initial] = await Promise.all([
    db.execute(sql`
      select country_code as country,
        array(select id::text from zaltyko.locations where organization_id = ${scope.organization.id}::uuid and is_active) as open
      from zaltyko.organizations where id = ${scope.organization.id}::uuid
    `),
    isAthleteProgressAvailableForPage(db),
    isSkillLevelsAvailableForPage(db),
    listAthletes(seen, {
      q: filters.q,
      groupId: filters.groupId,
      status: filters.archived ? "archived" : "active",
      page: 1,
      pageSize: GYMNASTS_PAGE,
    }),
  ]);
  // The open ones first: the record works from the first when she is in no group.
  const open = new Set((club.rows[0]?.open as string[] | undefined) ?? []);
  const sites = [...scope.locations].sort((a, b) => Number(open.has(b.id)) - Number(open.has(a.id)));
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
          seesMoney: scope.member.role === "owner" || scope.member.role === "admin",
          canMove: scope.member.role !== "coach" && isGroupClassEnrollmentEnabled(),
          timezones: Object.fromEntries(sites.map(({ id, timezone }) => [id, timezone ?? "Europe/Madrid"])),
          tools: { notes, levels },
          club: scope.organization.name,
          edit: { country: (club.rows[0]?.country as string | undefined) ?? null },
        }}
        initial={initial}
        sites={oneSite ? scope.locations.map(({ id, name }) => ({ id, name })) : []}
      />
    </ClubShell>
  );
}
