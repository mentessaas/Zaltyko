import { sql } from "drizzle-orm";

import { db } from "@/db";
import { rows } from "@/modules/coach-account/application/coach-account";

import { NAMES_DAYS } from "../domain/club-event";
import { eraseOldSaves } from "./follow";
import { eraseOldOpenEvents } from "./open";

/**
 * The daily run: thirty days after an event, or once it is cancelled, the names go away. It looks at the tables and not at
 * the switch: turning the events off does not keep the names of anybody. Only «there are no events here» is a quiet nothing: tables that are
 * not the expected ones make it fail out loud.
 */
export async function eraseEventNames(): Promise<{ events: number; entries: number }> {
  const [{ installed }] = await rows<{ installed: boolean }>(db, sql`select to_regclass('zaltyko.club_events') is not null as installed`);
  if (!installed) return { events: 0, entries: 0 };
  const done = await db.transaction(async (tx) => {
    const due = await rows<{ id: string }>(
      tx,
      sql`select id::text from zaltyko.club_events where names_erased_at is null
        and (status='cancelled' or (clock_timestamp() at time zone time_zone)::date > ends_on + ${sql.raw(String(NAMES_DAYS))})
        order by ends_on, id limit 200 for update skip locked`
    );
    if (!due.length) return { events: 0, entries: 0 };
    const ids = sql.join(due.map(({ id }) => sql`${id}::uuid`), sql`,`);
    const emptied = await rows(
      tx,
      sql`update zaltyko.club_event_entries set given_name=null, family_name=null, birth_year=null, coach_name=null, athlete_id=null, team=null,
          revision=revision+1, updated_at=clock_timestamp()
        where event_id in (${ids}) and (given_name is not null or team is not null) returning 1`
    );
    await rows(tx, sql`delete from zaltyko.club_event_scores where event_id in (${ids})`);
    await rows(tx, sql`update zaltyko.club_event_clubs set judge=null where event_id in (${ids}) and judge is not null`);
    await rows(tx, sql`update zaltyko.club_events set names_erased_at=clock_timestamp(), link_token=null where id in (${ids})`);
    return { events: due.length, entries: emptied.length };
  });
  // After the names, which matter more.
  await eraseOldSaves();
  await eraseOldOpenEvents();
  return done;
}
