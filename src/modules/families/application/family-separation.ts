/**
 * Two families that were joined by mistake: a gymnast leaves the one she shares and has one of her own.
 *
 * - She never belonged there: her place moves with its dates, so the month that is prepared has one family for her and not two.
 * - What has already been charged stays where it is, in the name of who it was charged to. Nothing is charged twice: a month
 *   with her line is hers already, whatever the family (`assertAthletesNotBilled`).
 * - In another family too: she only leaves this one, and nobody goes with her.
 * - The adults who go with her leave the other family. Their link there is closed and not deleted: old invoices need it.
 * - Somebody has to stay with the others, when there was anybody.
 * - Only owner or administrator with every site. It creates no account and sends nothing.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, appendOutboxEvent, assertIdempotencyPayload, findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

import { assertRunsTheClub, setPayerInTx } from "./family-adults";

const EVENT = "family.separated";
const ids = z.array(z.guid()).max(50).transform((all) => [...new Set(all.map((id) => id.toLowerCase()))].sort());

export const familySeparationSchema = z
  .object({
    organizationId: z.guid(),
    /** The family she leaves, with who was in it when the director looked: with somebody else she looks again. */
    familyId: z.guid(),
    sisters: ids.refine((all) => all.length > 0),
    /** Adults who go with her. None: she starts with nobody written down. */
    adults: ids,
  })
  .strict();
const commandSchema = familySeparationSchema.extend({ athleteId: z.guid(), actor: operationalActorSchema.strict(), idempotencyKey: z.string().trim().min(8).max(150) }).strict();

const changed = () => new OperationalError("VERSION_CONFLICT", "Esa familia ha cambiado mientras tanto. Míralo otra vez.", 409);

export async function separateFromFamily(command: z.input<typeof commandSchema>): Promise<{ familyId: string; replayed: boolean }> {
  const input = commandSchema.parse(command);
  const { organizationId, familyId, athleteId, sisters, adults, actor, idempotencyKey } = input;
  const org = sql`${organizationId}::uuid`;
  return db.transaction(async (tx) => {
    // The academy first, as every command that touches its families.
    await lockCommand(tx, organizationId, idempotencyKey);
    await assertRunsTheClub(tx, input);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    if (prior) {
      assertIdempotencyPayload(prior.payload, { athleteId, from: familyId, adults: adults.join(",") });
      return { familyId: String(prior.payload.familyId), replayed: true };
    }
    // The key of preparing its month: neither runs in the middle of the other.
    await lockCommand(tx, organizationId, `monthly-family-scope:${familyId}`);
    await tx.execute(sql`select 1 from zaltyko.families where organization_id = ${org} and id = ${familyId}::uuid and is_active for update`);
    const members = (
      await tx.execute(sql`
        select id::text as id, athlete_id::text as "athleteId", relationship::text as relationship from zaltyko.family_members
        where organization_id = ${org} and family_id = ${familyId}::uuid and ends_on is null order by id for update
      `)
    ).rows as Array<{ id: string; athleteId: string; relationship: string }>;
    const own = members.find((member) => member.athleteId === athleteId.toLowerCase());
    const others = members.filter((member) => member !== own).map((member) => member.athleteId).sort();
    if (!own || others.join() !== sisters.join()) throw changed();

    const links = (
      await tx.execute(sql`
        select link.guardian_id::text as "guardianId",
          exists (select 1 from zaltyko.family_payers as payer where payer.organization_id = link.organization_id and payer.family_id = link.family_id
            and payer.guardian_id = link.guardian_id and payer.is_primary and payer.ends_on is null) as pays
        from zaltyko.family_guardians as link
        join zaltyko.guardians as guardian on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
        where link.organization_id = ${org} and link.family_id = ${familyId}::uuid and link.is_active order by link.created_at, link.id for update of link
      `)
    ).rows as Array<{ guardianId: string; pays: boolean }>;
    const going = links.filter(({ guardianId }) => adults.includes(guardianId));
    if (going.length !== adults.length) throw changed();
    if (links.length && going.length === links.length) {
      throw new OperationalError("INVALID_RELATION", "Alguien tiene que quedarse con las demás gimnastas de esa familia.", 422);
    }

    const elsewhere = (
      await tx.execute(sql`
        select member.family_id::text as id from zaltyko.family_members as member
        join zaltyko.families as family on family.organization_id = member.organization_id and family.id = member.family_id and family.is_active
        where member.organization_id = ${org} and member.athlete_id = ${athleteId}::uuid and member.ends_on is null and member.id <> ${own.id}::uuid
        order by member.starts_on, member.id limit 1
      `)
    ).rows[0] as { id: string } | undefined;
    if (elsewhere && going.length) throw new OperationalError("INVALID_RELATION", "Ya tiene otra familia: sal de esta sin llevarte a nadie.", 422);

    const newFamilyId = elsewhere?.id ?? randomUUID();
    if (elsewhere) {
      await tx.execute(sql`delete from zaltyko.family_members where organization_id = ${org} and id = ${own.id}::uuid`);
    } else {
      await tx.execute(sql`insert into zaltyko.families (id, organization_id) values (${newFamilyId}::uuid, ${org})`);
      await tx.execute(sql`update zaltyko.family_members set family_id = ${newFamilyId}::uuid, updated_at = now() where organization_id = ${org} and id = ${own.id}::uuid`);
    }
    if (going.length) {
      const who = sqlUuidArray(adults);
      await tx.execute(sql`
        insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship, can_view_athletes, can_manage_enrollments)
        select organization_id, ${newFamilyId}::uuid, guardian_id, relationship, can_view_athletes, can_manage_enrollments from zaltyko.family_guardians
        where organization_id = ${org} and family_id = ${familyId}::uuid and guardian_id = any(${who})
      `);
      await tx.execute(sql`update zaltyko.family_guardians set is_active = false, updated_at = now() where organization_id = ${org} and family_id = ${familyId}::uuid and guardian_id = any(${who})`);
      await tx.execute(sql`
        update zaltyko.family_payers set ends_on = greatest(starts_on, current_date), updated_at = now()
        where organization_id = ${org} and family_id = ${familyId}::uuid and guardian_id = any(${who}) and ends_on is null
      `);
      await setPayerInTx(tx, { organizationId, actor, familyId: newFamilyId, guardianId: (going.find(({ pays }) => pays) ?? going[0]!).guardianId });
    }

    const done = { athleteId, from: familyId, familyId: newFamilyId, adults: adults.join(",") };
    await appendOutboxEvent(tx, { organizationId, locationId: null, eventName: EVENT, aggregateType: "family", aggregateId: newFamilyId, idempotencyKey, payload: done });
    await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: actor.userId, action: EVENT, targetType: "family", targetId: newFamilyId, idempotencyKey, before: { familyId }, after: done });
    return { familyId: newFamilyId, replayed: false };
  });
}
