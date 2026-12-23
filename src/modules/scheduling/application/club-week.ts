import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard } from "@/lib/club-ui/design";
import { logger } from "@/lib/logger";
import { getEligibleCoachesBySite } from "@/modules/coach-assignment/application/coach-assignment-service";
import type { CoachRef } from "@/modules/coach-assignment/domain/coach-assignment";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";
import { type CalendarRange, isoWeekday, localDateOf, localTimeOf } from "@/modules/scheduling/domain/calendar";

import { getOwnerCalendar } from "./calendar-sessions";
import { SLOT_CHANGED } from "./class-slot-service";

export interface WeekClass {
  id: string;
  classTemplateId: string;
  /** The group when the class has exactly one; otherwise the class. */
  name: string;
  look: Leotard;
  cancelled: boolean;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationId: string;
  locationName: string;
  /** Null when it is not known; empty when nobody is named. */
  coachNames: string[] | null;
  gymnasts: number;
  /** Marks already recorded. */
  recorded: number;
  /** Days a week this class has: the only one cannot be taken away. */
  slots: number;
  /** It is at the day and hours of every week; otherwise only this day can change. */
  weekly: boolean;
}

export interface WeekGroup {
  groupId: string;
  name: string;
  locationId: string;
  capacity: number | null;
  memberCount: number;
  look: Leotard;
}

/** The classes of a week the member may see. A coach sees only her own, as in the calendar. */
export async function getClubWeek(
  scope: OwnerScope,
  range: CalendarRange,
  locationId: string | null
): Promise<WeekClass[]> {
  const [calendar, looks] = await Promise.all([
    getOwnerCalendar({ scope, ...range, locationId }),
    getAcademyLooks(scope.organization.id),
  ]);
  if (calendar.sessions.length === 0) return [];
  const org = sql`${scope.organization.id}::uuid`;
  const [moved, slots] = await Promise.all([
    db.execute(sql`
      select id::text from zaltyko.sessions
      where organization_id = ${org} and status = 'cancelled' and cancellation_reason = ${SLOT_CHANGED}
        and id = any(${sqlUuidArray(calendar.sessions.map(({ id }) => id))})
    `),
    db.execute(sql`
      select slot.class_template_id::text as id,
             jsonb_agg(concat_ws(' ', slot.iso_weekday, to_char(slot.starts_at_local, 'HH24:MI'), to_char(slot.ends_at_local, 'HH24:MI'))) as slots
      from zaltyko.class_template_weekdays as slot
      -- A closed class keeps its days in the past and has no more weeks to change.
      join zaltyko.class_templates as class
        on class.organization_id = slot.organization_id and class.id = slot.class_template_id
       and (class.effective_to is null or class.effective_to > current_date)
      where slot.organization_id = ${org}
        and slot.class_template_id = any(${sqlUuidArray([...new Set(calendar.sessions.map((item) => item.classTemplateId))])})
      group by slot.class_template_id
    `),
  ]);
  // The empty place a class left when its hour changed is not a cancelled class.
  const gone = new Set((moved.rows as Array<{ id: string }>).map(({ id }) => id));
  const perWeek = new Map((slots.rows as Array<{ id: string; slots: string[] }>).map((row) => [row.id, row.slots]));
  return calendar.sessions.flatMap((item): WeekClass[] => {
    const group = item.groups[0];
    const look = looks.get(group?.id ?? item.classTemplateId) ?? looks.get(item.classTemplateId);
    if (gone.has(item.id) || !look) return [];
    const mine = perWeek.get(item.classTemplateId) ?? [];
    const [start, end] = [item.startsAt, item.endsAt].map((instant) => localTimeOf(instant, item.timezone));
    return [
      {
        id: item.id,
        classTemplateId: item.classTemplateId,
        name: item.groups.length === 1 ? group!.name : item.className,
        look,
        cancelled: item.status === "cancelled",
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        timezone: item.timezone,
        locationId: item.locationId,
        locationName: item.locationName,
        coachNames: item.coachNames ?? null,
        gymnasts: item.expectedAthletes,
        recorded: item.recordedAttendance,
        slots: mine.length,
        weekly: mine.includes(`${isoWeekday(localDateOf(item.startsAt, item.timezone))} ${start} ${end}`),
      },
    ];
  });
}

/** What the direction chooses from when it creates or changes a class. */
export async function getClassChoices(
  scope: OwnerScope
): Promise<{ groups: WeekGroup[]; coaches: Record<string, CoachRef[]> | null }> {
  const organizationId = scope.organization.id;
  const locationIds = scope.locations.map(({ id }) => id);
  const [found, looks, coaches] = await Promise.all([
    db.execute(sql`
      select academy_group.id::text as "groupId", academy_group.name, academy_group.location_id::text as "locationId",
             academy_group.capacity,
             (select count(*)::int from zaltyko.group_memberships as member
              join zaltyko.athletes as athlete
                on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
              where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
                and member.status = 'active') as "memberCount"
      from zaltyko.groups as academy_group
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
        and academy_group.location_id = any(${sqlUuidArray(locationIds)})
      order by lower(academy_group.name), academy_group.id limit 300
    `),
    getAcademyLooks(organizationId),
    // Naming coaches is an extra: without it the week works the same.
    getEligibleCoachesBySite({ organizationId, locationIds }).catch((error: unknown) => {
      logger.error("Club week coaches failed", error);
      return null;
    }),
  ]);
  return {
    groups: (found.rows as unknown as Array<Omit<WeekGroup, "look">>).flatMap((group) => {
      const look = looks.get(group.groupId);
      return look ? [{ ...group, look }] : [];
    }),
    coaches,
  };
}
