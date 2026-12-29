import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { assertOrganizationAthleteCapacity } from "@/modules/groups/application/organization-athlete-capacity";
import { resolveEffectiveOrganizationEntitlement } from "@/modules/saas-billing/application/entitlement-service";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import { appendAuditEntry, appendOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

const commandSchema = z
  .object({
    organizationId: z.guid(),
    locationId: z.guid(),
    athleteId: z.guid(),
    idempotencyKey: z.string().trim().min(8).max(180),
    actor: operationalActorSchema,
  })
  .strict();

/**
 * A gymnast who had left is back, with her record as it was. Without group or
 * class: those ended when she left, and which ones she comes to now is asked in
 * her record. She counts for the plan again. Asked twice, she is already back.
 */
export async function returnOwnerAthlete(command: z.input<typeof commandSchema>): Promise<{ athleteId: string; isActive: true; replayed: boolean }> {
  const { organizationId, locationId, athleteId, idempotencyKey, actor } = commandSchema.parse(command);
  return db.transaction(async (tx) => {
    // The row of the club first, as when she is archived: two that come back at once do not both take the last place.
    await lockCommand(tx, organizationId, idempotencyKey);
    const member = await assertOperationalAccess(tx, { organizationId, locationId, actor, intent: "write", allowedRoles: ["owner", "admin"] });
    if (member.locationScopeMode !== "all") {
      throw new OperationalError("LOCATION_SCOPE_DENIED", "Para que una gimnasta vuelva necesitas acceso a todas las sedes.", 403);
    }
    const site = await tx.execute(sql`
      select 1 from zaltyko.locations where organization_id = ${organizationId}::uuid and id = ${locationId}::uuid and is_active
    `);
    if (!site.rows[0]) throw new OperationalError("LOCATION_SCOPE_DENIED", "Esa sede no está abierta en el club.", 403);
    const found = await tx.execute(sql`
      select is_active from zaltyko.athletes where organization_id = ${organizationId}::uuid and id = ${athleteId}::uuid for update
    `);
    if (!found.rows[0]) throw new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404);
    if (found.rows[0].is_active === true) return { athleteId, isActive: true, replayed: true };

    await assertOrganizationAthleteCapacity(tx, organizationId, async (client, id) => (await resolveEffectiveOrganizationEntitlement(client, id)).limits.athleteLimit);
    await tx.execute(sql`
      update zaltyko.athletes set is_active = true, updated_at = clock_timestamp()
      where organization_id = ${organizationId}::uuid and id = ${athleteId}::uuid
    `);
    const event = {
      organizationId,
      locationId,
      idempotencyKey: `athlete-return:${idempotencyKey}`,
    };
    await appendOutboxEvent(tx, { ...event, eventName: "athlete.returned", aggregateType: "athlete", aggregateId: athleteId, payload: { athleteId } });
    await appendAuditEntry(tx, {
      ...event,
      actorUserId: actor.userId,
      action: "athlete.returned",
      targetType: "athlete",
      targetId: athleteId,
      before: { isActive: false },
      after: { isActive: true },
    });
    return { athleteId, isActive: true, replayed: false };
  });
}
