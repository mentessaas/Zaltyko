import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";
import { getFutureClasses, leaveFutureClasses } from "@/modules/coach-assignment/application/coach-assignment-service";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, assertIdempotencyPayload } from "@/modules/shared/infrastructure/transactional-records";
import {
  assertFreeTeamSeatAvailable,
  assertManager,
  assertOperationalOrganization,
  assertPlanWritable,
  lockOwnerCommand,
  ownerCommand,
  teamTransaction,
  type CommandInput,
  type OwnerInput,
} from "@/modules/staff/application/canonical-team-access";
import {
  canChangeMemberAccess,
  teamInvitationIdSchema,
  teamMemberVersionSchema,
  type TeamInviterAuthority,
  type TeamMemberAccess,
  type TeamMemberAccessResult,
  type TeamMemberRole,
  type TeamMemberStatus,
} from "@/modules/staff/domain/team-access-contract";

/**
 * Taking somebody's access to the academy away, and giving it back.
 * docs/producto/quitar-acceso.md
 *
 * It is the state of her membership: `suspended` is what the club takes away
 * and can give back; `revoked` stays for an account that was erased and never
 * comes back. Every request reads that state again, so there is no session to
 * close: the next one she makes is refused, on the web and on the phone.
 */

type MemberInput = OwnerInput & { memberId: string };
type ChangeInput = CommandInput & { memberId: string; version: string };

interface Member {
  id: string;
  name: string;
  role: TeamMemberRole;
  status: TeamMemberStatus;
  version: string;
  staffProfileIds: string[];
}

/** Whoever may be acted on; the rest answers like in the invitations, or as if she did not exist. */
async function readMember(
  tx: TransactionClient,
  input: MemberInput,
  authority: TeamInviterAuthority,
  lock: boolean
): Promise<Member> {
  const { organizationId, memberId } = input;
  if (lock)
    await tx.execute(sql`select id from zaltyko.organization_members
      where organization_id = ${organizationId}::uuid and id = ${memberId}::uuid for update`);
  const result = await tx.execute(sql`
    select member.id::text, member.role::text, member.status::text, member.location_scope_mode::text as mode,
      (member.updated_at at time zone 'UTC')::text as changed,
      array(select scope.location_id::text from zaltyko.member_location_scopes scope
        where scope.organization_id = member.organization_id and scope.member_id = member.id order by 1) as sites,
      array(select profile.id::text from zaltyko.staff_profiles profile
        where profile.organization_id = member.organization_id and profile.member_id = member.id order by profile.created_at, profile.id) as profiles,
      coalesce((select btrim(person.given_name || ' ' || person.family_name) from zaltyko.staff_profiles profile
        join zaltyko.people person on person.organization_id = profile.organization_id and person.id = profile.person_id
        where profile.organization_id = member.organization_id and profile.member_id = member.id
        order by profile.created_at, profile.id limit 1), '') as name
    from zaltyko.organization_members member
    where member.organization_id = ${organizationId}::uuid and member.id = ${memberId}::uuid
  `);
  const row = result.rows[0] as
    | {
        id: string;
        role: TeamMemberRole;
        status: TeamMemberStatus;
        mode: string;
        changed: string;
        sites: string[];
        profiles: string[];
        name: string;
      }
    | undefined;
  if (row?.id === input.actor.memberId) {
    throw new OperationalError(
      "FORBIDDEN",
      "No puedes quitarte el acceso a ti. Pídeselo a otra persona de la dirección.",
      403
    );
  }
  const allowed =
    row &&
    canChangeMemberAccess(
      { ...authority, memberId: input.actor.memberId },
      { id: row.id, role: row.role, locationIds: row.mode === "all" ? null : row.sites }
    );
  if (!row || (!allowed && authority.role === "manager")) {
    throw new OperationalError("NOT_FOUND", "No encontramos a esa persona en el equipo.", 404);
  }
  if (!allowed) {
    throw new OperationalError(
      "FORBIDDEN",
      row.role === "owner"
        ? "El acceso de quien dirige la academia no se cambia desde aquí."
        : "Solo quien dirige la academia puede cambiar el acceso de la administración.",
      403
    );
  }
  const { id, name, role, status, mode, changed, sites, profiles } = row;
  const version = `v1_${createHash("sha256")
    .update(JSON.stringify([organizationId, id, role, status, mode, sites, changed]))
    .digest("hex")}`;
  return { id, name, role, status, version, staffProfileIds: profiles };
}

/** Who she is and what taking her access away changes, to say it before. Writes nothing. */
export async function previewMemberAccess(input: MemberInput): Promise<TeamMemberAccess> {
  teamInvitationIdSchema.parse(input.memberId);
  return teamTransaction(async (tx) => {
    const { staffProfileIds, ...member } = await readMember(tx, input, await assertManager(tx, input), false);
    const future = await getFutureClasses(tx, { organizationId: input.organizationId, staffProfileIds });
    const links = await tx.execute(sql`select count(*)::int as pending from zaltyko.organization_member_invitations
      where organization_id = ${input.organizationId}::uuid and invited_by_member_id = ${member.id}::uuid
        and status = 'pending' and expires_at > clock_timestamp()`);
    return {
      ...member,
      classes: future.classes.map(({ name }) => name),
      sessions: future.sessions,
      uncovered: future.uncovered,
      invitations: Number(links.rows[0]?.pending ?? 0),
    };
  });
}

async function changeAccess(
  input: ChangeInput,
  operation: "member_suspend" | "member_restore",
  /** What only this one checks and does, before the state changes. */
  apply: (
    tx: TransactionClient,
    member: Member
  ) => Promise<{ sessions: number; uncovered: number; trace: Record<string, unknown> }>
): Promise<TeamMemberAccessResult> {
  const memberId = teamInvitationIdSchema.parse(input.memberId);
  const version = teamMemberVersionSchema.parse(input.version);
  const [from, to] =
    operation === "member_suspend" ? (["active", "suspended"] as const) : (["suspended", "active"] as const);
  const command = ownerCommand(input, operation, { memberId, version });
  const auditKey = `team_member_${createHash("sha256").update(`${input.actor.userId}:${command.key}`).digest("hex")}`;
  const { organizationId } = input;
  return teamTransaction(async (tx) => {
    const authority = await lockOwnerCommand(tx, input, command.key);
    // Its entry in the audit is also the receipt: an answer that was lost is given again, and nothing is done twice.
    const prior = await tx.execute(sql`select after from zaltyko.audit_log
      where organization_id = ${organizationId}::uuid and idempotency_key = ${auditKey}`);
    const receipt = prior.rows[0]?.after as
      (Omit<TeamMemberAccessResult, "id" | "replayed"> & { operation: string; requestHash: string }) | undefined;
    if (receipt) {
      assertIdempotencyPayload({ ...receipt }, { operation, requestHash: command.hash });
      return {
        id: memberId,
        status: receipt.status,
        sessions: receipt.sessions,
        uncovered: receipt.uncovered,
        replayed: true,
      };
    }

    const member = await readMember(tx, input, authority, true);
    if (member.status !== from && member.status !== to) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Esa cuenta ya no existe. Si vuelve al equipo, invítala.",
        409
      );
    }
    if (member.version !== version) {
      throw new OperationalError(
        "VERSION_CONFLICT",
        "Su acceso ha cambiado mientras lo mirabas. Míralo otra vez antes de seguir.",
        409
      );
    }
    if (member.status === to) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        to === "active" ? "Ya tiene acceso." : "Ya no tenía acceso.",
        409
      );
    }
    const { sessions, uncovered, trace } = await apply(tx, member);
    await tx.execute(sql`update zaltyko.organization_members set status = ${to}, updated_at = clock_timestamp()
      where organization_id = ${organizationId}::uuid and id = ${memberId}::uuid`);
    await appendAuditEntry(tx, {
      organizationId,
      locationId: null,
      actorUserId: input.actor.userId,
      action: `team.${operation}`,
      targetType: "organization_member",
      targetId: memberId,
      idempotencyKey: auditKey,
      before: { status: from },
      after: { status: to, sessions, uncovered, operation, requestHash: command.hash },
      metadata: { memberId: input.actor.memberId, ...trace },
    });
    return { id: memberId, status: to, sessions, uncovered, replayed: false };
  });
}

/** Allowed in a read-only academy too: it only takes something away. */
export function takeMemberAccess(input: ChangeInput): Promise<TeamMemberAccessResult> {
  return changeAccess(input, "member_suspend", async (tx, { id, staffProfileIds }) => {
    // The links she sent expire for good: they would work again the day she came back. "Enlace nuevo" gives another.
    const links = await tx.execute(sql`update zaltyko.organization_member_invitations
      set expires_at = clock_timestamp(), updated_at = clock_timestamp()
      where organization_id = ${input.organizationId}::uuid and invited_by_member_id = ${id}::uuid
        and status = 'pending' and expires_at > clock_timestamp() returning id::text`);
    const { classes, sessions, uncovered, sessionIds } = await leaveFutureClasses(tx, {
      organizationId: input.organizationId,
      staffProfileIds,
    });
    return {
      sessions,
      uncovered,
      trace: {
        staffProfileIds,
        classTemplateIds: classes.map((item) => item.id),
        sessionIds,
        invitationIds: links.rows.map((row) => row.id),
      },
    };
  });
}

/** The same role and sites she had. It adds somebody to the team, so it asks what an invitation asks. */
export function returnMemberAccess(input: ChangeInput): Promise<TeamMemberAccessResult> {
  return changeAccess(input, "member_restore", async (tx) => {
    await assertOperationalOrganization(tx, input.organizationId);
    await assertPlanWritable(tx, input.organizationId);
    await assertFreeTeamSeatAvailable(tx, input.organizationId, null);
    return { sessions: 0, uncovered: 0, trace: {} };
  });
}
