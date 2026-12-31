import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getAppUrl } from "@/lib/env";
import { isAdmissionStorageAvailable } from "@/modules/admissions/application/admission-storage";
import { trialRequestShareUrl } from "@/modules/admissions/domain/trial-request";
import { readRulesFor } from "@/modules/club-rules/application/club-rules";
import { getGroupsByCoach } from "@/modules/coach-assignment/application/coach-assignment-service";
import { readWrittenPhone } from "@/modules/families/domain/guardian-contact-normalization";
import { isSeasonOffered } from "@/modules/group-season/application/season-service";
import { localDate, safeTimezone } from "@/modules/habitual-use/domain/local-time";
import { displayName, inSites, type DirectoryAccess } from "@/modules/owner-directory/application/access";
import { canSetGroupFees } from "@/modules/owner-directory/application/group-fees";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { pendingFeesByFamily } from "@/modules/owner-directory/application/pending-fees";
import { getOwnerAttentionItems } from "@/modules/owner-dashboard/application/attention-items";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { readPlaces } from "@/modules/trial-booking/application/offer";
import { isTrialBookingOffered } from "@/modules/trial-booking/application/storage";

import type { ClubFacts, Day, WeekDebt, WeekGroup, WeekGymnast, WeekRequest } from "../domain/facts";
import { readMarks } from "./marks";

/** So many classes back are enough to see who has stopped coming. */
const DAYS_OF_LISTS = 70;
/** Without a season that says it, its name does. Nobody who asks for a trial starts in one of these. */
const COMPETES = /compet|\bbase\s*\d|v[ií]a\s+ol|federad|absolut/i;
/** What somebody is called, whole and without surnames. */
const called = (alias: string) => sql.raw(`coalesce(nullif(btrim(${alias}.preferred_name), ''), ${alias}.given_name)`);

type Row = Record<string, unknown>;
const rowsOf = <T>(result: { rows: Row[] }) => result.rows as unknown as T[];

/**
 * Everything the advice is worked out from, of the whole club. `scope` is the one the page or the task already checked, of an owner or
 * an administrator with every site: here there are names, birth dates, telephones and money, and none of it leaves the server as it is.
 * Fees, lists and requests are read with the same rules as in their own screens, so that no two of them say different things.
 */
export async function readClubFacts(scope: OwnerScope, now: Date): Promise<ClubFacts> {
  const organizationId = scope.organization.id;
  const org = sql`${organizationId}::uuid`;
  const zone = safeTimezone(scope.locations[0]?.timezone);
  const today = localDate(now, zone);
  const at = now.toISOString();
  const currency = scope.organization.defaultCurrency;
  const access: DirectoryAccess = { organizationId, locationIds: scope.locations.map(({ id }) => id), wholeAcademy: true, isCoach: false, canSeeFamily: true, canSeeMoney: true };
  const everySite: OwnerScope = { ...scope, selectedLocationId: null, canViewOrganizationAggregate: true };

  const [withFees, withRequests, withSeasons, withBookings] = await Promise.all([canSetGroupFees(), isAdmissionStorageAvailable(db), isSeasonOffered(), isTrialBookingOffered()]);
  const [club, looks, groupRows, gymnastRows, listRows, requestRows, coachGroups, coachNames, payers, fees, attention, marks] = await Promise.all([
    db.execute(sql`
      select academy.country_code as country,
        (select ${called("person")} from zaltyko.staff_profiles as staff
          join zaltyko.people as person on person.organization_id = staff.organization_id and person.id = staff.person_id
          where staff.organization_id = academy.id and staff.member_id = ${scope.member.id}::uuid limit 1) as director,
        exists (select 1 from zaltyko.sessions as session where session.organization_id = academy.id and session.status <> 'cancelled'
          and session.starts_at >= ${at}::timestamptz - interval '12 hours' and session.starts_at < ${at}::timestamptz + interval '7 days') as open
      from zaltyko.organizations as academy where academy.id = ${org}
    `),
    getAcademyLooks(organizationId),
    db.execute(sql`
      with lesson as (
        -- What fits in a class that two groups share says nothing of how many fit in each.
        select link.group_id, class.id, case when (select count(*) from zaltyko.class_template_groups as shared
          where shared.organization_id = link.organization_id and shared.class_template_id = link.class_template_id) = 1 then class.capacity end as capacity
        from zaltyko.class_template_groups as link
        join zaltyko.class_templates as class
          on class.organization_id = link.organization_id and class.id = link.class_template_id and class.status = 'active'
         and class.effective_from <= ${today}::date and (class.effective_to is null or class.effective_to >= ${today}::date)
        where link.organization_id = ${org}
      )
      select academy_group.id::text as id, academy_group.name,
        coalesce(academy_group.capacity, (select min(lesson.capacity) from lesson where lesson.group_id = academy_group.id)) as capacity,
        (select count(*)::int from zaltyko.group_memberships as member
          join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
          where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
            and member.status in ('pending', 'active', 'paused')) as taken,
        ${withFees
          ? sql`(select plan.amount_cents::float8 from zaltyko.price_plans as plan where plan.organization_id = academy_group.organization_id
              and plan.id = academy_group.monthly_price_plan_id and plan.is_active and plan.cadence = 'monthly' and plan.amount_cents > 0 and plan.currency = ${currency})`
          : sql`null::float8`} as fee,
        coalesce((select jsonb_agg(slot order by slot.day, slot.time) from (
          select distinct hour.iso_weekday as day, to_char(hour.starts_at_local, 'HH24:MI') as time
          from zaltyko.class_template_weekdays as hour join lesson on lesson.id = hour.class_template_id and lesson.group_id = academy_group.id
          where hour.organization_id = ${org}
        ) as slot), '[]'::jsonb) as slots,
        (select jsonb_build_object('day', to_char(local.starts_at, 'YYYY-MM-DD'), 'time', to_char(local.starts_at, 'HH24:MI')) from (
          select session.starts_at at time zone site.timezone as starts_at from zaltyko.sessions as session
          join zaltyko.locations as site on site.organization_id = session.organization_id and site.id = session.location_id
          where session.organization_id = ${org} and session.status <> 'cancelled' and session.starts_at > ${at}::timestamptz
            and session.starts_at < ${at}::timestamptz + interval '21 days'
            and session.class_template_id in (select lesson.id from lesson where lesson.group_id = academy_group.id)
            and (session.starts_at at time zone site.timezone)::date > ${today}::date
          order by session.starts_at limit 1
        ) as local) as next,
        ${withSeasons
          ? sql`coalesce((select season.answers->>'who' not in ('peques', 'iniciacion') from zaltyko.group_seasons as season
              where season.organization_id = academy_group.organization_id and season.group_id = academy_group.id), false)`
          : sql`false`} as competes
      from zaltyko.groups as academy_group
      where academy_group.organization_id = ${org} and academy_group.status = 'active'
      order by lower(academy_group.name), academy_group.id limit 300
    `),
    db.execute(sql`
      with stay as (
        select member.athlete_id, min(member.starts_on) as first_day,
          max(member.ends_on) filter (where member.status = 'ended') as last_day,
          bool_or(member.status <> 'ended') as open, bool_and(member.status = 'paused') filter (where member.status <> 'ended') as paused,
          (array_agg(member.group_id order by member.status = 'ended', member.status = 'active' desc, coalesce(member.ends_on, member.starts_on) desc, member.id))[1] as group_id
        from zaltyko.group_memberships as member where member.organization_id = ${org} group by member.athlete_id
      ), place as (
        select enrollment.athlete_id, min(enrollment.starts_on) as first_day, max(enrollment.ends_on) as last_day,
          bool_or(enrollment.status in ('pending', 'active', 'paused')) as open,
          bool_and(enrollment.status = 'paused') filter (where enrollment.status in ('pending', 'active', 'paused')) as paused
        from zaltyko.enrollments as enrollment
        -- Whoever only came to try a class has not joined, and has not left either.
        where enrollment.organization_id = ${org} and enrollment.status <> 'trial'
          and not exists (select 1 from zaltyko.trials as trial where trial.organization_id = enrollment.organization_id and trial.trial_enrollment_id = enrollment.id)
        group by enrollment.athlete_id
      ), gymnast as (
        select athlete.id, athlete.person_id, stay.group_id, coalesce(stay.paused, false) or coalesce(place.paused, false) as paused,
          coalesce(least(stay.first_day, place.first_day), athlete.created_at::date) as from_day,
          case when athlete.is_active and (coalesce(stay.open, false) or coalesce(place.open, false) or (stay.athlete_id is null and place.athlete_id is null)) then null
            else coalesce(greatest(stay.last_day, place.last_day), athlete.updated_at::date) end as to_day
        from zaltyko.athletes as athlete
        left join stay on stay.athlete_id = athlete.id
        left join place on place.athlete_id = athlete.id
        where athlete.organization_id = ${org} and (stay.athlete_id is not null or place.athlete_id is not null
          or not exists (select 1 from zaltyko.enrollments as any_place where any_place.organization_id = athlete.organization_id and any_place.athlete_id = athlete.id))
      )
      select gymnast.id::text as id, ${called("person")} as name, person.date_of_birth::text as born, gymnast.paused, gymnast.group_id::text as "group",
        gymnast.from_day::text as "from", gymnast.to_day::text as "to", adult.family_id::text as family, adult.name as guardian, adult.phone
      from gymnast
      join zaltyko.people as person on person.organization_id = ${org} and person.id = gymnast.person_id
      left join lateral (
        select relative.family_id, link.name, link.phone from zaltyko.family_members as relative
        left join lateral (
          select ${called("someone")} as name,
            (select contact.value from zaltyko.guardian_contacts as contact
              where contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id and contact.kind = 'phone'
              order by contact.is_primary desc, contact.created_at limit 1) as phone
          from zaltyko.family_guardians as bond
          join zaltyko.guardians as guardian on guardian.organization_id = bond.organization_id and guardian.id = bond.guardian_id and guardian.is_active
          join zaltyko.people as someone on someone.organization_id = guardian.organization_id and someone.id = guardian.person_id
          where bond.organization_id = relative.organization_id and bond.family_id = relative.family_id and bond.is_active
          order by bond.created_at, bond.id limit 1
        ) as link on true
        where relative.organization_id = ${org} and relative.athlete_id = gymnast.id and (relative.ends_on is null or relative.ends_on >= ${today}::date)
        order by relative.starts_on, relative.id limit 1
      ) as adult on true
      where gymnast.to_day is null or gymnast.to_day >= ${today}::date - 400
      order by gymnast.id limit 5000
    `),
    db.execute(sql`
      select record.athlete_id::text as id,
        jsonb_agg(jsonb_build_object('day', (session.starts_at at time zone site.timezone)::date::text,
          'here', record.status in ('present', 'late'), 'excused', record.status = 'excused') order by session.starts_at) as seen
      from zaltyko.attendance_records as record
      join zaltyko.sessions as session on session.organization_id = record.organization_id and session.id = record.session_id
        and session.status <> 'cancelled' and session.starts_at <= ${at}::timestamptz
        and session.starts_at > ${at}::timestamptz - make_interval(days => ${DAYS_OF_LISTS}::int)
      join zaltyko.locations as site on site.organization_id = session.organization_id and site.id = session.location_id
      where record.organization_id = ${org} group by record.athlete_id
    `),
    withRequests
      ? db.execute(sql`
          select request.id::text as id, split_part(btrim(request.contact_name), ' ', 1) as asks, request.contact_phone as phone, request.contact_email as email,
            btrim(request.athlete_given_name) as gymnast, request.athlete_birth_year as year, (request.created_at at time zone ${zone})::date::text as "on",
            case when ${withBookings ? sql`booking.starts_at is not null` : sql`false`} then ${withBookings ? sql`(booking.starts_at at time zone ${zone})::date::text` : sql`null`}
              when request.status = 'new' then null else (coalesce(request.handled_at, request.updated_at) at time zone ${zone})::date::text end as answered
          from zaltyko.admission_requests as request
          ${withBookings
            ? sql`left join lateral (select one.state, session.starts_at from zaltyko.trial_bookings as one
                left join zaltyko.sessions as session on session.organization_id = one.organization_id and session.id = one.session_id and one.state = 'booked'
                where one.organization_id = request.organization_id and one.request_id = request.id) as booking on true`
            : sql``}
          where request.organization_id = ${org} and request.status in ('new', 'contacted') and request.anonymized_at is null
            -- What a family booked goes by itself until its class is over: then somebody has to ask how it was.
            ${withBookings ? sql`and (booking.state is null or booking.state = 'talk' or (booking.state = 'sent' and request.created_at < ${at}::timestamptz - interval '1 day') or (booking.state = 'booked' and booking.starts_at < ${at}::timestamptz))` : sql``}
          order by request.created_at limit 100
        `)
      : null,
    getGroupsByCoach({ organizationId, locationIds: access.locationIds }),
    db.execute(sql`
      select staff.id::text as id, ${called("person")} as name from zaltyko.staff_profiles as staff
      join zaltyko.people as person on person.organization_id = staff.organization_id and person.id = staff.person_id
      where staff.organization_id = ${org} and staff.is_active
    `),
    // Who pays is not always the adult who was written down first: the telephone has to be of the same person as the name.
    db.execute(sql`
      select distinct on (payer.family_id, name) payer.family_id::text as family, ${displayName(sql.raw("person"))} as name, ${called("person")} as called,
        (select contact.value from zaltyko.guardian_contacts as contact
          where contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id and contact.kind = 'phone'
          order by contact.is_primary desc, contact.created_at limit 1) as phone
      from zaltyko.family_payers as payer
      join zaltyko.guardians as guardian on guardian.organization_id = payer.organization_id and guardian.id = payer.guardian_id
      join zaltyko.people as person on person.organization_id = guardian.organization_id and person.id = guardian.person_id
      where payer.organization_id = ${org} order by payer.family_id, name, payer.id
    `),
    pendingFeesByFamily(access, { page: 1, pageSize: 300 }),
    getOwnerAttentionItems({ scope: everySite, includeFinancials: false }),
    readMarks(organizationId, now, zone),
  ]);
  const link = withRequests
    ? rowsOf<{ token: string }>(await db.execute(sql`
        select token from zaltyko.admission_links as link where link.organization_id = ${org} and link.enabled and link.revoked_at is null
          and ${inSites(access, sql`link.location_id`)}
        order by link.location_id is null desc, link.created_at limit 1`))[0]?.token
    : undefined;

  const academy = rowsOf<{ country: string; director: string | null; open: boolean }>(club)[0]!;
  const { course, off, sports } = await readRulesFor(organizationId, academy.country);
  const nameOfCoach = new Map(rowsOf<{ id: string; name: string }>(coachNames).map(({ id, name }) => [id, name]));
  const coachesOf = (id: string) => [...coachGroups].flatMap(([staff, ids]) => (ids.includes(id) && nameOfCoach.has(staff) ? [nameOfCoach.get(staff)!] : [])).sort();
  const seen = new Map(rowsOf<{ id: string; seen: WeekGymnast["seen"] }>(listRows).map((row) => [row.id, row.seen]));
  const gymnasts = rowsOf<Omit<WeekGymnast, "seen">>(gymnastRows).map((row) => ({ ...row, seen: seen.get(row.id) ?? [] }));
  const groupList = rowsOf<Omit<WeekGroup, "look" | "coaches" | "sport" | "kept">>(groupRows);
  // What the line of trial-booking has is not free: whoever is told of it here would go before the families that wait.
  const places = withBookings ? await readPlaces(db, organizationId, now, groupList.map(({ id }) => id)) : null;
  const keptIn = ({ id, taken }: { id: string; taken: number }) => {
    const place = places?.get(id);
    return place ? Math.max(0, place.taken + place.waiting - taken) : 0;
  };
  const groups = groupList.flatMap((group): WeekGroup[] => {
    const look = looks.get(group.id);
    return look ? [{ ...group, kept: keptIn(group), look, coaches: coachesOf(group.id), competes: group.competes || COMPETES.test(group.name), sport: sports.get(group.id) ?? null }] : [];
  });
  const payerOf = new Map(rowsOf<{ family: string; name: string; called: string; phone: string | null }>(payers).map((one) => [`${one.family} ${one.name}`, one]));
  const nameOf = new Map(gymnasts.map(({ id, name }) => [id, name]));
  const debts = fees.items.flatMap((family): WeekDebt[] => {
    const late = family.charges.filter(({ overdue }) => overdue);
    if (family.currency !== currency || !late.length) return [];
    const local = (value: string): Day => localDate(new Date(value), zone);
    const payer = payerOf.get(`${family.familyId} ${family.payerName}`);
    const things = [...new Set(late.flatMap(({ name }) => name ?? []))];
    return [{
      family: family.familyId, payer: payer?.called ?? family.payerName, phone: payer?.phone ?? null,
      gymnasts: [...new Set(late.flatMap(({ athleteId, athleteName }) => (athleteId && nameOf.get(athleteId)) || athleteName || []))], cents: Number(family.overdueCents),
      since: late.map(({ dueAt }) => local(dueAt)).sort()[0]!, months: late.flatMap(({ name, servicePeriodStart }) => (name ? [] : [servicePeriodStart.slice(0, 7)])).sort(),
      ...(things.length ? { things } : {}),
      group: late.flatMap(({ groupIds }) => groupIds)[0] ?? null,
    }];
  });
  const { count, latest } = attention.unrecordedSessions;
  return {
    today, club: scope.organization.name, director: academy.director, country: academy.country, course, off, currency, open: academy.open,
    groups, gymnasts, // As the family wrote it, «655 44 33 22», WhatsApp does not open: with the prefix of the country of the club, it does.
    requests: requestRows ? rowsOf<WeekRequest>(requestRows).map((one) => ({ ...one, phone: one.phone ? (readWrittenPhone(one.phone, academy.country) ?? one.phone) : one.phone })) : null,
    link: link ? trialRequestShareUrl(getAppUrl(), link) : null,
    debts, lists: { count, id: latest?.id ?? null, name: latest?.className ?? null }, marks,
  };
}
