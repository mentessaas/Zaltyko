import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";

import { isCampsEnabled } from "../config";

/** From a candidate that needs Elvis's authorization (docs/deployment/candidates/20261231220000_camps_candidate.sql). */
const COLUMNS: Readonly<Record<string, readonly string[]>> = {
  camp_signups: ["birth_year", "camp_id", "contact_email", "contact_name", "contact_phone", "created_at", "given_name", "id", "key", "mail", "organization_id", "ours", "paid_on", "privacy_consent_at", "privacy_consent_version", "state", "submission_id", "turn_at", "updated_at", "version"],
  camps: ["age_from", "age_to", "bring", "client_request_id", "closes_at_local", "cost_cents", "created_at", "currency", "day", "decide_on", "ends_on", "id", "minimum", "name", "names_erased_at", "opens_at_local", "organization_id", "outsiders", "place", "places", "price_cents", "shows_plan", "sport", "starts_on", "status", "token", "updated_at", "version", "week"],
};

let installed = false;
let askAgainAt = 0;

/** The tables exactly as reviewed: their columns, forced RLS and no access for clients. Once there, they stay; if not, it is asked again in a minute. */
export async function areCampsInstalled(client: DatabaseClient = db, now = Date.now()): Promise<boolean> {
  if (installed || now < askAgainAt) return installed;
  const checks = Object.entries(COLUMNS).map(([table, columns]) => {
    const name = `'zaltyko.${table}'`;
    return sql.raw(`coalesce((select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = '${table}') = array[${columns.map((column) => `'${column}'`).join(",")}]::text[]
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass(${name}))
      and not exists (select 1 from pg_roles where rolname in ('anon', 'authenticated') and has_table_privilege(oid, to_regclass(${name}), 'SELECT,INSERT,UPDATE,DELETE')), false)`);
  });
  const result = await client.execute(sql`select ${sql.join(checks, sql` and `)} as available`);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  askAgainAt = installed ? 0 : now + 60_000;
  return installed;
}
/** Only for tests that install and remove the tables. */
export function forgetCampsInstalled(): void {
  installed = false;
  askAgainAt = 0;
}
/** Whatever goes wrong while looking, there are no camps and the rest of the club works. */
export async function areCampsOffered(): Promise<boolean> {
  if (!isCampsEnabled()) return false;
  try {
    return await areCampsInstalled();
  } catch (error) {
    logger.error("camps.availability_failed", error);
    return false;
  }
}
