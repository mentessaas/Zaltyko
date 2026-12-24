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
  "organization_id",
  "read_at",
  "title",
  "user_id",
] as const;

async function query<Row>(client: DatabaseClient, statement: SQL): Promise<Row[]> {
  return (await client.execute(statement)).rows as unknown as Row[];
}

/** The exact candidate: columns, forced RLS and no access for direct clients. */
export async function isUserNoticesStorageAvailable(client: DatabaseClient = db): Promise<boolean> {
  const columns = sql.raw(`array[${USER_NOTICES_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`);
  const [row] = await query<{ available?: unknown }>(client, sql`
    select case when to_regclass('zaltyko.user_notices') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema='zaltyko' and table_name='user_notices') = ${columns}
      and (select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid=to_regclass('zaltyko.user_notices'))
      and not coalesce((select bool_or(has_table_privilege(r.oid, 'zaltyko.user_notices', 'SELECT,INSERT,UPDATE,DELETE'))
        from pg_roles r where r.rolname in ('anon','authenticated')), false)
    end as available`);
  return row?.available === true;
}

let known: { available: boolean; until: number } | null = null;

/** For the frame of every page: hiding the bell never breaks anything. */
export async function isUserNoticesAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isUserNoticesFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  const available = await isUserNoticesStorageAvailable().catch(() => false);
  known = { available, until: Date.now() + ttlMs };
  return available;
}

function unavailable() {
  return new OperationalError("FEATURE_NOT_AVAILABLE", "Los avisos no están disponibles. Inténtalo más tarde.", 503);
}

/**
 * What this account may still see: its own notices, and those of a club only
 * while it belongs to it. Leaving a club takes them away on the next request.
 */
function mayRead(userId: string): SQL {
  return sql`n.user_id=${userId}::uuid
    and n.created_at > clock_timestamp() - make_interval(days => ${USER_NOTICE_DAYS})
    and (n.organization_id is null or exists (
      select 1 from zaltyko.organization_members m
      join zaltyko.organizations o on o.id=m.organization_id and o.status in ('trial','active')
      where m.organization_id=n.organization_id and m.user_id=n.user_id and m.status='active'))`;
}

export async function listUserNotices(userId: string): Promise<UserNotices> {
  if (!(await isUserNoticesAvailable())) throw unavailable();
  const [found, [count]] = await Promise.all([
    query<{ id: string; title: string; body: string; href: string; created_at: string | Date; is_new: boolean }>(
      db,
      sql`select n.id::text, n.title, n.body, n.href, n.created_at, n.read_at is null as is_new
        from zaltyko.user_notices n where ${mayRead(userId)}
        order by n.created_at desc, n.id limit ${USER_NOTICES_LIMIT}`
    ),
    query<{ unread: number }>(db, sql`select count(*)::int as unread from zaltyko.user_notices n
      where ${mayRead(userId)} and n.read_at is null`),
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
export async function markUserNoticesRead(userId: string, body: unknown): Promise<{ updated: number }> {
  const { noticeIds } = markUserNoticesReadSchema.parse(body);
  if (!(await isUserNoticesAvailable())) throw unavailable();
  const updated = await query(db, sql`update zaltyko.user_notices set read_at=clock_timestamp()
    where user_id=${userId}::uuid and read_at is null
      and id in (${sql.join(noticeIds.map((id) => sql`${id}::uuid`), sql`,`)})
    returning id`);
  return { updated: updated.length };
}

export type Announcement = UserNoticeText & {
  organizationId: string | null;
  kind: UserNoticeKind;
  href: string;
  /** What makes this event itself: saying it twice leaves one notice. */
  event: readonly string[];
  /** A query with one column, user_id. */
  to: SQL;
  /** Who did it does not need to be told. */
  except?: string | null;
};

/**
 * Tells several accounts that something happened. It runs after the change is
 * saved and never fails it: repeating the change says it again and the key of
 * the event leaves one notice. It also drops what is too old for those people.
 */
export async function announce(input: Announcement): Promise<number> {
  if (!(await isUserNoticesAvailable())) return 0;
  const dedupeKey = createHash("sha256").update(JSON.stringify([input.kind, ...input.event])).digest("hex");
  try {
    return await db.transaction(async (tx) => {
      const told = await query<{ user_id: string }>(tx, sql`
        insert into zaltyko.user_notices (user_id, organization_id, kind, title, body, href, dedupe_key)
        select t.user_id, ${input.organizationId}::uuid, ${input.kind}, ${input.title}, ${input.body}, ${input.href}, ${dedupeKey}
        from (select distinct r.user_id from (${input.to}) r
              where r.user_id is not null and r.user_id is distinct from ${input.except ?? null}::uuid
              limit ${USER_NOTICE_RECIPIENT_LIMIT}) t
        on conflict (user_id, dedupe_key) do nothing
        returning user_id::text`);
      if (told.length > 0) {
        await tx.execute(sql`delete from zaltyko.user_notices
          where user_id in (${sql.join(told.map(({ user_id }) => sql`${user_id}::uuid`), sql`,`)})
            and created_at <= clock_timestamp() - make_interval(days => ${USER_NOTICE_DAYS})`);
      }
      return told.length;
    });
  } catch (error) {
    logger.error("user_notices.announce_failed", error instanceof Error ? error : undefined, { kind: input.kind });
    return 0;
  }
}
