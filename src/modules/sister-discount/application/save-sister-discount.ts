import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { assertRunsTheClub } from "@/modules/families/application/family-adults";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { lockCommand } from "@/modules/shared/infrastructure/transactional-records";

import { isSisterDiscountEnabled } from "../config";
import { sisterRuleSchema, type SisterRule } from "../domain/sister-discount";
import { CHANGED, readSisterRule, TARGET } from "./sister-discount";

export const saveSisterDiscountSchema = z.object({ organizationId: z.guid(), seen: z.guid().nullable(), rule: sisterRuleSchema.nullable() }).strict();
const saveCommand = saveSisterDiscountSchema.extend({ actor: operationalActorSchema.strict() }).strict();
const inOrder = (rule: SisterRule | null) => JSON.stringify(rule && [rule.who, rule.second, rule.third, rule.enrolment, [...rule.except].sort()]);

/** What the sisters pay from now on. It charges nobody, and what is prepared already does not change. Families are of the whole club: only for who runs it. */
export async function saveSisterDiscount(command: z.input<typeof saveCommand>): Promise<void> {
  const { organizationId, seen, rule, actor } = saveCommand.parse(command);
  if (!isSisterDiscountEnabled()) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede poner el descuento por hermanas.", 503);
  await db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, TARGET);
    await assertRunsTheClub(tx, { organizationId, actor });
    // A home of another club, or one that is gone, is simply not kept: nobody is left without saving for it.
    const { rows } = rule?.except.length
      ? await tx.execute(sql`select id::text as id from zaltyko.families where organization_id = ${organizationId}::uuid and id = any(${sqlUuidArray(rule.except)})`)
      : { rows: [] };
    const next = rule && { ...rule, except: (rows as Array<{ id: string }>).map(({ id }) => id).sort() };
    const last = await readSisterRule(tx, organizationId);
    // The same sent twice, because the first answer got lost, is one.
    if (inOrder(last.rule) === inOrder(next)) return;
    if (last.seen !== (seen?.toLowerCase() ?? null))
      throw new OperationalError("VERSION_CONFLICT", "Alguien del club ha cambiado esto mientras lo mirabas. Recarga la página y vuelve a hacerlo.", 409);
    await tx.execute(sql`
      insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type, metadata, created_at)
      values (${organizationId}::uuid, ${actor.userId}::uuid, ${CHANGED}, ${TARGET}, ${JSON.stringify({ rule: next })}::jsonb, clock_timestamp())
    `);
  });
}
