import { sql, type SQL } from "drizzle-orm";

import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { isToCome } from "@/modules/scheduling/application/days-off-sessions";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

import { isCoachAssignmentStorageAvailable } from "./storage";
import { lockTemplateSessions } from "./transactions";

/**
 * Somebody stops being part of the team: she is no longer named in what is to
 * come. Left there, her classes would look covered, nobody would get their
 * reminders and nothing would say that they have no coach.
 */

export interface FutureClasses {
  classes: Array<{ id: string; name: string }>;
  /** The days to come she is named in. */
  sessions: number;
  /** Of those, the ones nobody else gives. */
  uncovered: number;
}

type Input = { organizationId: string; staffProfileIds: string[] };

const NONE: FutureClasses = { classes: [], sessions: 0, uncovered: 0 };

/** The days to come she is named in, as `session`. */
const upcoming = ({ organizationId, staffProfileIds }: Input): SQL => sql`
  from zaltyko.sessions session
  where session.organization_id = ${organizationId}::uuid
    and session.status = 'scheduled' and session.starts_at > now()
    and exists (
      select 1 from zaltyko.session_staff mine
      where mine.organization_id = session.organization_id and mine.session_id = session.id
        and mine.staff_profile_id = any(${sqlUuidArray(staffProfileIds)})
    )`;

/** What she stops giving. The caller has already checked who is asking. */
export async function getFutureClasses(client: DatabaseClient, input: Input): Promise<FutureClasses> {
  const { organizationId, staffProfileIds } = input;
  if (!staffProfileIds.length || !(await isCoachAssignmentStorageAvailable(client))) return NONE;
  const result = await client.execute(sql`
    with upcoming as (
      select session.class_template_id, not exists (
        select 1 from zaltyko.session_staff other
        where other.organization_id = session.organization_id and other.session_id = session.id
          and other.assignment_role = 'coach' and other.staff_profile_id <> all(${sqlUuidArray(staffProfileIds)})
      ) as uncovered
      ${upcoming(input)}
    )
    select (select count(*)::int from upcoming) as sessions,
      (select count(*)::int from upcoming where uncovered) as uncovered,
      (select coalesce(jsonb_agg(jsonb_build_object('id', class.id, 'name', class.name) order by lower(class.name), class.id), '[]'::jsonb)
        from zaltyko.class_templates class
        where class.organization_id = ${organizationId}::uuid and class.status <> 'archived'
          and (class.id in (select class_template_id from upcoming) or exists (
            select 1 from zaltyko.class_template_staff named
            where named.organization_id = class.organization_id and named.class_template_id = class.id
              and named.staff_profile_id = any(${sqlUuidArray(staffProfileIds)})
          ))) as classes
  `);
  return result.rows[0] as unknown as FutureClasses;
}

/**
 * Takes her off her classes and off every day to come, also the ones where she
 * stands in for somebody. What she already gave, or was cancelled, keeps her
 * name. The caller holds the row of the academy (`lockCommand`), the first lock
 * of the order in transactions.ts, and records who did it.
 */
export async function leaveFutureClasses(
  tx: TransactionClient,
  input: Input
): Promise<FutureClasses & { sessionIds: string[] }> {
  const { organizationId, staffProfileIds } = input;
  if (!staffProfileIds.length || !(await isCoachAssignmentStorageAvailable(tx))) return { ...NONE, sessionIds: [] };
  const profiles = sqlUuidArray(staffProfileIds);

  const templates = await tx.execute(sql`
    select named.class_template_id::text as id from zaltyko.class_template_staff named
    where named.organization_id = ${organizationId}::uuid and named.staff_profile_id = any(${profiles})
    union
    select session.class_template_id::text ${upcoming(input)}
    order by id
  `);
  const templateIds = templates.rows.map((row) => String(row.id));
  if (!templateIds.length) return { ...NONE, sessionIds: [] };
  for (const id of templateIds) await lockTemplateSessions(tx, organizationId, id);
  // Every day to come of those classes: one she is not in can also stop being an exception.
  const locked = await tx.execute(sql`
    select session.id::text from zaltyko.sessions session
    where session.organization_id = ${organizationId}::uuid and session.class_template_id = any(${sqlUuidArray(templateIds)})
      and ${isToCome} and session.starts_at > now()
    order by id for update
  `);
  const days = sqlUuidArray(locked.rows.map((row) => String(row.id)));

  const leaving = await getFutureClasses(tx, input);
  const left = await tx.execute(sql`
    delete from zaltyko.session_staff
    where organization_id = ${organizationId}::uuid and session_id = any(${days}) and staff_profile_id = any(${profiles})
    returning session_id::text as id
  `);
  await tx.execute(sql`
    delete from zaltyko.class_template_staff
    where organization_id = ${organizationId}::uuid and staff_profile_id = any(${profiles})
  `);
  // A day given by exactly the coaches of its class is not a substitution any more.
  await tx.execute(sql`
    delete from zaltyko.session_staff_overrides marker
    using zaltyko.sessions session
    where marker.organization_id = ${organizationId}::uuid and marker.session_id = any(${days})
      and session.organization_id = marker.organization_id and session.id = marker.session_id
      and array(
        select assignment.staff_profile_id from zaltyko.session_staff assignment
        where assignment.organization_id = marker.organization_id and assignment.session_id = marker.session_id
          and assignment.assignment_role = 'coach' order by 1
      ) = array(
        select named.staff_profile_id from zaltyko.class_template_staff named
        where named.organization_id = marker.organization_id and named.class_template_id = session.class_template_id order by 1
      )
  `);
  return { ...leaving, sessionIds: left.rows.map((row) => String(row.id)) };
}
