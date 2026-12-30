import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { eraseExpiredClubWaitlist, FIRST_CLUBS_PLACES, firstClubsReference, hasFirstClubsPlace, listWaitingClubs } from "@/modules/saas-billing/application/first-clubs";
import { getOwnerSaasBillingSnapshot, startOwnerSaasTrial } from "@/modules/saas-billing/application/saas-billing-service";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const CANDIDATES = ["20261229150000_club_waitlist_candidate.sql", "20261229190000_club_waitlist_segments_candidate.sql"].map((file) =>
  readFileSync(join(process.cwd(), "docs/deployment/candidates", file), "utf8")
);
const DAY = 86_400_000;

describe.skipIf(!disposablePgEnabled)("six months of Club for the first clubs, on disposable PostgreSQL", () => {
  let before = false;

  /** A club with a confirmed owner, and in the old waiting list only if it says so. */
  async function club(options: { listed?: boolean; confirmed?: boolean } = {}) {
    const { organizationId, owner } = await seedAcademy(`FIRST ${randomUUID().slice(0, 8)}`);
    const email = `ci-first-${owner.userId}@example.invalid`;
    // As somebody types it: the list keeps it in lower case.
    await db.execute(sql`update auth.users set email = ${email.toUpperCase()}, email_confirmed_at = ${options.confirmed === false ? null : new Date().toISOString()}::timestamptz where id = ${owner.userId}::uuid`);
    let waitlistId = "";
    if (options.listed) {
      const { rows } = await db.execute(sql`insert into public.club_waitlist (email, club) values (${email}, 'Club CI') returning id::text as id`);
      waitlistId = String(rows[0]!.id);
    }
    const who = { organizationId, userId: owner.userId };
    return {
      ...who,
      waitlistId,
      start: (at?: Date) => startOwnerSaasTrial({ ...who, idempotencyKey: `ci-${randomUUID()}`, at }),
      plan: (at?: Date) => getOwnerSaasBillingSnapshot({ ...who, at }),
    };
  }
  const days = ({ startsAt, endsAt }: { startsAt: Date; endsAt: Date }) => Math.round((endsAt.getTime() - startsAt.getTime()) / DAY);

  /** The history cannot be deleted by anybody, so a second run would find no places left. */
  const emptyPlaces = () =>
    db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = 'replica'`);
      await tx.execute(sql`delete from zaltyko.organization_entitlement_changes where source_reference like 'first-clubs:%'`);
    });

  beforeAll(async () => {
    assertDisposablePostgres();
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    await emptyPlaces();
    before = (await db.execute(sql`select to_regclass('public.club_waitlist') is not null as there`)).rows[0]!.there === true;
    if (before) return;
    // The offer does not need the old waiting list.
    expect(await hasFirstClubsPlace(await club())).toBe(true);
    expect(await listWaitingClubs()).toBeNull();
    expect(await eraseExpiredClubWaitlist()).toBe(0);
    for (const candidate of CANDIDATES) await db.execute(sql.raw(candidate));
  });
  afterAll(async () => {
    await emptyPlaces();
    if (before) return;
    await db.execute(sql.raw(`drop function public.club_waitlist_count(); drop function public.join_club_waitlist(text, text, text, text[], text, text, text);
      drop function public.join_club_waitlist(text, text, text, text); drop table public.club_waitlist;`));
  });

  it("gives six months without a card, once, and then the club is in Gratis by itself", async () => {
    const one = await club();
    expect((await one.plan()).trial).toMatchObject({ eligible: true, months: 6 });
    const given = await one.start();
    expect(given).toMatchObject({ trialId: one.organizationId, replayed: false });
    expect(days(given)).toBeGreaterThanOrEqual(181);
    expect(days(given)).toBeLessThanOrEqual(184);

    const running = await one.plan();
    expect(running.entitlement).toMatchObject({ planCode: "starter", source: "contract", effectiveUntil: given.endsAt.toISOString() });
    expect(running.limits.maxAthletes).toBeNull();
    expect(running.trial).toMatchObject({ eligible: false, months: null });
    // Pressed again, with another key: the same six months, not twelve.
    expect(await one.start()).toMatchObject({ replayed: true, endsAt: given.endsAt });

    const after = new Date(given.endsAt.getTime() + DAY);
    const over = await one.plan(after);
    expect(over.entitlement.planCode).toBe("free");
    expect(over.trial).toMatchObject({ eligible: false, months: null });
    await expect(one.start(after)).rejects.toMatchObject({ status: 409, details: { code: "TRIAL_NOT_ELIGIBLE" } });
  });

  it("tells the super admin who waits and who has started", async () => {
    const [one, two] = [await club({ listed: true }), await club({ listed: true })];
    await one.start();
    const { given, clubs } = (await listWaitingClubs())!;
    expect(given).toBeGreaterThanOrEqual(1);
    expect(clubs.filter(({ id }) => [one.waitlistId, two.waitlistId].includes(id)).map(({ id, started }) => [id, started])).toEqual([
      [one.waitlistId, true],
      [two.waitlistId, false],
    ]);
  });

  it("leaves a trace of who started it", async () => {
    const one = await club();
    await one.start();
    const { rows } = await db.execute(sql`select actor_user_id::text as actor from zaltyko.audit_log where organization_id = ${one.organizationId}::uuid and action = 'saas.first_clubs_started'`);
    expect(rows).toEqual([{ actor: one.userId }]);
  });

  it("gives the thirty days to whoever has not confirmed the address", async () => {
    const other = await club({ confirmed: false });
    expect((await other.plan()).trial).toMatchObject({ eligible: true, months: null });
    await other.start();
    expect((await other.plan()).entitlement.source).toBe("trial");
  });

  it("gives them to a club that had already used its thirty days", async () => {
    const late = await club({ confirmed: false });
    const month = await late.start();
    await db.execute(sql`update auth.users set email_confirmed_at = now() where id = ${late.userId}::uuid`);
    const after = new Date(month.endsAt.getTime() + DAY);
    // Only what it is offered: the guard of the trial ends it with the clock of the database.
    expect((await late.plan(after)).trial).toMatchObject({ eligible: true, months: 6 });
  });

  it("is not offered to a club that has another plan now, nor twice to one that had its months by hand", async () => {
    const one = await club();
    expect(await hasFirstClubsPlace(one)).toBe(true);
    await db.execute(sql`update zaltyko.organization_entitlements set plan_code = 'growth', source = 'contract', source_reference = 'founder:ci-by-hand',
      effective_from = now() - interval '2 days', effective_until = now() + interval '1 day' where organization_id = ${one.organizationId}::uuid`);
    expect(await hasFirstClubsPlace(one)).toBe(false);
    expect((await one.plan(new Date(Date.now() + 2 * DAY))).trial).toMatchObject({ eligible: true, months: null });
  });

  it("gives one place to each person, however many clubs she opens", async () => {
    const [one, two] = [await club(), await club()];
    // The same person is now the owner of both.
    await db.execute(sql`update zaltyko.organization_members set user_id = ${one.userId}::uuid where organization_id = ${two.organizationId}::uuid and role = 'owner'`);
    const second = { organizationId: two.organizationId, userId: one.userId };
    expect(await hasFirstClubsPlace(second)).toBe(true);
    // Both buttons at once: the lock lets one of them in.
    await Promise.all([one.start(), startOwnerSaasTrial({ ...second, idempotencyKey: `ci-${randomUUID()}` })]);
    const sources = await Promise.all([one, second].map(async (who) => (await getOwnerSaasBillingSnapshot({ organizationId: who.organizationId, userId: who.userId })).entitlement.source));
    expect(sources.sort()).toEqual(["contract", "trial"]);
  });

  it("counts for the public pages the places that are really left", async () => {
    vi.resetModules();
    const { firstClubsPlacesLeft } = await import("@/modules/saas-billing/application/first-clubs");
    const { rows } = await db.execute(sql`select count(distinct organization_id)::int as n from zaltyko.organization_entitlement_changes where source_reference like 'first-clubs:%'`);
    expect(await firstClubsPlacesLeft()).toBe(FIRST_CLUBS_PLACES - Number(rows[0]!.n));
  });

  it("stops at fifty, also when the last two press at once", async () => {
    const taken = Number((await db.execute(sql`select count(distinct organization_id)::int as n from zaltyko.organization_entitlement_changes where source_reference like 'first-clubs:%'`)).rows[0]!.n);
    for (let index = taken; index < FIRST_CLUBS_PLACES - 1; index += 1) {
      const { organizationId } = await seedAcademy(`FIRST FILL ${index}`);
      await db.execute(sql`update zaltyko.organization_entitlements set plan_code = 'starter', source = 'contract', source_reference = ${firstClubsReference(randomUUID())},
        effective_from = now(), effective_until = now() + interval '6 months' where organization_id = ${organizationId}::uuid`);
    }
    const last = await Promise.all([club(), club(), club()]);
    await Promise.all(last.map(({ start }) => start()));
    const sources = await Promise.all(last.map(async ({ plan }) => (await plan()).entitlement.source));
    expect(sources.sort()).toEqual(["contract", "trial", "trial"]);
  }, 30_000);

  it("forgets who has waited more than six months, and nobody else", async () => {
    const [old, recent] = [await club({ listed: true }), await club({ listed: true })];
    await db.execute(sql`update public.club_waitlist set created_at = now() - interval '6 months 1 day' where id = ${old.waitlistId}::uuid`);
    expect(await eraseExpiredClubWaitlist()).toBe(1);
    const { rows } = await db.execute(sql`select id::text as id from public.club_waitlist where id in (${old.waitlistId}::uuid, ${recent.waitlistId}::uuid)`);
    expect(rows).toEqual([{ id: recent.waitlistId }]);
  });
});
