import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { logger } from "@/lib/logger";
import {
  absenceToldText,
  clubHref,
  JOB_ASKED_TEXT,
  sessionAssignmentText,
  TEAM_JOINED_TEXT,
  trialBookingText,
  trialRequestedText,
  type SessionFacts,
} from "@/modules/user-notices/domain/user-notice";

import { announce, isUserNoticesAvailable, takeBack } from "./user-notices";

/**
 * What the staff of a club hears about. Every function runs after the change is
 * saved, reads what it needs by id and never throws.
 */

type Session = SessionFacts & { locationId: string };

async function loadSession(
  organizationId: string,
  sessionId: string
): Promise<Session | null> {
  const result =
    await db.execute(sql`select s.location_id::text, s.starts_at, s.ends_at, ct.name as class_name,
      l.name as location_name, l.timezone
    from zaltyko.sessions s
    join zaltyko.class_templates ct on ct.organization_id=s.organization_id and ct.id=s.class_template_id
    join zaltyko.locations l on l.organization_id=s.organization_id and l.id=s.location_id
    where s.organization_id=${organizationId}::uuid and s.id=${sessionId}::uuid`);
  const row = result.rows[0] as
    | {
        location_id: string;
        starts_at: string | Date;
        ends_at: string | Date;
        class_name: string;
        location_name: string;
        timezone: string;
      }
    | undefined;
  return row
    ? {
        locationId: row.location_id,
        className: row.class_name,
        locationName: row.location_name,
        timeZone: row.timezone,
        startsAt: new Date(row.starts_at),
        endsAt: new Date(row.ends_at),
      }
    : null;
}

async function quietly(
  event: string,
  work: () => Promise<unknown>
): Promise<void> {
  try {
    if (await isUserNoticesAvailable()) await work();
  } catch (error) {
    logger.error(
      "user_notices.event_failed",
      error instanceof Error ? error : undefined,
      { event }
    );
  }
}

/** The accounts behind some staff profiles, while they are part of the club. */
function accountsOf(organizationId: string, profiles: SQL): SQL {
  return sql`select m.user_id from zaltyko.staff_profiles sp
    join zaltyko.organization_members m on m.organization_id=sp.organization_id and m.id=sp.member_id and m.status='active'
    where sp.organization_id=${organizationId}::uuid and sp.is_active and sp.id in (${profiles})`;
}

/** Who runs a site: owner, admin and manager with that site in their scope. */
function managersOf(organizationId: string, locationId: string): SQL {
  return sql`select m.user_id from zaltyko.organization_members m
    where m.organization_id=${organizationId}::uuid and m.status='active' and m.role in ('owner','admin','manager')
      and (m.location_scope_mode='all' or exists (select 1 from zaltyko.member_location_scopes s
        where s.organization_id=m.organization_id and s.member_id=m.id and s.location_id=${locationId}::uuid))`;
}

/**
 * A class was cancelled or moved: whoever gives it hears about it, with the
 * words its families read. Without the reason: somebody types it, and it could
 * name a gymnast in a text that stays here.
 */
export async function announceSessionChange(input: {
  organizationId: string;
  actorUserId: string;
  familyNoticeId: string;
}): Promise<void> {
  await quietly("session_change", async () => {
    const result =
      await db.execute(sql`select kind, title, body, location_id::text, session_id::text
      from zaltyko.family_notices
      where organization_id=${input.organizationId}::uuid and id=${input.familyNoticeId}::uuid
        and kind in ('session_cancelled','session_rescheduled')`);
    const notice = result.rows[0] as
      | {
          kind: "session_cancelled" | "session_rescheduled";
          title: string;
          body: string;
          location_id: string;
          session_id: string;
        }
      | undefined;
    if (!notice) return;
    await announce({
      organizationId: input.organizationId,
      kind: notice.kind,
      title: notice.title,
      body: notice.body.split("\nMotivo: ")[0]!,
      locationId: notice.location_id,
      href: clubHref(
        "/owner/attendance",
        input.organizationId,
        notice.location_id
      ),
      event: [input.familyNoticeId],
      to: accountsOf(
        input.organizationId,
        sql`select ss.staff_profile_id from zaltyko.session_staff ss
          where ss.organization_id=${input.organizationId}::uuid and ss.session_id=${notice.session_id}::uuid`
      ),
      except: input.actorUserId,
    });
  });
}

/** Days without class, or open again: one notice for each site to everybody who gave a class on them. */
export async function announceDaysOff(input: {
  organizationId: string;
  actorUserId: string;
  familyNoticeIds: readonly string[];
  sessionIds: readonly string[];
}): Promise<void> {
  if (!input.familyNoticeIds.length || !input.sessionIds.length) return;
  await quietly("days_off", async () => {
    const uuids = (ids: readonly string[]) =>
      sql.join(
        ids.map((id) => sql`${id}::uuid`),
        sql`,`
      );
    const notices = (
      await db.execute(sql`select id::text, kind, title, body, location_id::text
        from zaltyko.family_notices
        where organization_id=${input.organizationId}::uuid and id in (${uuids(input.familyNoticeIds)})`)
    ).rows as Array<{
      id: string;
      kind: "session_cancelled" | "session_rescheduled";
      title: string;
      body: string;
      location_id: string;
    }>;
    for (const notice of notices) {
      await announce({
        organizationId: input.organizationId,
        kind: notice.kind,
        title: notice.title,
        body: notice.body.split("\nMotivo: ")[0]!,
        locationId: notice.location_id,
        href: clubHref("/owner/attendance", input.organizationId, notice.location_id),
        event: [notice.id],
        to: accountsOf(
          input.organizationId,
          sql`select ss.staff_profile_id from zaltyko.session_staff ss
            join zaltyko.sessions s on s.organization_id=ss.organization_id and s.id=ss.session_id
            where ss.organization_id=${input.organizationId}::uuid and s.location_id=${notice.location_id}::uuid
              and ss.session_id in (${uuids(input.sessionIds)})`
        ),
        except: input.actorUserId,
      });
    }
  });
}

/** Someone else gives a class: whoever comes in and whoever goes out hear about it. */
export async function announceSessionCoaches(input: {
  organizationId: string;
  actorUserId: string;
  sessionId: string;
  before: readonly string[];
  after: readonly string[];
  /** The request that changed it: the same change repeated is one notice. */
  requestId: string;
}): Promise<void> {
  await quietly("session_coaches", async () => {
    const changes = [
      {
        kind: "session_assigned" as const,
        profiles: input.after.filter((id) => !input.before.includes(id)),
      },
      {
        kind: "session_unassigned" as const,
        profiles: input.before.filter((id) => !input.after.includes(id)),
      },
    ].filter(({ profiles }) => profiles.length > 0);
    if (changes.length === 0) return;
    const session = await loadSession(input.organizationId, input.sessionId);
    // What has already been given needs nobody to be told.
    if (!session || session.endsAt.getTime() <= Date.now()) return;
    for (const { kind, profiles } of changes) {
      await announce({
        organizationId: input.organizationId,
        kind,
        ...sessionAssignmentText(kind, session),
        locationId: session.locationId,
        href: clubHref(
          "/owner/attendance",
          input.organizationId,
          session.locationId
        ),
        event: [input.sessionId, input.requestId],
        to: accountsOf(
          input.organizationId,
          sql.join(
            profiles.map((id) => sql`${id}::uuid`),
            sql`,`
          )
        ),
        except: input.actorUserId,
      });
    }
  });
}

/**
 * A family said that somebody will not come, or that she will after all.
 * Whoever gives the class hears about it; with nobody assigned, who runs the
 * site. One notice per class, which says how many.
 */
export async function announceAbsences(input: {
  organizationId: string;
  sessionId: string;
  change: "told" | "withdrawn";
}): Promise<void> {
  await quietly("absence", async () => {
    const { organizationId, sessionId } = input;
    const session = await loadSession(organizationId, sessionId);
    if (!session) return;
    const coaches = accountsOf(
      organizationId,
      sql`select ss.staff_profile_id from zaltyko.session_staff ss
        where ss.organization_id=${organizationId}::uuid and ss.session_id=${sessionId}::uuid`
    );
    // Counted and said in one go: of two families at once, the last one to say it has counted both.
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '2s'`);
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:absence-notice:${sessionId}`}, 0))`
      );
      const result =
        await tx.execute(sql`select count(*)::int as told from zaltyko.attendance_records
        where organization_id=${organizationId}::uuid and session_id=${sessionId}::uuid
          and status='excused' and recorded_by_member_id is null`);
      const told = (result.rows[0] as { told: number }).told;
      if (told === 0)
        return takeBack(organizationId, "absence_told", [sessionId], tx);
      await announce(
        {
          organizationId,
          locationId: session.locationId,
          kind: "absence_told",
          ...absenceToldText(told, session),
          href: `${clubHref("/owner/attendance", organizationId, session.locationId)}&sessionId=${sessionId}`,
          event: [sessionId],
          repeated: input.change === "told" ? "renew" : "correct",
          to: sql`with coaches as (${coaches})
        select user_id from coaches
        union all select m.user_id from (${managersOf(organizationId, session.locationId)}) m where not exists (select 1 from coaches)`,
        },
        tx
      );
    });
  });
}

/**
 * A family asked for a trial class through the public page. One notice per site
 * that comes back as new: the page is public, and a hundred requests must not
 * bury everything else.
 */
export async function announceTrialRequest(requestId: string): Promise<void> {
  await quietly("trial_request", async () => {
    const result =
      await db.execute(sql`select r.organization_id::text, r.location_id::text, l.name as location_name
      from zaltyko.admission_requests r
      join zaltyko.locations l on l.organization_id=r.organization_id and l.id=r.location_id
      where r.id=${requestId}::uuid`);
    const row = result.rows[0] as
      | { organization_id: string; location_id: string; location_name: string }
      | undefined;
    if (!row) return;
    await announce({
      organizationId: row.organization_id,
      kind: "trial_requested",
      ...trialRequestedText(row.location_name),
      locationId: row.location_id,
      href: clubHref("/owner/requests", row.organization_id, row.location_id),
      event: [row.location_id],
      repeated: "renew",
      to: managersOf(row.organization_id, row.location_id),
    });
  });
}

/** A family has booked a trial by itself, or wants the place it was offered. As above, one for each site and kind that comes back as new. */
export async function announceTrialBooking(requestId: string, state: string): Promise<void> {
  await quietly("trial_booking", async () => {
    const result = await db.execute(sql`select r.organization_id::text, r.location_id::text, l.name as location_name
      from zaltyko.admission_requests r
      join zaltyko.locations l on l.organization_id=r.organization_id and l.id=r.location_id
      where r.id=${requestId}::uuid`);
    const row = result.rows[0] as { organization_id: string; location_id: string; location_name: string } | undefined;
    const text = row && trialBookingText(state, row.location_name);
    if (!text) return;
    await announce({
      organizationId: row.organization_id, kind: "trial_requested", ...text, locationId: row.location_id,
      href: clubHref("/owner/requests", row.organization_id, row.location_id),
      event: [row.location_id, state], repeated: "renew", to: managersOf(row.organization_id, row.location_id),
    });
  });
}

/** Somebody accepted an invitation to the team: whoever sent it hears about it. */
export async function announceTeamJoined(input: {
  memberId: string;
  userId: string;
}): Promise<void> {
  await quietly("team_joined", async () => {
    const result =
      await db.execute(sql`select i.organization_id::text from zaltyko.organization_member_invitations i
      where i.accepted_member_id=${input.memberId}::uuid and i.accepted_by_user_id=${input.userId}::uuid`);
    const organizationId = (
      result.rows[0] as { organization_id: string } | undefined
    )?.organization_id;
    if (!organizationId) return;
    await announce({
      organizationId,
      kind: "team_joined",
      ...TEAM_JOINED_TEXT,
      href: clubHref("/owner/staff", organizationId),
      event: [input.memberId],
      to: sql`select m.user_id from zaltyko.organization_member_invitations i
        join zaltyko.organization_members m on m.organization_id=i.organization_id and m.id=i.invited_by_member_id and m.status='active'
        where i.accepted_member_id=${input.memberId}::uuid`,
      except: input.userId,
    });
  });
}

/** A coach asks a club to say yes to her job there: who runs it hears about it. Asking again brings it back as new. */
export async function announceJobQuestion(input: {
  organizationId: string;
  userId: string;
}): Promise<void> {
  await quietly("job_asked", () =>
    announce({
      organizationId: input.organizationId,
      kind: "job_asked",
      ...JOB_ASKED_TEXT,
      href: clubHref("/owner/club", input.organizationId),
      event: [input.organizationId, input.userId],
      repeated: "renew",
      to: sql`select m.user_id from zaltyko.organization_members m
        where m.organization_id=${input.organizationId}::uuid and m.role='owner' and m.status='active'`,
      except: input.userId,
    })
  );
}

/** Answered or taken back: nobody has to read it any more. */
export async function withdrawJobQuestion(input: {
  organizationId: string;
  userId: string;
}): Promise<void> {
  await takeBack(input.organizationId, "job_asked", [
    input.organizationId,
    input.userId,
  ]);
}
