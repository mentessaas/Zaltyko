/**
 * What a member may see in the gymnast list, the record and the search. Every
 * read takes the scope `resolveOwnerScope` already checked for this request.
 *
 * - Direction with every site and no site chosen: the whole academy, also
 *   gymnasts with no group yet.
 * - Otherwise one site at a time, as in the rest of the panel.
 * - A coach sees active gymnasts with an open group or class at the site,
 *   without birth date, family or money.
 * - What a member may not see is left out of the answer, not sent as null.
 * - Family contacts need every site, because a tutor is shared by all of them
 *   (same rule as the contact editor). Money is for owner and admin only.
 */
import { type SQL, sql } from "drizzle-orm";

import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

export type DirectoryAccess = Readonly<{
  organizationId: string;
  /** Sites this read covers. */
  locationIds: string[];
  /** The whole academy, also what belongs to no site. */
  wholeAcademy: boolean;
  isCoach: boolean;
  canSeeFamily: boolean;
  canSeeMoney: boolean;
}>;

/** Money is for owner and admin. For answers that need no more than this. */
export const seesMoney = ({ member }: Pick<OwnerScope, "member">) => member.role === "owner" || member.role === "admin";

export function directoryAccess(scope: OwnerScope): DirectoryAccess {
  const { role, locationScopeMode } = scope.member;
  const isCoach = role === "coach";
  return {
    organizationId: scope.organization.id,
    locationIds: scope.selectedLocationId
      ? [scope.selectedLocationId]
      : scope.locations.map((location) => location.id),
    wholeAcademy: scope.canViewOrganizationAggregate && scope.selectedLocationId === null,
    isCoach,
    canSeeFamily: !isCoach && locationScopeMode === "all",
    canSeeMoney: seesMoney(scope),
  };
}

/** Site condition for a table with `location_id`. */
export function inSites(access: DirectoryAccess, column: SQL): SQL {
  return access.wholeAcademy
    ? sql`true`
    : sql`${column} = any(${sqlUuidArray(access.locationIds)})`;
}

/**
 * Condition on `athlete` (alias of zaltyko.athletes). `open` keeps who trains
 * at the site now; otherwise a past link is enough, except for a coach.
 */
export function visibleAthlete(access: DirectoryAccess, open: boolean): SQL {
  if (access.wholeAcademy) return sql`true`;
  const sites = sqlUuidArray(access.locationIds);
  const onlyOpen = open || access.isCoach;
  const past = onlyOpen
    ? sql``
    : sql`
      or exists (
        select 1 from zaltyko.attendance_records as seen_attendance
        where seen_attendance.organization_id = athlete.organization_id
          and seen_attendance.athlete_id = athlete.id
          and seen_attendance.location_id = any(${sites})
      )`;
  return sql`(
    ${access.isCoach ? sql`athlete.is_active and` : sql``} (
      exists (
        select 1 from zaltyko.group_memberships as seen_membership
        join zaltyko.groups as seen_group
          on seen_group.organization_id = seen_membership.organization_id
         and seen_group.id = seen_membership.group_id
        where seen_membership.organization_id = athlete.organization_id
          and seen_membership.athlete_id = athlete.id
          and seen_group.location_id = any(${sites})
          ${onlyOpen ? sql`and seen_membership.status in ('pending', 'active', 'paused')` : sql``}
      )
      or exists (
        select 1 from zaltyko.enrollments as seen_enrollment
        where seen_enrollment.organization_id = athlete.organization_id
          and seen_enrollment.athlete_id = athlete.id
          and seen_enrollment.location_id = any(${sites})
          ${onlyOpen ? sql`and seen_enrollment.status in ('pending', 'trial', 'active', 'paused')` : sql``}
      )
      ${past}
    )
  )`;
}

const FOLD_FROM = "áàäâãåéèëêíìïîóòöôõúùüûñç";
const FOLD_TO = "aaaaaaeeeeiiiiooooouuuunc";

/** Same folding as `searchTerms`, without needing the unaccent extension. */
export function folded(column: SQL): SQL {
  return sql`translate(lower(${column}), ${FOLD_FROM}, ${FOLD_TO})`;
}

/** Up to six words, lower case and without accents. */
export function searchTerms(query: string): string[] {
  return query
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 6);
}

/** Every word somewhere in the text; `%` and `_` are plain characters. */
export function matchesAll(column: SQL, terms: readonly string[]): SQL {
  if (terms.length === 0) return sql`true`;
  return sql`(${sql.join(
    terms.map((term) => sql`${folded(column)} like ${`%${term.replace(/[\\%_]/gu, "\\$&")}%`}`),
    sql` and `
  )})`;
}

/** The words of the search begin words of the text: "al" is Alma before it is Valeria. */
export function beginsWords(column: SQL, terms: readonly string[]): SQL {
  if (terms.length === 0) return sql`true`;
  return sql`(${sql.join(
    terms.map((term) => sql`' ' || ${folded(column)} like ${`% ${term.replace(/[\\%_]/gu, "\\$&")}%`}`),
    sql` and `
  )})`;
}

/** Name as the academy calls her. */
export const displayName = (alias: SQL) =>
  sql`concat_ws(' ', coalesce(nullif(btrim(${alias}.preferred_name), ''), ${alias}.given_name), ${alias}.family_name)`;
/** Every name she can be found by. */
export const searchableName = (alias: SQL) =>
  sql`concat_ws(' ', ${alias}.given_name, ${alias}.preferred_name, ${alias}.family_name)`;

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

/**
 * How a group is recognised: a colour (hex) and a cut. Read through the row's
 * JSON because the columns are a candidate that no environment has yet; until
 * then, and for a group with none chosen, both are null.
 */
export type Leotard = { color: string | null; cut: string | null };
export const leotard = (alias: SQL) =>
  sql`jsonb_build_object('color', to_jsonb(${alias})->>'color', 'cut', to_jsonb(${alias})->>'leotard_cut')`;
