import { sql, type SQL } from "drizzle-orm";

/**
 * Was the list of a class taken? A family can give notice before it
 * (docs/producto/hoy-no-va.md), and that mark has no member of the club. It is
 * not a list, unless everybody gave notice: then there is nobody left to mark.
 *
 * These two are the only places that know. A read that only asks whether there
 * is any mark would take one family's notice for the whole list.
 */

/** In SQL, for a session: somebody of the club marked it. `session` is its alias. */
export const markedByClub = (session: string): SQL =>
  sql`exists (select 1 from zaltyko.attendance_records club_mark
    where club_mark.organization_id = ${sql.raw(session)}.organization_id and club_mark.session_id = ${sql.raw(session)}.id
      and club_mark.recorded_by_member_id is not null)`;

/** In SQL: by the club, or because everybody expected gave notice. */
export const listTaken = (session: string, expected: SQL): SQL =>
  sql`(${markedByClub(session)} or (select count(*) from zaltyko.attendance_records any_mark
    where any_mark.organization_id = ${sql.raw(session)}.organization_id and any_mark.session_id = ${sql.raw(session)}.id) >= greatest(${expected}, 1))`;
