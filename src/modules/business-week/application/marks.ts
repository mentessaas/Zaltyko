import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { localDate } from "@/modules/habitual-use/domain/local-time";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { isAdviceId, LONGEST_REST } from "../domain/advice";
import type { WeekMark } from "../domain/facts";

/**
 * What the direction marks as done, or leaves for another week. It is an action of a member and nothing else, so it lives where the
 * actions of the members live: the audit log. No table of its own. To undo it is another line, never a line less.
 */
const MARKED = "business_week.marked";
const UNDONE = "business_week.undone";

export const markSchema = z
  .object({
    organizationId: z.guid(),
    /** Made by the browser: the same one sent twice is one. */
    mark: z.guid(),
    advice: z.string().refine(isAdviceId),
    state: z.enum(["done", "later"]),
    about: z.array(z.union([z.guid(), z.literal("club")])).min(1).max(500),
  })
  .strict();
export const undoSchema = markSchema.pick({ organizationId: true, mark: true }).strict();

export async function readMarks(organizationId: string, now: Date, zone: string): Promise<WeekMark[]> {
  const result = await db.execute(sql`
    select marked.metadata, marked.created_at from zaltyko.audit_log as marked
    where marked.organization_id = ${organizationId}::uuid and marked.action = ${MARKED}
      and marked.created_at > ${now.toISOString()}::timestamptz - make_interval(days => ${LONGEST_REST + 1}::int)
      and not exists (select 1 from zaltyko.audit_log as undone where undone.organization_id = marked.organization_id
        and undone.action = ${UNDONE} and undone.request_id = marked.request_id)
    order by marked.created_at desc limit 500
  `);
  return (result.rows as Array<{ metadata: { advice: string; state: WeekMark["state"]; about: string[] }; created_at: string | Date }>).map(({ metadata, created_at }) => ({
    advice: metadata.advice, state: metadata.state, about: metadata.about, on: localDate(new Date(created_at), zone),
  }));
}

/** The log only grows: nobody has this many things to do in a day. */
const MOST_IN_A_DAY = 60;

/** The caller has checked who it is and that she runs this club. */
export async function saveMark(userId: string, { organizationId, mark, advice, state, about }: z.output<typeof markSchema>): Promise<void> {
  const today = await db.execute(sql`
    select count(*)::int as n from zaltyko.audit_log where organization_id = ${organizationId}::uuid and action = ${MARKED} and created_at > now() - interval '1 day'
  `);
  if (Number(today.rows[0]?.n) >= MOST_IN_A_DAY) throw new OperationalError("ASKED_TOO_OFTEN", "Has marcado muchas cosas hoy. Vuelve mañana.", 429);
  await db.execute(sql`
    insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type, request_id, idempotency_key, metadata)
    values (${organizationId}::uuid, ${userId}::uuid, ${MARKED}, 'business_week', ${mark}, ${`business-week:${mark}`}, ${JSON.stringify({ advice, state, about })}::jsonb)
    on conflict (organization_id, idempotency_key) where idempotency_key is not null do nothing
  `);
}

export async function undoMark(userId: string, { organizationId, mark }: z.output<typeof undoSchema>): Promise<void> {
  await db.execute(sql`
    insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type, request_id, idempotency_key, metadata)
    values (${organizationId}::uuid, ${userId}::uuid, ${UNDONE}, 'business_week', ${mark}, ${`business-week:${mark}:undone`}, '{}'::jsonb)
    on conflict (organization_id, idempotency_key) where idempotency_key is not null do nothing
  `);
}
