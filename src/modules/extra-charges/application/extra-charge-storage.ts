import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { isExtraChargesEnabled } from "@/modules/extra-charges/config";

/**
 * What each line that is not the month is, and whose. The table comes from a candidate that needs Elvis's authorization
 * (docs/deployment/candidates/20261228180000_extra_charges_candidate.sql). Without it nothing is offered and every reading of
 * what a family owes is as it was.
 */
export const EXTRA_CHARGE_COLUMNS = [
  "athlete_id",
  "created_at",
  "created_by_member_id",
  "federation_cents",
  "invoice_line_id",
  "kind",
  "name",
  "organization_id",
] as const;

let installed = false;
let askAgainAt = 0;

/** The table exactly as reviewed: its columns, forced RLS and no access for clients. Once there, it stays; if it is not, it is asked again in a minute. */
export async function isExtraChargesInstalled(client: DatabaseClient = db, now = Date.now()): Promise<boolean> {
  if (installed || now < askAgainAt) return installed;
  const result = await client.execute(sql`
    select case when to_regclass('zaltyko.extra_charges') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = 'extra_charges')
        = ${sql.raw(`array[${EXTRA_CHARGE_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`)}
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('zaltyko.extra_charges'))
      and not exists (
        select 1 from pg_roles where rolname in ('anon', 'authenticated')
          and has_table_privilege(oid, to_regclass('zaltyko.extra_charges'), 'SELECT,INSERT,UPDATE,DELETE'))
    end as available
  `);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  askAgainAt = installed ? 0 : now + 60_000;
  return installed;
}

/** Only for tests that install and remove the table. */
export function forgetExtraChargesInstalled(): void {
  installed = false;
  askAgainAt = 0;
}

/** For the pages: whatever goes wrong while looking, it is not offered and the rest of the page opens. */
export async function isExtraChargesOffered(): Promise<boolean> {
  if (!isExtraChargesEnabled()) return false;
  try {
    return await isExtraChargesInstalled();
  } catch (error) {
    logger.error("extra_charges.availability_failed", error);
    return false;
  }
}

/**
 * `extra`, beside an invoice line: its gymnast, its kind and its name, all null when the line is the month or the table is not there.
 * It joins one row at most: it never repeats a line.
 */
export const extraJoin = (there: boolean, line: SQL): SQL =>
  there
    ? sql`left join zaltyko.extra_charges as extra on extra.organization_id = ${line}.organization_id and extra.invoice_line_id = ${line}.id`
    : sql`cross join (select null::uuid as athlete_id, null::text as kind, null::text as name) as extra`;
