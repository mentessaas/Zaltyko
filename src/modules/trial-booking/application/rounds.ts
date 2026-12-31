import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sendOnce } from "@/lib/email/send-once";
import { getAppUrl } from "@/lib/env";
import { logger } from "@/lib/logger";
import { readTrialRules } from "@/modules/club-rules/application/club-rules";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { bookingMail, type BookingMail } from "../domain/mails";
import { passPlaces, readBooking } from "./bookings";
import { isTrialBookingOffered } from "./storage";

const MOST_GROUPS = 500;
const MOST_MAILS = 200;
/** After so long nobody needs it, and one that cannot go out does not stand before the ones of everybody else. */
const MAIL_DAYS = 2;
/** The reminder goes the day before, from this hour of the club. */
const REMIND_FROM_HOUR = 9;

export const bookingUrl = (key: string) => `${getAppUrl().replace(/\/$/, "")}/prueba/${key}`;

/** Sends what a booking has to say, if there is anything. It never throws: what does not go out now goes with the next round. */
export async function deliverBookingMail(bookingId: string, now = new Date()): Promise<boolean> {
  try {
    return await withoutPersonalData("Escribir a quien reservó una prueba", async () => {
      const { rows } = await db.execute(sql`
        select booking.key, booking.mail, booking.version, request.contact_email as "to"
        from zaltyko.trial_bookings as booking
        join zaltyko.admission_requests as request on request.organization_id = booking.organization_id and request.id = booking.request_id and request.anonymized_at is null
        where booking.id = ${bookingId}::uuid and booking.mail is not null
      `);
      const due = rows[0] as { key: string; mail: BookingMail; version: number; to: string } | undefined;
      if (!due) return false;
      const view = await readBooking(due.key, now);
      if (!view) return false;
      const sent = await sendOnce({
        key: `trial-booking:${bookingId}:${due.mail}:${due.version}`, soon: true, purpose: "transactional", to: due.to, template: `trial-booking-${due.mail}`,
        ...bookingMail(due.mail, view, bookingUrl(due.key)),
      });
      // Only what was sent: meanwhile there may be something else to say.
      if (sent) await db.execute(sql`update zaltyko.trial_bookings set mail = null where id = ${bookingId}::uuid and version = ${due.version} and mail = ${due.mail}`);
      return sent;
    });
  } catch (error) {
    logger.error("trial_booking.mail_failed", undefined, { name: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}

/**
 * What happens without anybody pressing anything: classes that were cancelled, places that go to the next one, the reminder of the day before
 * and the messages that did not go out. Each part is asked again in the next round, so one that fails is only late.
 */
export async function runTrialBookings(now = new Date()): Promise<{ off: boolean; dropped: number; offered: number; reminded: number; sent: number }> {
  const done = { off: false, dropped: 0, offered: 0, reminded: 0, sent: 0 };
  if (!(await isTrialBookingOffered())) return { ...done, off: true };
  const at = sql`${now.toISOString()}::timestamptz`;

  // Somebody would come to a closed door.
  done.dropped = (await db.execute(sql`
    update zaltyko.trial_bookings as booking set state = 'dropped', mail = 'class_off', version = version + 1, updated_at = now()
    where booking.state in ('asked', 'booked') and not exists (select 1 from zaltyko.sessions as session
      where session.organization_id = booking.organization_id and session.id = booking.session_id and (session.status <> 'cancelled' or session.starts_at <= ${at}))
    returning booking.id
  `)).rows.length;

  const groups = (await db.execute(sql`
    select distinct organization_id::text as "organizationId", group_id::text as "groupId" from zaltyko.trial_bookings
    where group_id is not null and (state = 'waiting' or (state = 'offered' and offered_until <= ${at})) order by 1, 2 limit ${MOST_GROUPS}
  `)).rows as Array<{ organizationId: string; groupId: string }>;
  for (const { organizationId, groupId } of groups) {
    try {
      done.offered += await passPlaces(organizationId, groupId, now);
    } catch (error) {
      logger.error("trial_booking.pass_failed", error, { organizationId });
    }
  }

  // Not to whoever booked today for tomorrow: the confirmation has just arrived.
  const tomorrow = (await db.execute(sql`
    select booking.organization_id::text as "organizationId", array_agg(booking.id::text) as ids
    from zaltyko.trial_bookings as booking
    join zaltyko.sessions as session on session.organization_id = booking.organization_id and session.id = booking.session_id
    join zaltyko.locations as site on site.organization_id = session.organization_id and site.id = session.location_id
    where booking.state = 'booked' and booking.reminded_at is null and booking.mail is null and booking.updated_at < ${at} - interval '20 hours'
      and (session.starts_at at time zone site.timezone)::date = (${at} at time zone site.timezone)::date + 1
      and extract(hour from ${at} at time zone site.timezone) >= ${REMIND_FROM_HOUR}
    group by booking.organization_id
  `)).rows as Array<{ organizationId: string; ids: string[] }>;
  for (const { organizationId, ids } of tomorrow) {
    if (!(await readTrialRules(organizationId)).remind) continue;
    done.reminded += (await db.execute(sql`
      update zaltyko.trial_bookings set mail = 'reminder', reminded_at = ${at}, updated_at = ${at}, version = version + 1
      where id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}) and state = 'booked' and mail is null and reminded_at is null returning id
    `)).rows.length;
  }

  const due = (await db.execute(sql`select id::text as id from zaltyko.trial_bookings where mail is not null and updated_at > ${at} - make_interval(days => ${MAIL_DAYS}::int) order by updated_at limit ${MOST_MAILS}`)).rows as Array<{ id: string }>;
  for (const { id } of due) if (await deliverBookingMail(id, now)) done.sent += 1;
  return done;
}
