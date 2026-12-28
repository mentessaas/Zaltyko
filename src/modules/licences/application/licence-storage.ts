import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { areLicencesEnabled } from "@/modules/licences/config";

/** From a candidate that needs Elvis's authorization (docs/deployment/candidates/20261229100000_federation_licences_candidate.sql). */
export const LICENCE_COLUMNS = [
  "athlete_id", "charge_name", "created_at", "created_by_member_id", "family_cents", "federation_cents", "held_on", "holder", "id", "kind", "lacks", "organization_id",
  "requested_on", "staff_profile_id", "state", "told_on", "updated_at", "year",
] as const;

let installed = false;
let askAgainAt = 0;

/** The table exactly as reviewed: its columns, forced RLS and no access for clients. Once there, it stays; if it is not, it is asked again in a minute. */
export async function areLicencesInstalled(client: DatabaseClient = db, now = Date.now()): Promise<boolean> {
  if (installed || now < askAgainAt) return installed;
  const result = await client.execute(sql`
    select case when to_regclass('zaltyko.federation_licences') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = 'federation_licences')
        = ${sql.raw(`array[${LICENCE_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`)}
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('zaltyko.federation_licences'))
      and not exists (
        select 1 from pg_roles where rolname in ('anon', 'authenticated')
          and has_table_privilege(oid, to_regclass('zaltyko.federation_licences'), 'SELECT,INSERT,UPDATE,DELETE'))
    end as available
  `);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  askAgainAt = installed ? 0 : now + 60_000;
  return installed;
}

/** Only for tests that install and remove the table. */
export function forgetLicencesInstalled(): void {
  installed = false;
  askAgainAt = 0;
}

/** For the pages and the menu: whatever goes wrong while looking, it is not offered and the rest opens. */
export async function areLicencesOffered(): Promise<boolean> {
  if (!areLicencesEnabled()) return false;
  try {
    return (await isExtraChargesInstalled()) && (await areLicencesInstalled());
  } catch (error) {
    logger.error("licences.availability_failed", error);
    return false;
  }
}
