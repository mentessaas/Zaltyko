import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { isAdmissionStorageAvailable } from "@/modules/admissions/application/admission-storage";

import { isTrialBookingEnabled } from "../config";

/** From a candidate that needs Elvis's authorization (docs/deployment/candidates/20261231150000_trial_bookings_candidate.sql). */
const COLUMNS = [
  "created_at", "experience", "group_id", "id", "key", "mail", "offered_until", "organization_id", "reminded_at", "request_id", "session_id", "sport", "state",
  "turn_at", "updated_at", "version",
] as const;

let installed = false;
let askAgainAt = 0;

/** The table exactly as reviewed: its columns, forced RLS and no access for clients. Once there, it stays; if it is not, it is asked again in a minute. */
export async function isTrialBookingInstalled(client: DatabaseClient = db, now = Date.now()): Promise<boolean> {
  if (installed || now < askAgainAt) return installed;
  const result = await client.execute(sql`
    select case when to_regclass('zaltyko.trial_bookings') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = 'trial_bookings')
        = ${sql.raw(`array[${COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`)}
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('zaltyko.trial_bookings'))
      and not exists (
        select 1 from pg_roles where rolname in ('anon', 'authenticated')
          and has_table_privilege(oid, to_regclass('zaltyko.trial_bookings'), 'SELECT,INSERT,UPDATE,DELETE'))
    end as available
  `);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  askAgainAt = installed ? 0 : now + 60_000;
  return installed;
}
/** Only for tests that install and remove the table. */
export function forgetTrialBookingInstalled(): void {
  installed = false;
  askAgainAt = 0;
}

/** Whatever goes wrong while looking, it is not offered and the form of always is there. */
export async function isTrialBookingOffered(): Promise<boolean> {
  if (!isTrialBookingEnabled()) return false;
  try {
    return (await isAdmissionStorageAvailable(db)) && (await isTrialBookingInstalled());
  } catch (error) {
    logger.error("trial_booking.availability_failed", error);
    return false;
  }
}
