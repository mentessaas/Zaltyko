import { type SQL, sql } from "drizzle-orm";

/**
 * True unless she was paused that day, for who is active again: a past class does not ask for whoever was away.
 * `enrollment` is the alias of `zaltyko.enrollments` in the query, never something that somebody types.
 */
export const notPausedOn = (enrollment: string, day: SQL): SQL => {
  const it = sql.raw(enrollment);
  return sql`not exists (
    select 1 from zaltyko.enrollment_pauses as pause
    where pause.organization_id = ${it}.organization_id and pause.enrollment_id = ${it}.id
      and pause.starts_on <= ${day} and pause.ends_on > ${day}
  )`;
};
