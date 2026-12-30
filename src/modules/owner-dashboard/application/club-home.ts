/**
 * What the club is made of, in one read: its groups with their leotards, the
 * team, the plan and its own data. Each part only for who may manage it; one
 * that cannot be read is named in `missing` and the rest is shown.
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard } from "@/lib/club-ui/design";
import { logger } from "@/lib/logger";
import { getProductPlanPublicName } from "@/lib/plans/catalog";
import { getGroupsByCoach, isCoachAssignmentAvailableForPage } from "@/modules/coach-assignment/application/coach-assignment-service";
import { getTeamAvatars } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import type { StaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";
import { getAcademyLooks, readStoredLeotards } from "@/modules/owner-directory/application/looks";
import {
  getOwnerAcademySettings,
  type OwnerAcademySettings,
} from "@/modules/organizations/application/owner-academy-settings";
import { getOrganizationUsage } from "@/modules/saas-billing/application/organization-usage";
import {
  isCanonicalTeamAccessAvailableCached,
  listCanonicalTeamAccess,
} from "@/modules/staff/application/canonical-team-access";
import type {
  TeamAccessChange,
  TeamInvitationRole,
  TeamLocation,
  TeamMemberRole,
  TeamMemberStatus,
} from "@/modules/staff/domain/team-access-contract";
import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";

import type { OwnerScope } from "./owner-scope";
import { sqlUuidArray } from "./sql-uuid-array";

export interface HomeGroup {
  groupId: string;
  name: string;
  locationId: string;
  memberCount: number;
  look: Leotard;
  /** The director chose it. Otherwise it is only proposed, and can move when another group changes. */
  chosen: boolean;
}

export interface TeamPerson {
  key: string;
  /** Empty for a member whose record nobody has filled in. */
  name: string;
  role: TeamMemberRole | null;
  you: boolean;
  staffProfileId: string | null;
  /** In the team without an account of their own: they can be invited. */
  account: boolean;
  groupIds: string[];
  /** What who is looking may do with her access. */
  accessChange: TeamAccessChange | null;
  /** How she draws herself, if she has. */
  avatar?: StaffAvatar;
}

/** What the screen needs of one. The email stays in the server. */
export interface TeamPending {
  id: string;
  name: string;
  expired: boolean;
  expiresAt: string;
  revision: number;
}

export interface ClubTeam {
  people: TeamPerson[];
  /** Who was in it and had her access taken away. The app of the phones does not show them. */
  withoutAccess: TeamPerson[];
  invitations: TeamPending[];
  /** Null when this person cannot invite. */
  invite: { roles: TeamInvitationRole[]; sites: TeamLocation[]; /** Classes can be given to somebody by name. */ classes: boolean } | null;
}

export interface ClubHome {
  groups: HomeGroup[];
  /** Choosing a leotard needs columns that an environment may not have yet. */
  canDress: boolean;
  programs: Array<{ id: string; name: string }>;
  /** The open ones: a closed site takes no new groups. */
  sites: Array<{ id: string; name: string }>;
  team: ClubTeam | null;
  plan: { name: string; gymnasts: number; limit: number | null } | null;
  academy: OwnerAcademySettings | null;
  /** Parts this person has and could not be read now. */
  missing: ClubPart[];
}

export type ClubPart = "groups" | "team" | "plan" | "academy";

async function readTeam(scope: OwnerScope, userId: string): Promise<ClubTeam | null> {
  const { member, organization } = scope;
  const can = ownerWorkspaceCapabilitiesFor(member, {
    teamAccessEnabled: await isCanonicalTeamAccessAvailableCached(),
  });
  if (!can.canManageTeamAccess) return null;
  const actor = { userId, memberId: member.id };
  const [access, groups, avatars, classes] = await Promise.all([
    listCanonicalTeamAccess({ organizationId: organization.id, actor }),
    getGroupsByCoach({ organizationId: organization.id, locationIds: scope.locations.map(({ id }) => id) }),
    getTeamAvatars(organization.id),
    isCoachAssignmentAvailableForPage(db),
  ]);
  const person = (input: Omit<TeamPerson, "groupIds">): TeamPerson => ({
    ...input,
    groupIds: (input.staffProfileId && groups.get(input.staffProfileId)) || [],
  });
  const members = (wanted: TeamMemberStatus) =>
    access.members
      .filter(({ status }) => status === wanted)
      .map((item) =>
        person({
          key: item.id,
          name: item.staffProfile?.name ?? "",
          role: item.role,
          you: item.id === member.id,
          staffProfileId: item.staffProfile?.id ?? null,
          account: true,
          accessChange: item.accessChange,
          ...(avatars.has(item.id) ? { avatar: avatars.get(item.id) } : {}),
        })
      );
  return {
    people: [
      ...members("active"),
      ...access.linkableStaffProfiles.map((item) =>
        person({
          key: item.id,
          name: item.name,
          role: null,
          you: false,
          staffProfileId: item.id,
          account: false,
          accessChange: null,
        })
      ),
    ],
    withoutAccess: members("suspended"),
    invitations: access.invitations
      .filter(({ status }) => status === "pending")
      .map(({ id, person: { name }, expired, expiresAt, revision }) => ({ id, name, expired, expiresAt, revision })),
    invite: { roles: access.viewer.invitableRoles, sites: access.activeLocations, classes },
  };
}

/** The groups of a management scope with their leotards, and what a new one needs. */
export async function readClubGroups(
  scope: OwnerScope
): Promise<Pick<ClubHome, "groups" | "canDress" | "programs" | "sites">> {
  const organizationId = scope.organization.id;
  const allowed = sqlUuidArray(scope.locations.map(({ id }) => id));
  const [found, programs, sites, looks, stored] = await Promise.all([
    db.execute(sql`
      select academy_group.id::text as "groupId", academy_group.name, academy_group.location_id::text as "locationId",
             (select count(*)::int from zaltyko.group_memberships as member
              join zaltyko.athletes as athlete
                on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
              where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
                and member.status = 'active') as "memberCount"
      from zaltyko.groups as academy_group
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
        and academy_group.location_id = any(${allowed})
      order by lower(academy_group.name), academy_group.id limit 300
    `),
    db.execute(sql`
      select program.id::text, program.name from zaltyko.programs as program
      left join zaltyko.organization_sports as sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      where program.organization_id = ${organizationId}::uuid and program.status = 'active'
      -- What the club trains first, first.
      order by program.kind = 'gymnastics_sport' desc, coalesce(sport.role = 'primary', false) desc, program.name limit 50
    `),
    db.execute(sql`
      select id::text, name from zaltyko.locations
      where organization_id = ${organizationId}::uuid and is_active and id = any(${allowed})
      order by name, id limit 300
    `),
    getAcademyLooks(organizationId),
    readStoredLeotards(organizationId),
  ]);
  return {
    groups: (found.rows as unknown as Array<Omit<HomeGroup, "look" | "chosen">>).flatMap((group) => {
      const look = looks.get(group.groupId);
      return look ? [{ ...group, look, chosen: stored?.has(group.groupId) ?? false }] : [];
    }),
    canDress: stored !== null,
    programs: programs.rows as Array<{ id: string; name: string }>,
    sites: sites.rows as Array<{ id: string; name: string }>,
  };
}

export async function getClubHome(scope: OwnerScope, userId: string): Promise<ClubHome> {
  const can = ownerWorkspaceCapabilitiesFor(scope.member);
  const actor = { userId, memberId: scope.member.id };
  const missing: ClubPart[] = [];
  const orNull = <T>(part: ClubPart, read: Promise<T>): Promise<T | null> =>
    read.catch((error: unknown) => {
      logger.error("Club home part failed", error, { part });
      missing.push(part);
      return null;
    });
  const [groups, team, usage, academy] = await Promise.all([
    orNull("groups", readClubGroups(scope)),
    orNull("team", readTeam(scope, userId)),
    can.canManageSubscription
      ? orNull(
          "plan",
          db.transaction((tx) => getOrganizationUsage(tx, scope.organization.id))
        )
      : null,
    // Only the owner with every site changes the data of the academy.
    can.canManageStaffProfiles
      ? orNull("academy", getOwnerAcademySettings({ organizationId: scope.organization.id, actor }))
      : null,
  ]);
  const gymnasts = usage?.resources.find(({ resource }) => resource === "athletes");
  return {
    ...(groups ?? { groups: [], canDress: false, programs: [], sites: [] }),
    team,
    plan:
      usage && gymnasts
        ? {
            name: ["starter", "growth"].includes(usage.planCode) ? "Club" : getProductPlanPublicName(usage.planCode),
            gymnasts: gymnasts.current,
            limit: gymnasts.limit,
          }
        : null,
    academy,
    missing,
  };
}
