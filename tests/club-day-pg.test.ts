import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Identity comes from a header of this test; services and database are real.
vi.mock("@/lib/auth/current-user", () => ({
  getCurrentUser: async (request: Request) => {
    const id = request.headers.get("x-ci-user");
    return id ? { id } : null;
  },
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));
vi.mock("server-only", () => ({}));

import { POST as sync } from "@/app/api/v1/owner/attendance/sync/route";
import { defaultMarkDate } from "@/components/club/today/use-roll-calls";
import { db } from "@/db";
import { getClubDay } from "@/modules/owner-dashboard/application/club-day";
import { getClubPending } from "@/modules/owner-dashboard/application/club-pending";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

async function session(academy: Academy, classId: string, options: { site?: string; day?: number; hour?: number; status?: string } = {}) {
  const id = randomUUID();
  const start = sql`((${academy.today}::date + ${options.day ?? 0}::int + make_interval(hours => ${options.hour ?? 17})) at time zone 'Europe/Madrid')`;
  await db.execute(sql`
    insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
    values (${id}::uuid, ${academy.organizationId}::uuid, ${options.site ?? academy.locationIds[0]}::uuid, ${classId}::uuid,
      ${options.status ?? "scheduled"}, ${start}, ${start} + interval '90 minutes')`);
  return id;
}
async function enroll(academy: Academy, classId: string, name: string, status = "active", site = academy.locationIds[0]!) {
  const athleteId = await academy.athlete(name);
  await db.execute(sql`
    insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
    values (${academy.organizationId}::uuid, ${site}::uuid, ${athleteId}::uuid, ${classId}::uuid, ${status}, '2026-09-01', 'owner')`);
}

/** Two sites. At the first: Alevín B on Tuesdays, a class joined to no group and one joined to two. */
async function club(label: string) {
  const academy = await seedAcademy(label, 2);
  const [north, south] = academy.locationIds as [string, string];
  const alevin = await academy.group("Alevín B");
  const base = await academy.group("Base 3");
  const tuesday = await academy.classTemplate("Martes y jueves");
  const alone = await academy.classTemplate("Acrobacia");
  const both = await academy.classTemplate("Preparación física");
  const southern = await academy.classTemplate("Tarde Sur", { locationId: south });
  await academy.link(alevin, tuesday);
  await academy.link(alevin, both);
  await academy.link(base, both);
  await enroll(academy, tuesday, "Vera");
  await enroll(academy, tuesday, "Noa", "trial");
  await enroll(academy, tuesday, "Ida", "cancelled");
  await enroll(academy, southern, "Olga", "active", south);
  return {
    academy,
    north,
    south,
    tuesday,
    southern,
    today: await session(academy, tuesday),
    alone: await session(academy, alone, { hour: 18 }),
    both: await session(academy, both, { hour: 19, status: "cancelled" }),
    // It ends after midnight, so at no hour of the day is its list already missing.
    southToday: await session(academy, southern, { site: south, hour: 23 }),
    yesterday: await session(academy, tuesday, { day: -1 }),
  };
}

describe.skipIf(!disposablePgEnabled)("Hoy on disposable PostgreSQL", () => {
  let mine: Awaited<ReturnType<typeof club>>;
  let other: Awaited<ReturnType<typeof club>>;
  let coach: Actor;
  let second: Actor;

  beforeAll(async () => {
    assertDisposablePostgres();
    mine = await club("HOY-MIA");
    other = await club("HOY-OTRA");
    coach = await mine.academy.member("coach", mine.north);
    second = await mine.academy.member("coach", mine.north);
  });
  const day = async (actor: Actor, sessionIds: string[] = []) =>
    getClubDay({
      scope: await resolveOwnerScope({ userId: actor.userId, organizationId: mine.academy.organizationId, surface: "coach_operations" }),
      sessionIds,
    });

  it("reads the classes of today at every site, with the group that gives them their name", async () => {
    const classes = await day(mine.academy.owner);
    expect(classes.map(({ id }) => id)).toEqual([mine.today, mine.alone, mine.both, mine.southToday]);
    expect(classes.map(({ name }) => name)).toEqual(["Alevín B", "Acrobacia", "Preparación física", "Tarde Sur"]);
    expect(classes.map(({ place }) => place)).toEqual(["Sede 1", "Sede 1", "Sede 1", "Sede 2"]);
    expect(classes.map(({ cancelled }) => cancelled)).toEqual([false, false, true, false]);
    expect(classes.every((item) => item.today)).toBe(true);
    expect(classes[0]!.gymnasts.map(({ name, trial, mark }) => [name, trial, mark])).toEqual([
      ["Noa Prueba", true, null],
      ["Vera Prueba", false, null],
    ]);
    // The class of two groups wears the first one's leotard.
    expect(classes[2]!.look).toEqual(classes[0]!.look);
    expect(classes[1]!.look).not.toEqual(classes[0]!.look);
  });

  it("keeps a coach inside her site, with the same leotards as everybody", async () => {
    const [seen, all] = [await day(coach), await day(mine.academy.owner)];
    expect(seen.map(({ id }) => id)).toEqual([mine.today, mine.alone, mine.both]);
    expect(seen.map(({ look }) => look)).toEqual(all.slice(0, 3).map(({ look }) => look));
  });

  it("adds a class of another day only from the member's own sites", async () => {
    const withYesterday = await day(coach, [mine.yesterday]);
    expect(withYesterday[0]).toMatchObject({ id: mine.yesterday, today: false, name: "Alevín B" });
    expect(withYesterday).toHaveLength(4);
    const refused = await day(coach, [mine.southToday, other.today, other.yesterday, randomUUID()]);
    expect(refused.map(({ id }) => id)).toEqual([mine.today, mine.alone, mine.both]);
  });

  describe("two people with the same list", () => {
    const send = async (actor: Actor, sessionId: string, entries: Array<{ enrollmentId: string; status: string; markedAt: Date }>) => {
      const response = await sync(
        new Request("https://zaltyko.test/api/v1/owner/attendance/sync", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://zaltyko.test", "x-ci-user": actor.userId },
          body: JSON.stringify({
            organizationId: mine.academy.organizationId,
            sentAt: new Date().toISOString(),
            entries: entries.map((entry) => ({
              ...entry, opId: randomUUID(), sessionId, markedAt: entry.markedAt.toISOString(), seenRecordedAt: null,
            })),
          }),
        })
      );
      expect(response.status).toBe(200);
      return ((await response.json()).data.results as Array<{ outcome: string }>).map(({ outcome }) => outcome);
    };
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

    it.each([
      ["the absence is saved first", true, ["applied", "superseded"]],
      ["the default is saved first", false, ["applied", "applied"]],
    ])("keeps the absence somebody tapped when %s", async (_name, absenceFirst, outcomes) => {
      const sessionId = await session(mine.academy, mine.tuesday, { day: absenceFirst ? -2 : -3 });
      const opened = (await day(coach, [sessionId])).find(({ id }) => id === sessionId)!;
      const vera = opened.gymnasts.find(({ name }) => name.startsWith("Vera"))!;
      // One tapped Vera ten minutes ago; the other opened the list after that and touched nobody.
      const tapped = () => send(coach, sessionId, [{ enrollmentId: vera.id, status: "absent", markedAt: minutesAgo(10) }]);
      const untouched = () => send(second, sessionId, [{ enrollmentId: vera.id, status: "present", markedAt: defaultMarkDate(opened) }]);
      const results = absenceFirst ? [await tapped(), await untouched()] : [await untouched(), await tapped()];
      expect(results.flat()).toEqual(outcomes);
      const after = (await day(mine.academy.owner, [sessionId])).find(({ id }) => id === sessionId)!;
      expect(after.gymnasts.find(({ id }) => id === vera.id)!.mark).toBe("absent");
    });
  });

  it("tells the direction what waits at all her sites, a manager no money, and a coach nothing", async () => {
    const pending = async (actor: Actor) =>
      getClubPending(await resolveOwnerScope({ userId: actor.userId, organizationId: mine.academy.organizationId, surface: "coach_operations" }));
    const southern = await session(mine.academy, mine.southern, { site: mine.south, day: -1 });
    const manager = await mine.academy.member("manager", mine.north);
    await db.execute(sql`
      insert into zaltyko.member_location_scopes (organization_id, member_id, location_id)
      values (${mine.academy.organizationId}::uuid, ${manager.memberId}::uuid, ${mine.south}::uuid)`);
    const northOnly = await mine.academy.member("manager", mine.north);

    expect(await pending(coach)).toBeNull();
    const owner = (await pending(mine.academy.owner))!;
    expect(owner.owed).toEqual([]);
    // The class of yesterday at the south counts for who has both sites, and only for them.
    expect((await pending(manager))!).toMatchObject({ missingLists: owner.missingLists, owed: null });
    // Today's at the south ends at 21:30: after that it waits too.
    const { rows } = await db.execute(sql`
      select count(*)::int as n from zaltyko.sessions
      where location_id = ${mine.south}::uuid and status = 'scheduled' and ends_at <= now()`);
    expect(rows[0]!.n).toBeGreaterThanOrEqual(1);
    expect((await pending(northOnly))!.missingLists).toBe(owner.missingLists - Number(rows[0]!.n));
    expect((await day(northOnly, [southern])).some(({ id }) => id === southern)).toBe(false);
  });
});
