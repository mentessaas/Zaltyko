/** What each group agreed. Small on purpose: the fees of the month read it, and they should not bring the rest with them. */
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { isExtraChargesOffered } from "@/modules/extra-charges/application/extra-charge-storage";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

import { isSeasonFeesEnabled } from "../config";
import { seasonFeeSchema, standsFor, type SeasonFee } from "../domain/season-fee";

type Executor = Pick<TransactionClient, "execute">;

/**
 * What each group agreed lives in the audit log, one line for each change, and the last one counts, as the rules of the club: who changed
 * the price and when is kept, and it needs no table. The charges themselves are in the ledger.
 */
export const CHANGED = "group_season_fee.changed";
export const TARGET = "group_season_fee";

export const isSeasonFeesOffered = async (): Promise<boolean> => isSeasonFeesEnabled() && (await isExtraChargesOffered());

export interface KeptSeasonFee {
  /** The line it was read from: two people cannot change it at once without knowing. */
  seen: string;
  /** Null: it went back to paying by the month. */
  fee: SeasonFee | null;
}

/** The last word of each group. */
export async function readSeasonFees(executor: Executor, organizationId: string): Promise<Map<string, KeptSeasonFee>> {
  const { rows } = await executor.execute(sql`
    select distinct on (target_id) id::text as id, target_id::text as "groupId", metadata from zaltyko.audit_log
    where organization_id = ${organizationId}::uuid and target_type = ${TARGET} and action = ${CHANGED}
    order by target_id, created_at desc, id desc
  `);
  return new Map((rows as Array<{ id: string; groupId: string; metadata: { fee?: unknown } | null }>).map(({ id, groupId, metadata }) => {
    const read = seasonFeeSchema.nullable().safeParse(metadata?.fee ?? null);
    if (!read.success) logger.error("season_fees.unreadable", undefined, { organizationId, groupId });
    return [groupId, { seen: id, fee: read.success ? read.data : null }];
  }));
}

/** For the fees of the month: without the classes of a group that pays its course in instalments, for who is in that group. */
export async function withoutSeasonPayers<Row extends { athleteId: string; classTemplateId: string }>(tx: Executor, organizationId: string, period: string, rows: Row[]): Promise<Row[]> {
  if (!rows.length || !(await isSeasonFeesOffered())) return rows;
  const groups = [...(await readSeasonFees(tx, organizationId))].flatMap(([groupId, { fee }]) => (fee && standsFor(fee, period) ? [groupId] : []));
  if (!groups.length) return rows;
  const { rows: found } = await tx.execute(sql`
    select member.athlete_id::text as "athleteId", link.class_template_id::text as "classTemplateId"
    from zaltyko.group_memberships as member
    join zaltyko.class_template_groups as link on link.organization_id = member.organization_id and link.group_id = member.group_id
    where member.organization_id = ${organizationId}::uuid and member.group_id = any(${sqlUuidArray(groups)}) and member.status in ('pending', 'active', 'paused')
  `);
  const covered = new Set((found as Array<{ athleteId: string; classTemplateId: string }>).map((one) => `${one.athleteId} ${one.classTemplateId}`));
  return rows.filter(({ athleteId, classTemplateId }) => !covered.has(`${athleteId} ${classTemplateId}`));
}
