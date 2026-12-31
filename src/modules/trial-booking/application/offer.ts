import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { activeLocationsFor, resolveActiveLink } from "@/modules/admissions/application/admission-requests";
import { hours, money } from "@/modules/business-week/domain/words";
import { readTrialRules } from "@/modules/club-rules/application/club-rules";
import type { Leotard } from "@/lib/club-ui/design";
import { sportWords, type ClubSport } from "@/modules/club-rules/domain/rules";
import { daysBetween } from "@/modules/group-season/domain/dates";
import { fullDay } from "@/modules/group-season/domain/words-of-days";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

import type { TrialDay, TrialOffer, TrialOption } from "../domain/booking";

type Executor = Pick<TransactionClient, "execute">;

/** Nobody is sent to a class that begins in a while: the club would not know. */
const NOTICE_HOURS = 12;
/** In the southern summer the next class is two months away. */
const AHEAD_DAYS = 90;
export const SHOWN = 3;
/** Days that a place is kept for a family that said yes, until its record is made. */
export const KEPT_DAYS = 30;

export interface Places {
  groupId: string;
  locationId: string;
  place: string;
  timezone: string;
  today: string;
  capacity: number | null;
  /** Who trains there, and the places kept for whoever has been offered one or has said yes. */
  taken: number;
  waiting: number;
  slots: Array<{ day: number; time: string }>;
  days: Array<{ sessionId: string; date: string; time: string; tries: number }>;
}

/** How many fit in each group, how many are in and its next classes. The caller has the lock of the group when it is going to write. */
export async function readPlaces(executor: Executor, organizationId: string, now: Date, groupIds: readonly string[]): Promise<Map<string, Places>> {
  if (!groupIds.length) return new Map();
  const org = sql`${organizationId}::uuid`;
  const at = sql`${now.toISOString()}::timestamptz`;
  const { rows } = await executor.execute(sql`
    with lesson as (
      -- What fits in a class that two groups share says nothing of how many fit in each.
      select link.group_id, class.id, case when (select count(*) from zaltyko.class_template_groups as shared
        where shared.organization_id = link.organization_id and shared.class_template_id = link.class_template_id) = 1 then class.capacity end as capacity
      from zaltyko.class_template_groups as link
      join zaltyko.class_templates as class on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
      where link.organization_id = ${org} and link.group_id = any(${sqlUuidArray([...groupIds])})
    )
    select academy_group.id::text as "groupId", site.id::text as "locationId", site.name as place, site.timezone,
      (${at} at time zone site.timezone)::date::text as today,
      coalesce(academy_group.capacity, (select min(lesson.capacity) from lesson where lesson.group_id = academy_group.id)) as capacity,
      (select count(*)::int from zaltyko.group_memberships as member
        join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
        where member.organization_id = ${org} and member.group_id = academy_group.id and member.status in ('pending', 'active', 'paused'))
      + (select count(*)::int from zaltyko.trial_bookings as booking
        join zaltyko.admission_requests as request on request.organization_id = booking.organization_id and request.id = booking.request_id
        where booking.organization_id = ${org} and booking.group_id = academy_group.id
          and ((booking.state = 'offered' and booking.offered_until > ${at})
            or (booking.state = 'accepted' and booking.turn_at > ${at} - make_interval(days => ${KEPT_DAYS}::int)
              and not exists (select 1 from zaltyko.group_memberships as hers where hers.organization_id = ${org} and hers.group_id = academy_group.id
                and hers.athlete_id = request.converted_athlete_id and hers.status in ('pending', 'active', 'paused'))))) as taken,
      (select count(*)::int from zaltyko.trial_bookings as booking
        where booking.organization_id = ${org} and booking.group_id = academy_group.id and booking.state = 'waiting') as waiting,
      coalesce((select jsonb_agg(slot order by slot.day, slot.time) from (
        select distinct hour.iso_weekday as day, to_char(hour.starts_at_local, 'HH24:MI') as time
        from zaltyko.class_template_weekdays as hour join lesson on lesson.id = hour.class_template_id and lesson.group_id = academy_group.id
        where hour.organization_id = ${org}
      ) as slot), '[]'::jsonb) as slots,
      coalesce((select jsonb_agg(jsonb_build_object('sessionId', next.id, 'date', to_char(next.local, 'YYYY-MM-DD'), 'time', to_char(next.local, 'HH24:MI'), 'tries', next.tries) order by next.local)
        from (
          select session.id::text as id, session.starts_at at time zone site.timezone as local,
            (select count(*)::int from zaltyko.trial_bookings as booking where booking.organization_id = ${org} and booking.group_id = academy_group.id
              and booking.session_id = session.id and booking.state in ('asked', 'booked')) as tries
          from zaltyko.sessions as session
          where session.organization_id = ${org} and session.location_id = academy_group.location_id and session.status = 'scheduled'
            and session.class_template_id in (select lesson.id from lesson where lesson.group_id = academy_group.id)
            and session.starts_at > ${at} + make_interval(hours => ${NOTICE_HOURS}::int) and session.starts_at < ${at} + make_interval(days => ${AHEAD_DAYS}::int)
          order by session.starts_at limit 12
        ) as next), '[]'::jsonb) as days
    from zaltyko.groups as academy_group
    join zaltyko.locations as site on site.organization_id = academy_group.organization_id and site.id = academy_group.location_id and site.is_active
    where academy_group.organization_id = ${org} and academy_group.status = 'active' and academy_group.id = any(${sqlUuidArray([...groupIds])})
  `);
  return new Map((rows as unknown as Places[]).map((one) => [one.groupId, one]));
}

/** Places that nobody is in, waits for or has been offered. Null when the club has not said how many fit. */
export const placesLeft = ({ capacity, taken, waiting }: Pick<Places, "capacity" | "taken" | "waiting">): number | null => (capacity === null ? null : capacity - taken - waiting);
export const isFull = (places: Pick<Places, "capacity" | "taken" | "waiting">): boolean => (placesLeft(places) ?? 1) <= 0;

export const dayOf = ({ sessionId, date, time }: { sessionId: string; date: string; time: string }, today: string): TrialDay => ({ sessionId, day: fullDay(date), time, away: daysBetween(today, date) });
export const daysFor = (places: Places, most: number): TrialDay[] => places.days.filter(({ tries }) => tries < most).slice(0, SHOWN).map((day) => dayOf(day, places.today));

/** Men train in a singlet, also in a group that only says «artística» in its discipline. */
export const dressed = (look: Leotard, sport: ClubSport | null): Leotard => (sport === "gam" ? { ...look, shape: "singlet" } : look);

/** What the link of a club offers. Null when the link does not work; an empty list when there is nothing to choose, and then the form of always. */
export async function readTrialOffer(token: string, now = new Date()): Promise<TrialOffer | null> {
  const link = await resolveActiveLink(db, token, false);
  if (!link) return null;
  const organizationId = link.organization_id;
  const [sites, rules, looks, club] = await Promise.all([
    activeLocationsFor(db, link),
    readTrialRules(organizationId),
    getAcademyLooks(organizationId),
    db.execute(sql`select default_currency as currency, country_code as country from zaltyko.organizations where id = ${organizationId}::uuid`),
  ]);
  const open = rules.groups.filter(({ on }) => on);
  const places = await readPlaces(db, organizationId, now, open.map(({ id }) => id));
  const here = new Set(sites.map(({ id }) => id));
  const options = open.flatMap((group): TrialOption[] => {
    const at = places.get(group.id);
    const look = looks.get(group.id);
    if (!at || !look || !here.has(at.locationId) || !group.sport || !group.ages) return [];
    const full = isFull(at);
    const days = full ? [] : daysFor(at, group.most);
    // A group without classes in sight cannot be tried, and nobody waits for it.
    if (!full && !days.length && !at.days.length) return [];
    return [{
      id: group.id, name: group.name, look: dressed(look, group.sport), sport: group.sport, ages: group.ages, competes: group.competes, place: sites.length > 1 ? at.place : null,
      hours: at.slots.length ? hours(at) : "", days, full,
    }];
  });
  const today = [...places.values()][0]?.today ?? now.toISOString().slice(0, 10);
  const { currency, country } = club.rows[0] as { currency: string; country: string };
  return { club: link.organization_name, year: Number(today.slice(0, 4)), price: rules.cents ? money(rules.cents, currency) : null, hold: rules.hold, auto: rules.auto, words: sportWords(country), options };
}
