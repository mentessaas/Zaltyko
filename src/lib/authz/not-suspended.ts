import { sql, type AnyColumn, type SQL } from "drizzle-orm";

/**
 * «Suspend» in the super admin panel only marks the old profile, and the tables
 * of a club know nothing of it. Whoever reads a membership adds this condition,
 * so that a suspended person stops at once and not when their session ends.
 */
export function notSuspended(userId: AnyColumn | SQL): SQL {
  return sql`not exists (
    select 1 from public.profiles suspended
    where suspended.user_id = ${userId} and (suspended.is_suspended or not suspended.can_login)
  )`;
}
