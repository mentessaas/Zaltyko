import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";

import { resolveEffectiveOrganizationEntitlement } from "./entitlement-service";

/**
 * Six months of Club for the first 50 clubs of the waiting list that open their
 * club and press the button (Elvis, 2026-12-29). No card, and then they go to
 * Gratis by themselves: it is a "contract" entitlement with an end, as the
 * founder plans are. The history of entitlements is what counts the places, so
 * there is no other table to keep in step.
 */
export const FIRST_CLUBS_PLACES = 50;
export const FIRST_CLUBS_MONTHS = 6;
const REFERENCE = "first-clubs:";

export const firstClubsReference = (waitlistId: string) => `${REFERENCE}${waitlistId}`;

export type FirstClubs =
  | { state: "none" }
  | { state: "open"; waitlistId: string }
  | { state: "running"; waitlistId: string; startsAt: Date; endsAt: Date; revision: number }
  /** It ended, or the club went on to something else. It is given once. */
  | { state: "over" };

/** Before deciding inside a transaction that gives: two clubs never take the last place. */
export async function lockFirstClubs(tx: TransactionClient): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('zaltyko:first-clubs', 0))`);
}

export async function readFirstClubs(
  client: DatabaseClient,
  input: { organizationId: string; userId: string; at: Date }
): Promise<FirstClubs> {
  const given = (
    await client.execute(sql`
      select c.source_reference, c.effective_from, c.effective_until, e.revision,
             e.source_reference = c.source_reference as is_current
      from zaltyko.organization_entitlement_changes c
      join zaltyko.organization_entitlements e on e.organization_id = c.organization_id
      where c.organization_id = ${input.organizationId}::uuid and c.source_reference like ${`${REFERENCE}%`}
      order by c.revision desc
      limit 1
    `)
  ).rows[0] as
    | { source_reference: string; effective_from: string | Date; effective_until: string | Date; revision: number | string; is_current: boolean }
    | undefined;
  if (given) {
    const endsAt = new Date(given.effective_until);
    if (!given.is_current || endsAt.getTime() <= input.at.getTime()) return { state: "over" };
    return {
      state: "running",
      waitlistId: given.source_reference.slice(REFERENCE.length),
      startsAt: new Date(given.effective_from),
      endsAt,
      revision: Number(given.revision),
    };
  }

  // The list only exists where the paused site was: anywhere else there is no offer.
  const list = await client.execute(sql`select to_regclass('public.club_waitlist') is not null as found`);
  if (!list.rows[0]?.found) return { state: "none" };

  // The confirmed address of the account, read here and never taken from the browser. One place for each line of the list.
  const place = (
    await client.execute(sql`
      select w.id
      from auth.users u
      join public.club_waitlist w on lower(w.email) = lower(btrim(u.email))
      where u.id = ${input.userId}::uuid
        and u.email_confirmed_at is not null
        -- Whoever had its months by hand does not have them twice.
        and not exists (
          select 1 from zaltyko.organization_entitlement_changes c
          where c.organization_id = ${input.organizationId}::uuid and c.source = 'contract'
        )
        and not exists (
          select 1 from zaltyko.organization_entitlement_changes c
          where c.source_reference = ${REFERENCE}::text || w.id::text
        )
        and (
          select count(distinct c.organization_id) from zaltyko.organization_entitlement_changes c
          where c.source_reference like ${`${REFERENCE}%`}
        ) < ${FIRST_CLUBS_PLACES}
      limit 1
    `)
  ).rows[0] as { id: string } | undefined;
  return place ? { state: "open", waitlistId: place.id } : { state: "none" };
}

/** Only for a screen that offers it: when it cannot be known, the club sees what everybody sees. */
export async function hasFirstClubsPlace(input: { organizationId: string; userId: string }): Promise<boolean> {
  try {
    return await db.transaction(async (tx) => {
      const at = new Date();
      if ((await resolveEffectiveOrganizationEntitlement(tx, input.organizationId, at)).planCode !== "free") return false;
      return (await readFirstClubs(tx, { ...input, at })).state === "open";
    });
  } catch {
    return false;
  }
}

export interface WaitingClub {
  id: string;
  club: string;
  email: string;
  sports: string[];
  country: string | null;
  gymnasts: string | null;
  need: string | null;
  joinedAt: string;
  started: boolean;
}

/** For the super admin only. Null where there is no list. */
export async function listWaitingClubs(): Promise<{ given: number; clubs: WaitingClub[] } | null> {
  const list = await db.execute(sql`select to_regclass('public.club_waitlist') is not null as found`);
  if (!list.rows[0]?.found) return null;
  const given = await db.execute(sql`
    select count(distinct organization_id)::int as n from zaltyko.organization_entitlement_changes where source_reference like ${`${REFERENCE}%`}
  `);
  const clubs = await db.execute(sql`
    select w.id::text as id, w.club, w.email, w.sports, w.country, w.gymnasts, w.need, w.created_at as "joinedAt",
      exists (select 1 from zaltyko.organization_entitlement_changes c where c.source_reference = ${REFERENCE}::text || w.id::text) as started
    from public.club_waitlist w order by w.created_at limit 500
  `);
  return { given: Number(given.rows[0]!.n), clubs: clubs.rows as unknown as WaitingClub[] };
}

/** Six months, as the privacy page says. The list also does it by itself, but only when somebody joins. */
export async function eraseExpiredClubWaitlist(): Promise<number> {
  const list = await db.execute(sql`select to_regclass('public.club_waitlist') is not null as found`);
  if (!list.rows[0]?.found) return 0;
  return (await db.execute(sql`delete from public.club_waitlist where created_at < now() - interval '6 months' returning id`)).rows.length;
}
