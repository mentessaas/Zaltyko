import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";

import { DAYS_OFF_LIKE } from "../domain/days-off-reason";

/** A class to come, also one that the club has closed for some days. For `zaltyko.sessions as session`. */
export const isToCome = sql`(session.status = 'scheduled' or (session.status = 'cancelled' and session.cancellation_reason like ${DAYS_OFF_LIKE}))`;

const closedDays = (reason: "session" | "closed") => {
  const text = sql.raw(`${reason}.cancellation_reason`);
  return sql`substring(${text} from 16 for 10)::date and substring(${text} from 29 for 10)::date`;
};

/**
 * After a class changes its day: what lands outside the closed days is given
 * again, and what lands on closed days of its site is off with the rest.
 */
export async function settleDaysOff(tx: TransactionClient, input: { organizationId: string; sessionIds: readonly string[] }): Promise<void> {
  if (!input.sessionIds.length) return;
  const org = sql`${input.organizationId}::uuid`;
  const ids = sql.join(input.sessionIds.map((id) => sql`${id}::uuid`), sql`, `);
  await tx.execute(sql`
    update zaltyko.sessions as session
    set status = 'scheduled', cancellation_reason = null, updated_at = clock_timestamp()
    from zaltyko.locations as location
    where session.organization_id = ${org} and session.id in (${ids})
      and session.status = 'cancelled' and session.cancellation_reason like ${DAYS_OFF_LIKE}
      and location.organization_id = session.organization_id and location.id = session.location_id
      and (session.starts_at at time zone location.timezone)::date not between ${closedDays("session")}
  `);
  await tx.execute(sql`
    update zaltyko.sessions as session
    set status = 'cancelled', cancellation_reason = off.reason, updated_at = clock_timestamp()
    from (
      select moved.id, min(closed.cancellation_reason) as reason
      from zaltyko.sessions as moved
      join zaltyko.locations as location on location.organization_id = moved.organization_id and location.id = moved.location_id
      join zaltyko.sessions as closed on closed.organization_id = moved.organization_id and closed.location_id = moved.location_id
        and closed.status = 'cancelled' and closed.cancellation_reason like ${DAYS_OFF_LIKE} and closed.starts_at > clock_timestamp()
      where moved.organization_id = ${org} and moved.id in (${ids}) and moved.status = 'scheduled'
        and (moved.starts_at at time zone location.timezone)::date between ${closedDays("closed")}
      group by moved.id
    ) as off
    where session.organization_id = ${org} and session.id = off.id
  `);
}
