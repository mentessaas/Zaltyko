import { createHash } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import {
  isUserNoticesFlagOn,
  markUserNoticesReadSchema,
  USER_NOTICE_DAYS,
  USER_NOTICE_RECIPIENT_LIMIT,
  USER_NOTICES_LIMIT,
  type UserNoticeKind,
  type UserNotices,
  type UserNoticeText,
} from "@/modules/user-notices/domain/user-notice";

/**
 * The bell of an account. It needs the flag ZALTYKO_USER_NOTICES_ENABLED and
 * the candidate docs/deployment/candidates/20261224120000_user_notices_candidate.sql,
 * which waits for Elvis's authorization. Without both there is no bell.
 */
export const USER_NOTICES_COLUMNS = [
  "body",
  "created_at",
  "dedupe_key",
  "href",
  "id",
  "kind",
  "location_id",
  "organization_id",
  "read_at",
  "title",
  "user_id",
] as const;

async function query<Row>(
  client: DatabaseClient,
  statement: SQL
): Promise<Row[]> {
  return (await client.execute(statement)).rows as unknown as Row[];
}

/** The exact candidate: columns, forced RLS and no access for direct clients. */
export async function isUserNoticesStorageAvailable(
  client: DatabaseClient = db
): Promise<boolean> {
  const columns = sql.raw(
    `array[${USER_NOTICES_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`
  );
  const [row] = await query<{ available?: unknown }>(
    client,
    sql`
    select case when to_regclass('zaltyko.user_notices') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema='zaltyko' and table_name='user_notices') = ${columns}
      and (select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid=to_regclass('zaltyko.user_notices'))
      and not coalesce((select bool_or(has_table_privilege(r.oid, 'zaltyko.user_notices', 'SELECT,INSERT,UPDATE,DELETE'))
        from pg_roles r where r.rolname in ('anon','authenticated')), false)
    end as available`
  );
  return row?.available === true;
}

let known: { available: boolean; until: number } | null = null;

/** For the frame of every page: hiding the bell never breaks anything. */
export async function isUserNoticesAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isUserNoticesFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = {
      available: await isUserNoticesStorageAvailable(),
      until: Date.now() + ttlMs,
    };
    return known.available;
  } catch (error) {
    // A database that did not answer says nothing about the table: ask again next time.
    logger.error(
      "user_notices.availability_failed",
      error instanceof Error ? error : undefined
    );
    return false;
  }
}

function unavailable() {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    "Los avisos no están disponibles. Inténtalo más tarde.",
    503
  );
}

/**
 * What this account may still see: its own notices, and those of a club only
 * while it belongs to it and keeps the site they are about. Leaving takes them
 * away on the next request.
 */
function mayRead(userId: string): SQL {
  return sql`n.user_id=${userId}::uuid
    and n.created_at > clock_timestamp() - make_interval(days => ${USER_NOTICE_DAYS})
    and (n.organization_id is null or exists (
      select 1 from zaltyko.organization_members m
      join zaltyko.organizations o on o.id=m.organization_id and o.status in ('trial','active')
      where m.organization_id=n.organization_id and m.user_id=n.user_id and m.status='active'
        and (n.location_id is null or m.location_scope_mode='all' or exists (select 1 from zaltyko.member_location_scopes s
          where s.organization_id=m.organization_id and s.member_id=m.id and s.location_id=n.location_id))))`;
}

export async function listUserNotices(userId: string): Promise<UserNotices> {
  if (!(await isUserNoticesAvailable())) throw unavailable();
  const [found, [count]] = await Promise.all([
    query<{
      id: string;
      title: string;
      body: string;
      href: string;
      created_at: string | Date;
      is_new: boolean;
    }>(
      db,
      sql`select n.id::text, n.title, n.body, n.href, n.created_at, n.read_at is null as is_new
        from zaltyko.user_notices n where ${mayRead(userId)}
        order by n.created_at desc, n.id limit ${USER_NOTICES_LIMIT}`
    ),
    query<{ unread: number }>(
      db,
      sql`select count(*)::int as unread from zaltyko.user_notices n
      where ${mayRead(userId)} and n.read_at is null`
    ),
  ]);
  return {
    unread: count?.unread ?? 0,
    notices: found.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      href: row.href,
      createdAt: new Date(row.created_at).toISOString(),
      isNew: row.is_new,
    })),
  };
}

/** Another account's notice changes nothing, and is not told apart from one already read. */
export async function markUserNoticesRead(
  userId: string,
  body: unknown
): Promise<{ updated: number }> {
  const { upTo } = markUserNoticesReadSchema.parse(body);
  if (!(await isUserNoticesAvailable())) throw unavailable();
  const updated = await query(
    db,
    sql`update zaltyko.user_notices set read_at=clock_timestamp()
    where user_id=${userId}::uuid and read_at is null
      and created_at <= (select newest.created_at from zaltyko.user_notices newest
        where newest.id=${upTo}::uuid and newest.user_id=${userId}::uuid)
    returning id`
  );
  return { updated: updated.length };
}

export type Announcement = UserNoticeText & {
  organizationId: string | null;
  /** The site it is about, when it is about one. */
  locationId?: string | null;
  kind: UserNoticeKind;
  href: string;
  /** What makes this event itself: saying it twice leaves one notice. */
  event: readonly string[];
  /**
   * An event that keeps growing is still one notice. `renew` brings it back as
   * new; `correct` only puts its words right, without asking for attention.
   */
  repeated?: "renew" | "correct";
  /** A query with one column, user_id. */
  to: SQL;
  /** Who did it does not need to be told. */
  except?: string | null;
  /** More people than those of one club: the ones of an event between clubs. */
  most?: number;
};

const keyOf = (kind: UserNoticeKind, event: readonly string[]) =>
  createHash("sha256")
    .update(JSON.stringify([kind, ...event]))
    .digest("hex");

/**
 * Tells several accounts that something happened. It runs after the change is
 * saved and never fails it: the key of the event leaves one notice however many
 * times it is said. It also drops what is too old in that club.
 */
export async function announce(
  input: Announcement,
  client: DatabaseClient = db
): Promise<number> {
  if (!(await isUserNoticesAvailable())) return 0;
  const conflict =
    input.repeated === "renew"
      ? sql`do update set title=excluded.title, body=excluded.body, href=excluded.href, created_at=clock_timestamp(), read_at=null`
      : input.repeated === "correct"
        ? sql`do update set title=excluded.title, body=excluded.body`
        : sql`do nothing`;
  try {
    return await client.transaction(async (tx) => {
      // The change is already saved: nobody waits long for the bell.
      await tx.execute(sql`set local lock_timeout = '2s'`);
      const told = await query<{ user_id: string }>(
        tx,
        sql`
        insert into zaltyko.user_notices (user_id, organization_id, location_id, kind, title, body, href, dedupe_key)
        select t.user_id, ${input.organizationId}::uuid, ${input.locationId ?? null}::uuid, ${input.kind}, ${input.title}, ${input.body},
          ${input.href}, ${keyOf(input.kind, input.event)}
        from (select distinct r.user_id from (${input.to}) r
              where r.user_id is not null and r.user_id is distinct from ${input.except ?? null}::uuid
              limit ${input.most ?? USER_NOTICE_RECIPIENT_LIMIT}) t
        on conflict (user_id, dedupe_key) ${conflict}
        returning user_id::text`
      );
      if (told.length > 0) {
        await tx.execute(sql`delete from zaltyko.user_notices
          where created_at <= clock_timestamp() - make_interval(days => ${USER_NOTICE_DAYS})
            and (organization_id=${input.organizationId}::uuid
              or user_id in (${sql.join(
                told.map(({ user_id }) => sql`${user_id}::uuid`),
                sql`,`
              )}))`);
      }
      return told.length;
    });
  } catch (error) {
    logger.error(
      "user_notices.announce_failed",
      error instanceof Error ? error : undefined,
      { kind: input.kind }
    );
    return 0;
  }
}

/** What was said is no longer so, and nobody has to read it. */
export async function takeBack(
  organizationId: string,
  kind: UserNoticeKind,
  event: readonly string[],
  client: DatabaseClient = db
): Promise<void> {
  if (!(await isUserNoticesAvailable())) return;
  try {
    await client.execute(sql`delete from zaltyko.user_notices
      where organization_id=${organizationId}::uuid and dedupe_key=${keyOf(kind, event)}`);
  } catch (error) {
    logger.error(
      "user_notices.take_back_failed",
      error instanceof Error ? error : undefined,
      { kind }
    );
  }
}
