import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async (request: Request) => ({ id: request.headers.get("x-ci-user")! }) }));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));

import { PUT as changeSlot } from "@/app/api/v1/owner/classes/[classTemplateId]/slot/route";
import { POST as createClass } from "@/app/api/v1/owner/classes/route";
import { db } from "@/db";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getClassChoices, getClubWeek } from "@/modules/scheduling/application/club-week";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;
const data = async (response: Response) => ((await response.json()) as { data: never }).data as Record<string, never>;

describe.skipIf(!disposablePgEnabled)("the week of the club on disposable PostgreSQL", () => {
  let academy: Academy;
  let monday: string;
  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("SEMANA", 2);
    // A whole week still to come, whatever day this runs. Classes start here too:
    // one of today that has already begun is not moved, and the counts would not match.
    const day = new Date(`${academy.today}T00:00:00Z`).getUTCDay() || 7;
    monday = addDays(academy.today, 8 - day);
  });
  beforeEach(() => {
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "true");
  });
  afterEach(() => void vi.unstubAllEnvs());

  const send = (method: string, url: string, actor: Actor, body: object, key = commandKey()) =>
    new Request(`https://zaltyko.test${url}`, {
      method,
      headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": key, "x-ci-user": actor.userId },
      body: JSON.stringify({ organizationId: academy.organizationId, ...body }),
    });
  const create = (body: object = {}, actor: Actor = academy.owner, key?: string) =>
    createClass(
      send("POST", "/api/v1/owner/classes", actor, {
        locationId: academy.locationIds[0], programId: null, name: "Base", capacity: 12, effectiveFrom: monday, effectiveTo: null,
        schedule: [1, 3].map((isoWeekday) => ({ isoWeekday, startsAtLocal: "17:00", endsAtLocal: "18:00" })), ...body,
      }, key)
    );
  const slot = (id: string, from: object, next: object | null, options: { actor?: Actor; key?: string } = {}) =>
    changeSlot(send("PUT", `/api/v1/owner/classes/${id}/slot`, options.actor ?? academy.owner, { slot: from, next }, options.key), {
      params: Promise.resolve({ classTemplateId: id }),
    });
  const MONDAY = { isoWeekday: 1, startsAtLocal: "17:00" };
  const scopeOf = (actor: Actor, locationId?: string) =>
    resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId, locationId, surface: "coach_operations" });
  const week = async (id: string, from = monday) =>
    (await getClubWeek(await scopeOf(academy.owner), { from, to: addDays(from, 6) }, null))
      .filter((item) => item.classTemplateId === id)
      .map((item) => new Intl.DateTimeFormat("es-ES", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(item.startsAt)) + (item.cancelled ? " cancelada" : ""));
  const all = async (id: string) =>
    (await db.execute(sql`
      select id::text, status::text, to_char(starts_at at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI') as at, to_char(ends_at at time zone 'Europe/Madrid', 'HH24:MI') as until
      from zaltyko.sessions where class_template_id = ${id}::uuid order by starts_at`)).rows as Array<{ id: string; status: string; at: string; until: string }>;

  it("creates the class already joined to its group, once", async () => {
    const group = await academy.group("Base 3", { capacity: 14 });
    await academy.existingMembership(group, await academy.athlete("Alma"));
    const key = commandKey();
    const [first, again] = [await create({ groupId: group }, academy.owner, key), await create({ groupId: group }, academy.owner, key)];
    expect([first.status, again.status]).toEqual([201, 201]);
    const { id } = await data(first);
    expect((await data(again)).id).toBe(id);
    const [item] = (await getClubWeek(await scopeOf(academy.owner), { from: monday, to: addDays(monday, 6) }, null)).filter((found) => found.classTemplateId === id);
    // Named after its group, with nobody enrolled until the director confirms.
    expect(item).toMatchObject({ name: "Base 3", gymnasts: 0, slots: 2, cancelled: false });
    const choices = await getClassChoices(await scopeOf(academy.owner));
    expect(choices.groups.find(({ groupId }) => groupId === group)).toMatchObject({ capacity: 14, memberCount: 1, look: item!.look });
  });

  it("writes nothing when the group is of another site or joining is off", async () => {
    const south = await academy.group("Sur", { locationId: academy.locationIds[1] });
    const before = await academy.counts();
    expect((await create({ groupId: south })).status).toBe(422);
    vi.stubEnv("ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED", "false");
    expect((await create({ groupId: await academy.group("Norte") })).status).toBe(503);
    expect(await academy.counts()).toEqual(before);
  });

  it("moves the classes still to come and leaves alone the past, the changed days and who was going", async () => {
    const { id } = (await data(await create())) as { id: string };
    const mine = (await all(id)).filter((item) => item.at.endsWith("17:00"));
    const mondays = mine.filter(({ at }) => new Date(`${at.slice(0, 10)}T00:00:00Z`).getUTCDay() === 1);
    const [first, second] = mondays as [(typeof mondays)[0], (typeof mondays)[0]];
    // The second Monday was changed by hand to 19:00; and there is a class already given.
    await db.execute(sql`update zaltyko.sessions set starts_at = starts_at + interval '2 hours', ends_at = ends_at + interval '2 hours' where id = ${second.id}::uuid`);
    const past = randomUUID();
    await db.execute(sql`
      insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${past}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${id}::uuid, 'scheduled',
        ((${addDays(monday, -14)}::date + time '17:00') at time zone 'Europe/Madrid'), ((${addDays(monday, -14)}::date + time '18:00') at time zone 'Europe/Madrid'))`);
    const key = commandKey();
    const next = { isoWeekday: 2, startsAtLocal: "17:30", endsAtLocal: "19:00" };
    const response = await slot(id, MONDAY, next, { key });
    expect(response.status).toBe(200);
    expect((await data(response)).sessions).toBe(mondays.length - 1);
    // A repeated request changes nothing more.
    expect((await data(await slot(id, MONDAY, next, { key }))).sessions).toBe(mondays.length - 1);

    const after = new Map((await all(id)).map((item) => [item.id, item]));
    expect(after.get(first.id)).toEqual({ id: first.id, status: "scheduled", at: `${addDays(first.at.slice(0, 10), 1)} 17:30`, until: "19:00" });
    expect(after.get(second.id)!.at).toBe(`${second.at.slice(0, 10)} 19:00`);
    expect(after.get(past)!.at.endsWith("17:00")).toBe(true);
    expect(await week(id)).toEqual(["mar, 17:30", "mié, 17:00"]);
    // Only a class at its weekly hours can lead to changing every week.
    const seen = (await getClubWeek(await scopeOf(academy.owner), { from: monday, to: addDays(monday, 13) }, null)).filter((item) => item.classTemplateId === id);
    expect(seen.map(({ weekly }) => weekly)).toEqual([true, true, false, true]);
    // The old slot is no longer there to change, and the two days cannot overlap.
    expect((await slot(id, MONDAY, next)).status).toBe(409);
    expect((await slot(id, { isoWeekday: 2, startsAtLocal: "17:30" }, { isoWeekday: 3, startsAtLocal: "17:30", endsAtLocal: "18:30" })).status).toBe(422);
  });

  it("takes a day away without leaving cancelled classes in sight, and never the only one", async () => {
    const { id } = (await data(await create())) as { id: string };
    const total = (await all(id)).length;
    expect(await data(await slot(id, MONDAY, null))).toMatchObject({ firstOn: null, keptOn: null });
    expect(await week(id)).toEqual(["mié, 17:00"]);
    expect(await all(id)).toHaveLength(total);
    const last = await slot(id, { isoWeekday: 3, startsAtLocal: "17:00" }, null);
    expect([last.status, ((await last.json()) as { detail: string }).detail]).toEqual([409, expect.stringContaining("único día")]);
    // A class cancelled on its own day does show.
    const [wednesday] = (await all(id)).filter((item) => item.status === "scheduled" && item.at >= monday);
    await db.execute(sql`update zaltyko.sessions set status = 'cancelled', cancellation_reason = 'Fiesta' where id = ${wednesday!.id}::uuid`);
    expect(await week(id)).toEqual(["mié, 17:00 cancelada"]);
  });

  it("can go back to a day it left: the empty places do not count as cancelled classes", async () => {
    const { id } = (await data(await create())) as { id: string };
    const live = async () => (await all(id)).filter(({ status }) => status === "scheduled").length;
    const before = await live();
    await slot(id, { isoWeekday: 3, startsAtLocal: "17:00" }, null);
    const mondays = await live();
    const back = await data(await slot(id, MONDAY, { isoWeekday: 3, startsAtLocal: "17:00", endsAtLocal: "18:00" }));
    expect(await week(id)).toEqual(["mié, 17:00"]);
    expect([back.sessions, await live()]).toEqual([mondays, mondays]);
    expect(mondays).toBeLessThan(before);
    // And a day the club did cancel stays so.
    const [first] = (await all(id)).filter((item) => item.status === "scheduled" && item.at >= monday);
    await db.execute(sql`update zaltyko.sessions set status = 'cancelled', cancellation_reason = 'Fiesta' where id = ${first!.id}::uuid`);
    await slot(id, { isoWeekday: 3, startsAtLocal: "17:00" }, { isoWeekday: 2, startsAtLocal: "17:00", endsAtLocal: "18:00" });
    expect((await all(id)).find((item) => item.id === first!.id)).toMatchObject({ status: "cancelled", at: first!.at });
  });

  it("keeps the class of this week whose new hour has passed, and says which", async () => {
    // Tomorrow's class goes to a day of this week that is over, or to today at midnight.
    const tomorrow = addDays(academy.today, 1);
    const iso = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
    const from = { isoWeekday: iso(tomorrow), startsAtLocal: "23:00" };
    const { id } = (await data(await create({ effectiveFrom: academy.today, schedule: [{ ...from, endsAtLocal: "23:30" }] }))) as { id: string };
    const next = { isoWeekday: 1, startsAtLocal: "00:00", endsAtLocal: "00:30" };
    const result = (await data(await slot(id, from, next))) as unknown as { firstOn: string; keptOn: string | null };
    const rows = (await all(id)).filter(({ status }) => status === "scheduled");
    if (iso(tomorrow) === 1) return expect(result.keptOn).toBeNull();
    expect(result.keptOn).toBe(tomorrow);
    expect(rows[0]!.at).toBe(`${tomorrow} 23:00`);
    expect(result.firstOn).toBe(rows[1]!.at.slice(0, 10));
    expect(rows.slice(1).every(({ at }) => iso(at.slice(0, 10)) === 1 && at.endsWith("00:00"))).toBe(true);
  });

  it("leaves alone a day whose end was changed on its own", async () => {
    const { id } = (await data(await create())) as { id: string };
    const [first] = (await all(id)).filter(({ at }) => new Date(`${at.slice(0, 10)}T00:00:00Z`).getUTCDay() === 1);
    await db.execute(sql`update zaltyko.sessions set ends_at = ends_at + interval '30 minutes' where id = ${first!.id}::uuid`);
    await slot(id, MONDAY, { isoWeekday: 1, startsAtLocal: "17:00", endsAtLocal: "19:00" });
    const after = await all(id);
    expect(after.find((item) => item.id === first!.id)!.until).toBe("18:30");
    expect(after.filter((item) => item.until === "19:00").length).toBeGreaterThan(10);
  });

  it("does not put two classes on a day that already has its own at the new hour", async () => {
    const { id } = (await data(await create())) as { id: string };
    const [first] = (await all(id)).filter(({ at }) => new Date(`${at.slice(0, 10)}T00:00:00Z`).getUTCDay() === 1);
    await db.execute(sql`
      insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
      select organization_id, location_id, class_template_id, 'scheduled', starts_at + interval '1 hour', ends_at + interval '1 hour' from zaltyko.sessions where id = ${first!.id}::uuid`);
    expect((await slot(id, MONDAY, { isoWeekday: 1, startsAtLocal: "18:00", endsAtLocal: "19:00" })).status).toBe(200);
    const that = (await all(id)).filter(({ at }) => at.startsWith(first!.at.slice(0, 10)));
    expect(that.map(({ status, at }) => [status, at.slice(11)])).toEqual([["cancelled", "17:00"], ["scheduled", "18:00"]]);
  });

  it("has no more weeks to change in a class that is closed", async () => {
    const { id } = (await data(await create({ name: "Cerrada" }))) as unknown as { id: string };
    const seen = async () => (await getClubWeek(await scopeOf(academy.owner), { from: monday, to: addDays(monday, 6) }, null)).filter((item) => item.classTemplateId === id);
    expect((await seen()).map(({ weekly, slots }) => [weekly, slots])).toEqual([[true, 2], [true, 2]]);
    await db.execute(sql`update zaltyko.class_templates set effective_from = current_date - 7, effective_to = current_date where id = ${id}::uuid`);
    expect((await seen()).map(({ weekly, slots }) => [weekly, slots])).toEqual([[false, 0], [false, 0]]);
  });

  it("is only for the direction of the site, and off with the redesign", async () => {
    const { id } = (await data(await create())) as { id: string };
    const next = { isoWeekday: 1, startsAtLocal: "18:00", endsAtLocal: "19:00" };
    const coach = await academy.member("coach", academy.locationIds[0]);
    const south = await academy.member("manager", academy.locationIds[1]);
    const outsider = (await seedAcademy("SEMANA OTRA")).owner;
    const before = await all(id);
    expect((await slot(id, MONDAY, next, { actor: coach })).status).toBe(403);
    // As if it did not exist.
    expect((await slot(id, MONDAY, next, { actor: south })).status).toBe(404);
    expect([403, 404]).toContain((await slot(id, MONDAY, next, { actor: outsider })).status);
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "false");
    expect((await slot(id, MONDAY, next)).status).toBe(503);
    expect(await all(id)).toEqual(before);
  });
});
