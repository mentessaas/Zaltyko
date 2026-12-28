import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";

import { proposedName, sameThing, seasonStart } from "../domain/extra-charge";

type Executor = Pick<TransactionClient, "execute">;
const KIND = "enrolment";

/** Clubs renew before the summer: what is first charged in June is already of the season to come. */
export const enrolmentSince = (today: string): string => `${seasonStart(today)}-06-01`;

export interface Enrolment {
  name: string;
  cents: number;
  /** When it was first charged. Null when the one of this season has not been yet. */
  firstAt: string | null;
}

/**
 * The enrolment of the season that runs, as the club calls it, and its last price for whoever was new. What was first charged in June
 * or July is already of the season to come: clubs renew before the summer. Null for a club that has never charged one.
 */
export async function readEnrolment(executor: Executor, organizationId: string, today: string): Promise<Enrolment | null> {
  const result = await executor.execute(sql`
    with one as (
      select lower(extra.name) as key, extra.name, extra.created_at, line.unit_amount_cents as cents, max(extra.created_at) over (partition by lower(extra.name)) as last_at
      from zaltyko.extra_charges as extra
      join zaltyko.invoice_lines as line on line.organization_id = extra.organization_id and line.id = extra.invoice_line_id
      where extra.organization_id = ${organizationId}::uuid and extra.kind = ${KIND}
    )
    -- A big club is written in parts a few seconds apart, and whoever was already here may pay less: the highest of the last hour.
    select (array_agg(name order by created_at desc))[1] as name, max(cents) filter (where created_at > last_at - interval '1 hour')::float8 as cents,
      min(created_at)::text as "firstAt", min(created_at) >= ${enrolmentSince(today)}::date as "thisSeason"
    from one group by key order by max(created_at) desc, key limit 50
  `);
  const all = result.rows as unknown as Array<Enrolment & { firstAt: string; thisSeason: boolean }>;
  if (!all[0]) return null;
  const name = proposedName(KIND, today);
  const now = all.find(({ thisSeason }) => thisSeason) ?? all.find((one) => sameThing(one.name, name));
  return now ? { name: now.name, cents: now.cents, firstAt: now.firstAt } : { name, cents: all[0].cents, firstAt: null };
}
