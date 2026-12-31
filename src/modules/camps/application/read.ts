import { sql, type SQL } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";
import { money } from "@/modules/business-week/domain/words";
import { sportWords } from "@/modules/club-rules/domain/rules";
import { dayNumber, fullDay, spanText, weekdayOf } from "@/modules/group-season/domain/words-of-days";
import { localDate } from "@/modules/habitual-use/domain/local-time";

import type { Camp, ClubSignup, PublicCamp } from "../domain/camp";
import { campDays } from "../domain/proposal";

export type Executor = Pick<TransactionClient, "execute">;

/** What is left of somebody whose data is erased: that there was one. */
export const NOBODY = sql`given_name = null, birth_year = null, contact_name = null, contact_email = null, contact_phone = null, mail = null, version = version + 1, updated_at = now()`;
/** An email that was refused gives its key back to be tried again, so the log is also looked for by what it says of itself. */
export async function forgetMails(executor: Executor, signupIds: readonly string[]): Promise<void> {
  for (const id of signupIds) await executor.execute(sql`delete from public.email_logs where starts_with(idempotency_key, ${`email:camp:${id}:`}) or starts_with(metadata ->> 'dedupeKey', ${`camp:${id}:`})`);
}

/** The clock of the club: the one of its first site. */
export const clockOf = (organization: SQL) => sql`coalesce((select site.timezone from zaltyko.locations as site where site.organization_id = ${organization} order by site.is_active desc, site.created_at, site.id limit 1), 'Europe/Madrid')`;

export const CAMP_COLUMNS = sql`camp.id::text as id, camp.sport, camp.name, camp.place, camp.starts_on::text as "startsOn", camp.ends_on::text as "endsOn",
  to_char(camp.opens_at_local, 'HH24:MI') as "opensAt", to_char(camp.closes_at_local, 'HH24:MI') as "closesAt", camp.decide_on::text as "decideOn", camp.price_cents as "priceCents", camp.cost_cents as "costCents",
  camp.currency, camp.places, camp.minimum, camp.age_from as "ageFrom", camp.age_to as "ageTo", camp.bring, camp.outsiders, camp.shows_plan as "showsPlan", camp.day, camp.week, camp.status, camp.token, camp.version`;

export interface CampRow extends Camp {
  organizationId: string;
  club: string;
  country: string;
  timezone: string;
  inside: number;
  waiting: number;
}
/** A camp of a club that is open, with how many are in. `where` says which one. */
export async function readCampRow(executor: Executor, where: SQL): Promise<CampRow | null> {
  const { rows } = await executor.execute(sql`
    select ${CAMP_COLUMNS}, camp.organization_id::text as "organizationId", club.name as club, club.country_code as country, ${clockOf(sql`camp.organization_id`)} as timezone,
      (select count(*)::int from zaltyko.camp_signups as one where one.organization_id = camp.organization_id and one.camp_id = camp.id and one.state = 'in') as inside,
      (select count(*)::int from zaltyko.camp_signups as one where one.organization_id = camp.organization_id and one.camp_id = camp.id and one.state = 'waiting') as waiting
    from zaltyko.camps as camp
    join zaltyko.organizations as club on club.id = camp.organization_id and club.status::text in ('trial', 'active')
    where ${where}
  `);
  return (rows[0] as unknown as CampRow | undefined) ?? null;
}
export async function readSignups(executor: Executor, organizationId: string, campId: string): Promise<ClubSignup[]> {
  const { rows } = await executor.execute(sql`
    select id::text as id, state, given_name as name, birth_year as "birthYear", contact_name as contact, contact_email as email, contact_phone as phone, ours, paid_on::text as "paidOn"
    from zaltyko.camp_signups where organization_id = ${organizationId}::uuid and camp_id = ${campId}::uuid
    order by array_position(array['in', 'waiting', 'out', 'sent'], state), turn_at, id limit 1000
  `);
  return rows as unknown as ClubSignup[];
}

export const todayOf = (row: Pick<CampRow, "timezone">, now: Date) => localDate(now, row.timezone);
/** Nobody signs up once it has begun. */
export const isClosed = (row: Pick<CampRow, "timezone" | "status" | "startsOn">, now: Date) => row.status === "cancelled" || todayOf(row, now) >= row.startsOn;

/** What leaves for a public page: never what it costs the club, nor how many or who goes. */
export function publicCamp(row: CampRow, now: Date): PublicCamp {
  const days = campDays(row.startsOn, row.endsOn);
  return {
    token: row.token, club: row.club, sport: row.sport, sportName: sportWords(row.country)[row.sport], name: row.name,
    when: row.startsOn === row.endsOn ? `El ${fullDay(row.startsOn)}` : spanText(row.startsOn, row.endsOn),
    hours: `de ${row.opensAt.replace(/^0/, "")} a ${row.closesAt.replace(/^0/, "")}`,
    place: row.place, price: row.priceCents ? money(row.priceCents, row.currency) : null, ages: [row.ageFrom, row.ageTo], year: Number(row.startsOn.slice(0, 4)),
    bring: row.bring, outsiders: row.outsiders,
    day: row.showsPlan ? row.day : [],
    week: row.showsPlan ? days.flatMap((day, index) => (row.week[index] ? [{ day: `${weekdayOf(day)} ${dayNumber(day)}`, what: row.week[index]! }] : [])) : [],
    minimum: row.minimum, decide: fullDay(row.decideOn), status: row.status, full: row.inside >= row.places || row.waiting > 0, closed: isClosed(row, now),
  };
}
