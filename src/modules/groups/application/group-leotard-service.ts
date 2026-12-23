/**
 * The leotard of a group: its colour and cut. The two columns are a candidate
 * (docs/deployment/candidates/20261223120000_group_leotard_candidate.sql) that
 * no environment has yet. Until they exist every group reads as "not chosen"
 * and choosing one answers 503. Drizzle does not declare them: it would name
 * them in every read of `groups`.
 */
import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { type GroupLeotard, groupLeotardSchema } from "@/modules/groups/domain/group-leotard";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

const EVENT = "group.leotard_changed";

const commandSchema = z.object({
  organizationId: z.guid(),
  groupId: z.guid(),
  leotard: groupLeotardSchema,
  idempotencyKey: z.string().trim().min(8).max(180),
  actor: operationalActorSchema,
});

/** Leotard of a row of `groups`, with or without the columns. */
export const groupLeotardColumn = sql<GroupLeotard>`jsonb_build_object(
  'color', to_jsonb(groups)->>'color', 'cut', to_jsonb(groups)->>'leotard_cut'
)`;

export async function isGroupLeotardAvailable(client: DatabaseClient = db): Promise<boolean> {
  const result = await client.execute(sql`
    select count(*)::int as found from information_schema.columns
    where table_schema = 'zaltyko' and table_name = 'groups' and column_name in ('color', 'leotard_cut')
  `);
  return (result.rows[0] as { found?: unknown } | undefined)?.found === 2;
}

export async function assertGroupLeotardAvailable(tx: TransactionClient): Promise<void> {
  if (await isGroupLeotardAvailable(tx)) return;
  throw new OperationalError("FEATURE_NOT_AVAILABLE", "Elegir el maillot del grupo todavía no está disponible", 503, {
    reason: "group_leotard_unavailable",
  });
}

/** Call after `assertGroupLeotardAvailable` and the authorization of the group's site. */
export async function writeGroupLeotard(
  tx: TransactionClient,
  input: { organizationId: string; groupId: string; leotard: GroupLeotard }
): Promise<void> {
  await tx.execute(sql`
    update zaltyko.groups
    set color = ${input.leotard.color}, leotard_cut = ${input.leotard.cut}, updated_at = now()
    where organization_id = ${input.organizationId}::uuid and id = ${input.groupId}::uuid
  `);
}

/** The director changes the leotard of an active group. */
export async function setGroupLeotard(
  command: z.input<typeof commandSchema>
): Promise<{ groupId: string; leotard: GroupLeotard }> {
  const input = commandSchema.parse(command);
  const { organizationId, groupId, leotard, idempotencyKey, actor } = input;
  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const found = await tx.execute(sql`
      select location_id::text as "locationId", status::text as status, ${groupLeotardColumn} as leotard
      from zaltyko.groups as groups
      where organization_id = ${organizationId}::uuid and id = ${groupId}::uuid
    `);
    const group = found.rows[0] as { locationId: string; status: string; leotard: GroupLeotard } | undefined;
    if (!group) throw new OperationalError("NOT_FOUND", "Grupo no encontrado", 404);

    const access = {
      organizationId,
      locationId: group.locationId,
      actor,
      allowedRoles: ["owner", "admin", "manager"] as const,
    };
    const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    if (prior) {
      await assertOperationalAccess(tx, access);
      assertIdempotencyPayload(prior.payload, { groupId, ...leotard });
      return { groupId, leotard };
    }
    await assertOperationalAccess(tx, { ...access, intent: "write" });
    if (group.status !== "active") throw new OperationalError("NOT_FOUND", "Grupo activo no encontrado", 404);
    await assertGroupLeotardAvailable(tx);

    await writeGroupLeotard(tx, input);
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: group.locationId,
      eventName: EVENT,
      aggregateType: "group",
      aggregateId: groupId,
      idempotencyKey,
      payload: { groupId, ...leotard },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId: group.locationId,
      actorUserId: actor.userId,
      action: EVENT,
      targetType: "group",
      targetId: groupId,
      idempotencyKey,
      before: group.leotard,
      after: leotard,
    });
    return { groupId, leotard };
  });
}
