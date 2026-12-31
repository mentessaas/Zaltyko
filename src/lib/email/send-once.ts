import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sendEmailWithLogging, type SendEmailOptions } from "./email-service";

/** Whether a message sent with `sendOnce`, or any whose key begins like this, has gone out (by then). */
export async function hasGoneOut(key: string, by: Date = new Date()): Promise<boolean> {
  const result = await db.execute(sql`
    select 1 from public.email_logs
    where status = 'sent' and sent_at <= ${by.toISOString()}::timestamptz and starts_with(idempotency_key, ${`email:${key}`}) limit 1
  `);
  return result.rows.length > 0;
}

/** Tries in a row of a message that somebody is waiting for. After them, one a day like the rest. */
const QUICK_TRIES = 6;

/** The try this message is in: one a day or, when somebody is waiting for it, one every ten minutes. Null while another one is going out. */
async function slotOf(key: string, soon: boolean, now: Date): Promise<string | null> {
  const day = now.toISOString().slice(0, 10);
  if (!soon) return day;
  const { rows } = await db.execute(sql`
    select count(*)::int as tries, coalesce(bool_or(status = 'pending' and created_at > ${now.toISOString()}::timestamptz - interval '2 minutes'), false) as going
    from public.email_logs where starts_with(metadata ->> 'dedupeKey', ${`${key}:`})
  `);
  const { tries, going } = rows[0] as { tries: number; going: boolean };
  if (going) return null;
  return Number(tries) < QUICK_TRIES ? now.toISOString().slice(0, 15) : day;
}

/**
 * A message that matters: it can be asked for every day until it goes out, and
 * goes out once. The sender refuses a key it has seen, also when that time it
 * failed, so each day has its own. With `soon` it is tried again in the next
 * minutes: only for messages that do no harm if they arrive twice, because one
 * that seemed to fail may have left.
 */
export async function sendOnce({ key, soon = false, ...message }: Omit<SendEmailOptions, "dedupeKey"> & { key: string; soon?: boolean }): Promise<boolean> {
  if (await hasGoneOut(`${key}:`)) return true;
  const slot = await slotOf(key, soon, new Date());
  if (!slot) return false;
  return sendEmailWithLogging({ ...message, dedupeKey: `${key}:${slot}` });
}
