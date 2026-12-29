import { sql } from "drizzle-orm";

import { SLOT_CHANGED } from "@/modules/scheduling/application/class-slot-service";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { DAYS_OFF_LIKE, daysOffReason, readDaysOffReason, type DaysOff } from "@/modules/scheduling/domain/days-off-reason";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

import {
  daysOffText,
  lastDayOff,
  type DaysOffCommand,
  type DaysOffDone,
  type DaysOffLook,
} from "../domain/days-off";
import { familyIdempotencyKeySchema } from "../domain/family-access-contract";
import { noticeDedupeKey } from "../domain/family-access-hash";
import {
  assertFamilyManager,
  assertOrganizationOperational,
  auditKey,
  familyAccessTransaction,
  fingerprint,
  priorCommand,
  rows,
  type Tx,
} from "./family-access-shared";
import { createNotice, deliverAfterCommit, recipientGuardians } from "./family-notices";

type Site = { id: string; name: string; timezone: string };
type Found = { id: string; class_template_id: string };

const ids = (values: readonly string[]) => sql.join(values.map((id) => sql`${id}::uuid`), sql`, `);

/** Classes of a site that have not started, on those days by its own clock. */
const between = (organizationId: string, site: Site, days: { from: string; to: string }) => sql`
  s.organization_id=${organizationId}::uuid and s.location_id=${site.id}::uuid and s.starts_at > clock_timestamp()
    and (s.starts_at at time zone ${site.timezone})::date between ${days.from}::date and ${days.to}::date`;

async function openClasses(tx: Tx, organizationId: string, site: Site, days: { from: string; to: string }) {
  return rows<Found>(tx, sql`select s.id::text, s.class_template_id::text from zaltyko.sessions s
    where ${between(organizationId, site, days)} and s.status='scheduled' order by s.starts_at, s.id`);
}

/** The ones these days off cancelled. Whatever changed since then (hour, coaches, a class that ended) changed them too. */
async function closedClasses(tx: Tx, organizationId: string, site: Site, days: DaysOff) {
  return rows<Found>(tx, sql`select s.id::text, s.class_template_id::text from zaltyko.sessions s
    join zaltyko.class_templates ct on ct.organization_id=s.organization_id and ct.id=s.class_template_id and ct.status='active'
    where ${between(organizationId, site, days)} and s.status='cancelled' and s.cancellation_reason=${daysOffReason(days)}
    order by s.starts_at, s.id`);
}

/** Who trains in any of those classes, each on its own day. */
const gymnastsOf = (organizationId: string, site: Site, sessionIds: readonly string[]) => sql`
  select distinct e.athlete_id from zaltyko.sessions s
  join zaltyko.enrollments e on e.organization_id=s.organization_id and e.class_template_id=s.class_template_id
    and e.status in ('trial','active') and e.starts_on <= (s.starts_at at time zone ${site.timezone})::date
    and (e.ends_on is null or e.ends_on >= (s.starts_at at time zone ${site.timezone})::date)
  where s.organization_id=${organizationId}::uuid and s.id in (${ids(sessionIds)})`;

async function loadSites(tx: Tx, organizationId: string, locationIds: readonly string[]): Promise<Site[]> {
  const found = await rows<Site>(tx, sql`select id::text, name, timezone from zaltyko.locations
    where organization_id=${organizationId}::uuid and id in (${ids(locationIds)}) order by id`);
  if (found.length !== new Set(locationIds).size) throw new OperationalError("NOT_FOUND", "No encontramos esa sede.", 404);
  return found;
}

function assertDays(sites: Site[], { from, to }: { from: string; to: string }, looking = false) {
  for (const { timezone } of sites) {
    const today = todayIn(timezone);
    if (!looking && from < today) throw new OperationalError("INVALID_DATE_RANGE", "El primer día ya ha pasado.", 422);
    if (to > lastDayOff(today)) {
      throw new OperationalError("INVALID_DATE_RANGE", "Todavía es pronto: se puede cerrar con dos meses de antelación.", 422);
    }
  }
}

/** What would be cancelled and who would read it, and the days that are closed already. Writes nothing. */
export async function lookDaysOff(input: { actor: OperationalActor; command: Extract<DaysOffCommand, { action: "look" }> }): Promise<DaysOffLook> {
  const { organizationId, locationIds, from, to } = input.command;
  return familyAccessTransaction(async (tx) => {
    for (const locationId of locationIds) await assertFamilyManager(tx, { organizationId, locationId, actor: input.actor, allSites: false });
    const sites = await loadSites(tx, organizationId, locationIds);
    assertDays(sites, { from, to }, true);
    let classes = 0;
    let untold = 0;
    const families = new Set<string>();
    const closed = new Map<string, number>();
    for (const site of sites) {
      const found = await openClasses(tx, organizationId, site, { from, to });
      classes += found.length;
      if (found.length) {
        const who = await rows<{ guardian_id: string; auth_user_id: string | null }>(
          tx,
          recipientGuardians({ organizationId, athleteSet: gymnastsOf(organizationId, site, found.map(({ id }) => id)), onDate: sql`${from}::date` })
        );
        for (const one of who) if (one.auth_user_id) families.add(one.guardian_id);
        const [left] = await rows<{ count: number }>(tx, sql`select count(distinct kid.athlete_id)::int as count
          from (${gymnastsOf(organizationId, site, found.map(({ id }) => id))}) as kid
          where not exists (select 1 from (${recipientGuardians({ organizationId, athleteSet: sql`select kid.athlete_id`, onDate: sql`${from}::date` })}) as adult
            where adult.auth_user_id is not null)`);
        untold += left?.count ?? 0;
      }
      const reasons = await rows<{ reason: string; classes: number }>(tx, sql`select s.cancellation_reason as reason, count(*)::int as classes
        from zaltyko.sessions s
        join zaltyko.class_templates ct on ct.organization_id=s.organization_id and ct.id=s.class_template_id and ct.status='active'
        where s.organization_id=${organizationId}::uuid and s.location_id=${site.id}::uuid and s.starts_at > clock_timestamp()
          and s.status='cancelled' and s.cancellation_reason like ${DAYS_OFF_LIKE} group by 1`);
      for (const one of reasons) closed.set(one.reason, (closed.get(one.reason) ?? 0) + one.classes);
    }
    return {
      classes,
      families: families.size,
      untold,
      closed: [...closed]
        .flatMap(([reason, count]) => {
          const days = readDaysOffReason(reason);
          return days ? [{ ...days, classes: count }] : [];
        })
        .sort((one, other) => one.from.localeCompare(other.from)),
    };
  });
}

export interface DaysOffChange extends DaysOffDone {
  /** One notice for each site. */
  noticeIds: string[];
  sessionIds: string[];
}

/**
 * Cancels every class of those days, or puts them back, with one notice for
 * each site instead of one for each class. All of it or nothing. A class made
 * afterwards on those days is not cancelled: closing them again takes it in.
 */
export async function changeDaysOff(input: {
  actor: OperationalActor;
  command: Extract<DaysOffCommand, { action: "close" | "reopen" }>;
  idempotencyKey: string;
}): Promise<DaysOffChange> {
  const { command, actor } = input;
  const { organizationId, from, to, name } = command;
  const locationIds = [...new Set(command.locationIds)].sort();
  const opens = command.action === "reopen";
  const clientKey = familyIdempotencyKeySchema.parse(input.idempotencyKey);
  const key = auditKey("days_off", actor.userId, clientKey);
  const requestHash = fingerprint({ ...command, locationIds });

  const done = await familyAccessTransaction(async (tx): Promise<DaysOffChange> => {
    await lockCommand(tx, organizationId, `${actor.userId}:days-off:${clientKey}`);
    const prior = await priorCommand(tx, { organizationId, key, requestHash });
    let memberId = "";
    for (const locationId of locationIds) {
      memberId = (await assertFamilyManager(tx, { organizationId, locationId, actor, allSites: false, write: !prior })).id;
    }
    if (prior) return { ...(prior as unknown as DaysOffChange), replayed: true };
    await assertOrganizationOperational(tx, organizationId);
    const sites = await loadSites(tx, organizationId, locationIds);
    // Opening again may start in the middle of the days off.
    if (!opens) assertDays(sites, command);

    // The lock of whoever puts classes on the calendar or moves them (session-service, class-slot-service), always in the same order.
    const templates = await rows<{ id: string }>(tx, sql`select distinct s.class_template_id::text as id from zaltyko.sessions s
      where s.organization_id=${organizationId}::uuid and s.location_id in (${ids(locationIds)}) and s.starts_at > clock_timestamp() order by 1`);
    for (const { id } of templates) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:sessions:${id}`}, 0))`);
    }

    const result: DaysOffChange = { classes: 0, families: 0, stillCancelled: 0, noticeIds: [], sessionIds: [], replayed: false };
    for (const site of sites) {
      const found = await (opens ? closedClasses(tx, organizationId, site, command) : openClasses(tx, organizationId, site, command));
      if (!found.length) continue;
      const changed = await rows<Found>(tx, sql`update zaltyko.sessions s
        set status=${opens ? "scheduled" : "cancelled"}::zaltyko.session_status, cancellation_reason=${opens ? null : daysOffReason(command)}, updated_at=clock_timestamp()
        where s.organization_id=${organizationId}::uuid and s.id in (${ids(found.map(({ id }) => id))})
          and s.status=${opens ? "cancelled" : "scheduled"}::zaltyko.session_status and s.starts_at > clock_timestamp()
        returning s.id::text, s.class_template_id::text`);
      if (!changed.length) continue;
      const anchor = changed.find(({ id }) => id === found[0]!.id) ?? changed[0]!;
      const sessionIds = changed.map(({ id }) => id);
      const [left] = opens
        ? await rows<{ count: number }>(tx, sql`select count(*)::int as count from zaltyko.sessions s
            where ${between(organizationId, site, command)} and s.status='cancelled' and s.cancellation_reason is distinct from ${SLOT_CHANGED}`)
        : [];
      const stillCancelled = left?.count ?? 0;
      const notice = await createNotice(tx, {
        organizationId,
        locationId: site.id,
        // The table asks for a class: the first of those days stands for all of them.
        kind: opens ? "session_rescheduled" : "session_cancelled",
        sessionId: anchor.id,
        classTemplateId: anchor.class_template_id,
        groupId: null,
        ...daysOffText({ from, to, name }, site.name, opens ? { stillCancelled } : null),
        dedupeKey: noticeDedupeKey([key, site.id]),
        memberId,
        recipients: recipientGuardians({ organizationId, athleteSet: gymnastsOf(organizationId, site, sessionIds), onDate: sql`${from}::date` }),
      });
      result.classes += sessionIds.length;
      result.families += notice.recipients;
      result.stillCancelled += stillCancelled;
      result.noticeIds.push(notice.noticeId);
      result.sessionIds.push(...sessionIds);
    }
    if (!result.classes) {
      throw new OperationalError("INVALID_STATE_TRANSITION", opens ? "Esas clases ya no se pueden recuperar." : "Esos días no hay ninguna clase que cancelar.", 409);
    }
    await appendAuditEntry(tx, {
      organizationId,
      locationId: sites.length === 1 ? sites[0]!.id : null,
      actorUserId: actor.userId,
      action: opens ? "days_off.reopened" : "days_off.closed",
      targetType: "organization",
      targetId: organizationId,
      idempotencyKey: key,
      after: { from, to, name, locationIds, classes: result.classes },
      metadata: { requestHash, result, memberId },
    });
    return result;
  });
  if (!done.replayed) for (const noticeId of done.noticeIds) await deliverAfterCommit({ organizationId, noticeId });
  return done;
}
