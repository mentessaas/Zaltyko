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

/**
 * A message that matters: it can be asked for every day until it goes out, and
 * goes out once. The sender refuses a key it has seen, also when that time it
 * failed, so each day has its own.
 */
export async function sendOnce({ key, ...message }: Omit<SendEmailOptions, "dedupeKey"> & { key: string }): Promise<boolean> {
  if (await hasGoneOut(`${key}:`)) return true;
  return sendEmailWithLogging({ ...message, dedupeKey: `${key}:${new Date().toISOString().slice(0, 10)}` });
}
