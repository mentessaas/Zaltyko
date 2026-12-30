import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { getClassTitularsByClass, setClassCoaches } from "@/modules/coach-assignment/application/coach-assignment-service";
import { MAX_COACHES_PER_ASSIGNMENT } from "@/modules/coach-assignment/domain/coach-assignment";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * The groups chosen when a coach is invited. Nobody can be named in a class without an account, so they wait in the entry the
 * invitation leaves in the audit log (append-only, ids alone) and her classes are given when she comes in.
 */
export async function assertInvitedGroups(tx: TransactionClient, input: { organizationId: string; locationIds: string[]; groupIds: string[] }): Promise<void> {
  if (!input.groupIds.length) return;
  const found = await tx.execute(sql`
    select count(*)::int as count from zaltyko.groups
    where organization_id = ${input.organizationId}::uuid and id = any(${sqlUuidArray(input.groupIds)})
      and location_id = any(${sqlUuidArray(input.locationIds)}) and status = 'active'
  `);
  if (found.rows[0]?.count !== input.groupIds.length) {
    throw new OperationalError("INVALID_RELATION", "Alguno de esos grupos ya no está en sus sedes. Vuelve a elegirlos.", 422);
  }
}

/** The same request for the same class every time: once done it is not done again, not even after somebody takes her out. */
function requestId(invitationId: string, classTemplateId: string): string {
  const hex = createHash("sha256").update(`invited-class:${invitationId}:${classTemplateId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Best effort, class by class and in the name of who invited her, with that person's permissions of now. */
export async function giveInvitedClasses({ memberId: acceptedMemberId, staffProfileId }: { memberId: string; staffProfileId: string }): Promise<void> {
  try {
    const { rows } = await db.execute(sql`
      select distinct invitation.organization_id::text as "organizationId", invitation.id::text as "invitationId", link.class_template_id::text as "classTemplateId", inviter.id::text as "memberId", inviter.user_id::text as "userId"
      from zaltyko.organization_member_invitations as invitation
      join zaltyko.organization_members as inviter
        on inviter.organization_id = invitation.organization_id and inviter.id = invitation.invited_by_member_id and inviter.status = 'active'
      join zaltyko.audit_log as entry
        on entry.organization_id = invitation.organization_id and entry.target_id = invitation.id
       and entry.target_type = 'organization_member_invitation' and entry.action = 'team.invitation_invite'
      cross join lateral jsonb_array_elements_text(coalesce(entry.metadata -> 'groupIds', '[]'::jsonb)) as chosen(id)
      join zaltyko.class_template_groups as link
        on link.organization_id = invitation.organization_id and link.group_id = chosen.id::uuid
      join zaltyko.class_templates as class
        on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
      join zaltyko.organization_member_invitation_scopes as site
        on site.organization_id = invitation.organization_id and site.invitation_id = invitation.id and site.location_id = class.location_id
      where invitation.accepted_member_id = ${acceptedMemberId}::uuid and invitation.status = 'accepted'
      order by 3
    `);
    for (const { organizationId, invitationId, classTemplateId, memberId, userId } of rows as Array<{ organizationId: string; invitationId: string; classTemplateId: string; memberId: string; userId: string }>) {
      await giveClass({ organizationId, classTemplateId, staffProfileId, actor: { memberId, userId }, clientRequestId: requestId(invitationId, classTemplateId) });
    }
  } catch (error) {
    logger.error("team.invited_classes_unread", error instanceof Error ? new Error(error.name) : undefined);
  }
}

async function giveClass(input: { organizationId: string; classTemplateId: string; staffProfileId: string; actor: { memberId: string; userId: string }; clientRequestId: string }): Promise<void> {
  // Somebody else may be changing who gives it: it is read again once.
  for (const last of [false, true]) {
    const titulars = (await getClassTitularsByClass(db, { organizationId: input.organizationId, classTemplateIds: [input.classTemplateId] }))[input.classTemplateId] ?? [];
    const now = titulars.map((coach) => coach.staffProfileId);
    if (now.includes(input.staffProfileId)) return;
    if (now.length >= MAX_COACHES_PER_ASSIGNMENT) return logger.warn("team.invited_class_full");
    try {
      await setClassCoaches({
        actor: input.actor,
        classTemplateId: input.classTemplateId,
        command: { organizationId: input.organizationId, clientRequestId: input.clientRequestId, staffProfileIds: [...now, input.staffProfileId], expectedStaffProfileIds: now },
      });
      return;
    } catch (error) {
      if (!last && error instanceof OperationalError && error.code === "VERSION_CONFLICT") continue;
      logger.error("team.invited_class_not_given", error instanceof Error ? new Error(error instanceof OperationalError ? error.code : error.name) : undefined);
      return;
    }
  }
}
