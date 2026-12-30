import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";

import { FIRST_CLUBS_MONTHS, FIRST_CLUBS_PLACES } from "../domain/first-clubs-offer";

import { resolveEffectiveOrganizationEntitlement } from "./entitlement-service";

export { FIRST_CLUBS_MONTHS, FIRST_CLUBS_PLACES };

/**
 * Six months of Club for the first 50 clubs that sign up and press the button.
 * They were for the waiting list (Elvis, 2026-12-29), which closed empty: since
 * 2026-12-30 they are for anybody, once for each person. No card, and then they
 * go to Gratis by themselves: it is a "contract" entitlement with an end, as the
 * founder plans are. The history of entitlements is what counts the places, so
 * there is no other table to keep in step.
 */
const REFERENCE = "first-clubs:";

export const firstClubsReference = (organizationId: string) => `${REFERENCE}${organizationId}`;

export type FirstClubs =
  | { state: "none" }
  | { state: "open" }
  | { state: "running"; startsAt: Date; endsAt: Date; revision: number }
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
      startsAt: new Date(given.effective_from),
      endsAt,
      revision: Number(given.revision),
    };
  }

  // The confirmed address of the account, read here and never taken from the browser.
  const place = (
    await client.execute(sql`
      select 1
      from auth.users u
      where u.id = ${input.userId}::uuid
        and u.email_confirmed_at is not null
        -- Whoever had its months by hand does not have them twice.
        and not exists (
          select 1 from zaltyko.organization_entitlement_changes c
          where c.organization_id = ${input.organizationId}::uuid and c.source = 'contract'
        )
        -- One place for each person, however many clubs she opens.
        and not exists (
          select 1 from zaltyko.organization_entitlement_changes c
          join zaltyko.organization_members m on m.organization_id = c.organization_id and m.role = 'owner'
          where m.user_id = u.id and c.source_reference like ${`${REFERENCE}%`}
        )
        and (
          select count(distinct c.organization_id) from zaltyko.organization_entitlement_changes c
          where c.source_reference like ${`${REFERENCE}%`}
        ) < ${FIRST_CLUBS_PLACES}
    `)
  ).rows[0];
  return place ? { state: "open" } : { state: "none" };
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

const readGiven = async () =>
  Number(
    (
      await db.execute(sql`
        select count(distinct organization_id)::int as n from zaltyko.organization_entitlement_changes where source_reference like ${`${REFERENCE}%`}
      `)
    ).rows[0]!.n
  );

let left: { places: number; until: number } | null = null;

/**
 * The places left, for the public pages: always the real number. Null when it
 * cannot be known, and then the pages say nothing of the offer. A minute old at
 * most; who has a place is decided when the button is pressed, not here.
 */
export async function firstClubsPlacesLeft(): Promise<number | null> {
  if (left && left.until > Date.now()) return left.places;
  const read = readGiven()
    .then((given) => {
      left = { places: Math.max(0, FIRST_CLUBS_PLACES - given), until: Date.now() + 60_000 };
      return left.places;
    })
    .catch(() => null);
  // The public pages never wait for the database.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 800);
  });
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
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
  const clubs = await db.execute(sql`
    select w.id::text as id, w.club, w.email, w.sports, w.country, w.gymnasts, w.need, w.created_at as "joinedAt",
      exists (
        select 1 from auth.users u
        join zaltyko.organization_members m on m.user_id = u.id and m.role = 'owner'
        join zaltyko.organization_entitlement_changes c on c.organization_id = m.organization_id
        where lower(btrim(u.email)) = lower(w.email) and c.source_reference like ${`${REFERENCE}%`}
      ) as started
    from public.club_waitlist w order by w.created_at limit 500
  `);
  return { given: await readGiven(), clubs: clubs.rows as unknown as WaitingClub[] };
}

/** Six months, as the privacy page says. The list also does it by itself, but only when somebody joins. */
export async function eraseExpiredClubWaitlist(): Promise<number> {
  const list = await db.execute(sql`select to_regclass('public.club_waitlist') is not null as found`);
  if (!list.rows[0]?.found) return 0;
  return (await db.execute(sql`delete from public.club_waitlist where created_at < now() - interval '6 months' returning id`)).rows.length;
}
