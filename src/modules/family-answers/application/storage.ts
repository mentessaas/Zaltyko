import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { isFamilyAnswersFlagOn } from "@/modules/family-answers/domain/family-answers";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * Answers need both flags and the candidate
 * docs/deployment/candidates/20261224130000_family_answers_candidate.sql, which
 * waits for Elvis's authorization. It only reads the catalogue.
 */
export const FAMILY_ANSWERS_TABLES = {
  family_notice_questions: ["closes_at", "created_at", "notice_id", "organization_id", "reminded_at"],
  family_notice_athletes: ["answer", "answered_at", "answered_by_guardian_id", "athlete_id", "notice_id", "organization_id"],
} as const satisfies Record<string, readonly string[]>;

const tables = Object.entries(FAMILY_ANSWERS_TABLES);
const each = (check: (table: string, columns: readonly string[]) => SQL) =>
  sql.join(tables.map(([table, columns]) => check(table, columns)), sql` and `);
const relation = (table: string) => sql.raw(`'zaltyko.${table}'`);

export async function isFamilyAnswersStorageAvailable(client: DatabaseClient): Promise<boolean> {
  const result = await client.execute(sql`
    select case when ${each((table) => sql`to_regclass(${relation(table)}) is not null`)} then
      ${each(
        (table, columns) => sql`(select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
          where table_schema='zaltyko' and table_name=${table}) = ${sql.raw(`array[${columns.map((name) => `'${name}'`).join(",")}]::text[]`)}`
      )}
      and ${each(
        (table) => sql`(select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid=to_regclass(${relation(table)}))`
      )}
      and ${each(
        (table) => sql`not coalesce((select bool_or(has_table_privilege(r.oid, ${relation(table)}, 'SELECT,INSERT,UPDATE,DELETE'))
          from pg_roles r where r.rolname in ('anon','authenticated')), false)`
      )}
      and exists (select 1 from pg_constraint where conrelid=to_regclass('zaltyko.family_notices')
        and conname='family_notices_kind_check' and pg_get_constraintdef(oid) like '%level_passed%')
    else false end as available`);
  return (result.rows[0] as { available?: unknown } | undefined)?.available === true;
}

/** For pages and reads: without it, notices are what they were. */
export async function areFamilyAnswersAvailable(client: DatabaseClient = db): Promise<boolean> {
  if (!isFamilyAnswersFlagOn()) return false;
  try {
    return (await isFamilyAccessAvailableForPage(client)) && (await isFamilyAnswersStorageAvailable(client));
  } catch {
    return false;
  }
}

export async function assertFamilyAnswers(client: DatabaseClient): Promise<void> {
  if (isFamilyAnswersFlagOn() && (await isFamilyAnswersStorageAvailable(client))) return;
  throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede preguntar ni avisar a todo el club desde aquí.", 503);
}
