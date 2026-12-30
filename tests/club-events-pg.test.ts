/**
 * Events between clubs on a disposable PostgreSQL (ADR-0038). It is the first place where one club reads something of
 * another, so what matters here is what each side can NOT see or do.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { actAsJoined, clubsThatMayJoin, getJoined, joinEvent, listJoined, readPoster } from "@/modules/club-events/application/joined";
import { actOnEvent, createEvent, eventActionSchema, downloadList, getOrganised, listOrganised, updateEvent } from "@/modules/club-events/application/organiser";
import { eraseEventNames } from "@/modules/club-events/application/purge";
import { isClubEventsStorageAvailable, resolveEventActor } from "@/modules/club-events/application/shared";
import { createEventSchema, DATA_CONFIRM_VERSION, type EventPosterInput } from "@/modules/club-events/domain/club-event";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const file = (name: string) => readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8");
const refused = (code: string) => expect.objectContaining({ code });
/** The day in Madrid, as the clubs of these tests have it: in UTC it is still yesterday for an hour or two after midnight. */
const inDays = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(Date.now() + days * 86_400_000);
const one = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows[0] as Record<string, never>;

describe.skipIf(!disposablePgEnabled)("Events between clubs on disposable PostgreSQL", () => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
  const undo: string[] = [];

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    for (const [table, candidate, all] of [
      ["zaltyko.coach_accounts", "20261224170000_coach_accounts_candidate.sql", "zaltyko.coach_plans, zaltyko.coach_accounts"],
      ["zaltyko.club_checks", "20261224200000_coach_profile_candidate.sql", "zaltyko.coach_profile_entries, zaltyko.club_checks"],
      [
        "zaltyko.club_events",
        "20261228180000_club_events_candidate.sql",
        "zaltyko.club_event_scores, zaltyko.club_event_entries, zaltyko.club_event_clubs, zaltyko.club_event_changes, zaltyko.club_event_categories, zaltyko.club_events",
      ],
    ]) {
      if ((await one(sql`select to_regclass(${table}) is not null as there`)).there) continue;
      await db.execute(sql.raw(file(candidate)));
      undo.push(all);
    }
  });
  afterAll(async () => {
    for (const all of undo.reverse()) await db.execute(sql.raw(`drop table ${all}`));
    vi.unstubAllEnvs();
  });

  async function club(label: string, checked = false) {
    const academy = await seedAcademy(label);
    const { organizationId } = academy;
    const name = `CI group classes ${label}`;
    const owner = await academy.member("owner");
    if (checked) await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organizationId}::uuid, ${name})`);
    const actor = await resolveEventActor({ userId: owner.userId, organizationId, write: true });
    const gymnast = async (givenName: string, born: string | null = "2015-04-03") => {
      const id = await academy.athlete(givenName, `De ${label}`);
      if (born) {
        await db.execute(sql`update zaltyko.people p set date_of_birth=${born}::date from zaltyko.athletes a where a.id=${id}::uuid and p.id=a.person_id`);
      }
      return id;
    };
    return { ...academy, name, owner, actor, gymnast };
  }
  type Club = Awaited<ReturnType<typeof club>>;

  const poster = (extra: Partial<EventPosterInput> = {}): EventPosterInput => ({
    kind: "friendly",
    discipline: "gr",
    title: "Amistoso de invierno",
    startsOn: inDays(20),
    endsOn: inDays(20),
    startsAt: "10:00",
    place: "Pabellón de prueba",
    closesOn: inDays(10),
    priceCents: 1200,
    teamPriceCents: null,
    places: null,
    clubPlaces: null,
    asksJudge: false,
    details: null,
    contact: null,
    categories: [
      { name: "Alevín", bornFrom: 2014, bornTo: 2016, places: null, programme: ["Suelo", "Salto"], ranked: true },
      { name: "Infantil", bornFrom: 2011, bornTo: 2013, places: null, programme: [], ranked: true },
    ],
    ...extra,
  });
  const opens = async (organiser: Club, extra: Partial<EventPosterInput> = {}) => {
    const id = await createEvent(organiser.actor, { ...poster(extra), clientRequestId: randomUUID() });
    return { id, token: (await getOrganised(organiser.actor, id)).linkToken! };
  };
  const confirm = (organiser: Club) => ({ version: DATA_CONFIRM_VERSION, organiser: organiser.name });
  /** Joins by the link and sends these gymnasts to the first category. */
  const joins = async (guest: Club, organiser: Club, token: string, athletes: string[], category = 0) => {
    const participation = await joinEvent(guest.actor, { token });
    const { categories } = await getJoined(guest.actor, participation);
    if (athletes.length) {
      await actAsJoined(guest.actor, participation, {
        action: "send",
        organizationId: guest.organizationId,
        confirm: confirm(organiser),
        coachId: null,
        team: null,
        gymnasts: athletes.map((athleteId) => ({ athleteId, categoryId: categories[category].id, birthYear: null })),
      });
    }
    return participation;
  };
  const accept = async (organiser: Club, eventId: string, action: "accept" | "refuse" = "accept") => {
    const { clubs } = await getOrganised(organiser.actor, eventId);
    const entries = clubs.flatMap((guest) => guest.entries).filter(({ status }) => status === "sent").map(({ id, revision }) => ({ id, revision }));
    await actOnEvent(organiser.actor, eventId, { action, organizationId: organiser.organizationId, entries });
  };
  const change = async (guest: Club, participation: string, action: "withdraw" | "forget" | "correct") => {
    const [entry] = (await getJoined(guest.actor, participation)).entries;
    await actAsJoined(guest.actor, participation, { action, organizationId: guest.organizationId, entryId: entry.id, revision: entry.revision });
  };
  const moves = (eventId: string, days: number) =>
    db.execute(sql`update zaltyko.club_events set starts_on=starts_on+${days}::int, ends_on=ends_on+${days}::int, closes_on=closes_on+${days}::int where id=${eventId}::uuid`);
  const stored = async (eventId: string) =>
    JSON.stringify((await db.execute(sql`select n.* from zaltyko.club_event_entries n where n.event_id=${eventId}::uuid`)).rows);

  const joinedOf = async (guest: Club, eventId: string) =>
    String((await one(sql`select id::text from zaltyko.club_event_clubs where event_id=${eventId}::uuid and organization_id=${guest.organizationId}::uuid`)).id);

  it("is closed to direct clients, and off without the switch", async () => {
    expect(await isClubEventsStorageAvailable()).toBe(true);
    const reach = await one(sql`select bool_or(has_table_privilege(r.rolname, c.oid, 'select,insert,update,delete')) as any
      from pg_class c cross join pg_roles r where c.relname like 'club_event%' and c.relkind='r' and r.rolname in ('anon','authenticated','service_role')`);
    expect(reach.any).toBe(false);
    const home = await club("EV APAGADO", true);
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "false");
    await expect(resolveEventActor({ userId: home.owner.userId, organizationId: home.organizationId })).rejects.toEqual(refused("NOT_FOUND"));
    expect(await readPoster("a".repeat(43))).toBeNull();
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "true");
  });

  it("a club never reads the entries of another one, by any way", async () => {
    const [organiser, first, second] = await Promise.all([club("EV CASA", true), club("EV UNO"), club("EV DOS")]);
    const { id, token } = await opens(organiser);
    const mine = await joins(first, organiser, token, [await first.gymnast("Ana")]);
    const theirs = await joins(second, organiser, token, [await second.gymnast("Berta")]);

    const seen = JSON.stringify(await getJoined(first.actor, mine));
    expect(seen).toContain("Ana");
    for (const secret of ["Berta", second.name, second.organizationId, organiser.organizationId]) expect(seen).not.toContain(secret);
    expect(JSON.stringify(await listJoined(first.actor))).not.toContain(second.name);
    await expect(getJoined(first.actor, theirs)).rejects.toEqual(refused("NOT_FOUND"));
    await expect(getOrganised(first.actor, id)).rejects.toEqual(refused("NOT_FOUND"));
    await expect(downloadList(first.actor, id)).rejects.toEqual(refused("NOT_FOUND"));
    const [entry] = (await getJoined(second.actor, theirs)).entries;
    for (const [participation, code] of [[mine, "NOT_FOUND"], [theirs, "NOT_FOUND"]] as const) {
      await expect(
        actAsJoined(first.actor, participation, { action: "forget", organizationId: first.organizationId, entryId: entry.id, revision: entry.revision })
      ).rejects.toEqual(refused(code));
    }
    await expect(actOnEvent(first.actor, id, { action: "cancel", organizationId: first.organizationId })).rejects.toEqual(refused("NOT_FOUND"));

    // The poster is what a poster says, and the organiser never gets who she is in her club.
    const link = JSON.stringify(await readPoster(token));
    for (const secret of ["Ana", "Berta", first.name, second.name, organiser.organizationId, id]) expect(link).not.toContain(secret);
    const list = JSON.stringify(await getOrganised(organiser.actor, id));
    expect(list).toContain("Berta");
    const athletes = await db.execute(sql`select id::text from zaltyko.athletes where organization_id in (${first.organizationId}::uuid, ${second.organizationId}::uuid)`);
    for (const { id: athlete } of athletes.rows) expect(list).not.toContain(String(athlete));
  });

  it("only a club that Zaltyko has checked opens an event, and without the check nobody reads names", async () => {
    const [unknown, organiser, guest] = await Promise.all([club("EV SIN MIRAR"), club("EV MIRADO", true), club("EV INVITADO")]);
    await expect(createEvent(unknown.actor, { ...poster(), clientRequestId: randomUUID() })).rejects.toEqual(refused("FEATURE_NOT_AVAILABLE"));

    const { id, token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, [await guest.gymnast("Celia")]);
    // Another name: it keeps what it has and receives nothing new.
    await db.execute(sql`update zaltyko.organizations set name=${`${organiser.name} BIS`} where id=${organiser.organizationId}::uuid`);
    expect(await readPoster(token)).toBeNull();
    expect(JSON.stringify(await getOrganised(organiser.actor, id))).toContain("Celia");
    const { categories } = await getJoined(guest.actor, participation);
    const more = { action: "send" as const, organizationId: guest.organizationId, coachId: null, team: null, gymnasts: [{ athleteId: await guest.gymnast("Dora"), categoryId: categories[0].id, birthYear: null }] };
    await expect(actAsJoined(guest.actor, participation, { ...more, confirm: null })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    // Without the check: no link, no names, no file.
    await db.execute(sql`delete from zaltyko.club_checks where organization_id=${organiser.organizationId}::uuid`);
    const bare = await getOrganised(organiser.actor, id);
    expect(JSON.stringify(bare)).not.toContain("Celia");
    expect(bare.clubs[0].entries).toHaveLength(1);
    await expect(downloadList(organiser.actor, id)).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    await expect(joinEvent(unknown.actor, { token })).rejects.toEqual(refused("NOT_FOUND"));
    expect((await getJoined(guest.actor, participation)).entries[0].name).toContain("Celia");
  });

  it("asks for the whole club: no coach, no one-site person, no suspended one, and the coordination only reads", async () => {
    const organiser = await club("EV PERMISOS", true);
    const { id } = await opens(organiser);
    const { organizationId } = organiser;
    const [coach, oneSite, manager, gone] = await Promise.all([
      organiser.member("coach"),
      organiser.member("admin", organiser.locationIds[0]),
      organiser.member("manager"),
      organiser.member("owner"),
    ]);
    for (const { userId } of [coach, oneSite]) {
      await expect(resolveEventActor({ userId, organizationId })).rejects.toEqual(refused("FORBIDDEN"));
    }
    const reader = await resolveEventActor({ userId: manager.userId, organizationId });
    expect(reader.mayWrite).toBe(false);
    expect((await getOrganised(reader, id)).linkToken).toBeNull();
    await expect(resolveEventActor({ userId: manager.userId, organizationId, write: true })).rejects.toEqual(refused("FORBIDDEN"));
    await db.execute(sql`update zaltyko.organization_members set status='suspended' where id=${gone.memberId}::uuid`);
    await expect(resolveEventActor({ userId: gone.userId, organizationId })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });
    await db.execute(sql`update zaltyko.organizations set status='suspended' where id=${organizationId}::uuid`);
    await expect(resolveEventActor({ userId: organiser.owner.userId, organizationId })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });
  });

  it("the link offers only the clubs that she may enter, by name and nothing else", async () => {
    const home = await club("EV PUERTA");
    const mine = async (role: "owner" | "admin" | "manager" | "coach") => clubsThatMayJoin((await home.member(role)).userId);
    const offered = [{ id: home.organizationId, name: home.name }];
    expect(await clubsThatMayJoin(home.owner.userId)).toEqual(offered);
    expect(await mine("admin")).toEqual(offered);
    expect(await mine("manager")).toEqual([]);
    expect(await mine("coach")).toEqual([]);
    expect(await clubsThatMayJoin(randomUUID())).toEqual([]);
    await db.execute(sql`update zaltyko.organization_members set location_scope_mode='selected' where organization_id=${home.organizationId}::uuid and user_id=${home.owner.userId}::uuid`);
    expect(await clubsThatMayJoin(home.owner.userId)).toEqual([]);
  });

  it("an old link, a cancelled event and the day after answer the same; who had joined still enters", async () => {
    const [organiser, guest, late] = await Promise.all([club("EV ENLACE", true), club("EV ENTRA"), club("EV TARDE")]);
    const { id, token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, []);
    const act = (action: "new_link" | "stop_link" | "cancel") => actOnEvent(organiser.actor, id, { action, organizationId: organiser.organizationId });
    await act("new_link");
    expect(await readPoster(token)).toBeNull();
    await expect(joinEvent(late.actor, { token })).rejects.toEqual(refused("NOT_FOUND"));
    const fresh = (await getOrganised(organiser.actor, id)).linkToken!;
    expect(await readPoster(fresh)).not.toBeNull();
    await act("stop_link");
    expect(await readPoster(fresh)).toBeNull();
    expect((await getJoined(guest.actor, participation)).poster.title).toBe("Amistoso de invierno");

    await act("new_link");
    const last = (await getOrganised(organiser.actor, id)).linkToken!;
    await moves(id, -21);
    expect(await readPoster(last)).toBeNull();
    await expect(joinEvent(late.actor, { token: last })).rejects.toEqual(refused("NOT_FOUND"));
    await moves(id, 21);
    await act("cancel");
    expect(await readPoster(last)).toBeNull();
    expect((await getJoined(guest.actor, participation)).status).toBe("cancelled");
    expect((await getJoined(guest.actor, participation)).changes[0].changes).toEqual([{ field: "status", before: "open", after: "cancelled" }]);
  });

  it("refuses a gymnast, a category or a coach of somebody else, in the service and in the database", async () => {
    const [organiser, guest, other] = await Promise.all([club("EV AJENO", true), club("EV MIO"), club("EV SUYO")]);
    const { id, token } = await opens(organiser);
    const elsewhere = await opens(organiser, { title: "Otro" });
    const participation = await joins(guest, organiser, token, []);
    const [mine, foreign] = [(await getJoined(guest.actor, participation)).categories[0].id, (await getOrganised(organiser.actor, elsewhere.id)).categories[0].id];
    const [hers, theirs] = [await guest.gymnast("Eva"), await other.gymnast("Flor")];
    const send = (athleteId: string, categoryId: string, coachId: string | null = null) =>
      actAsJoined(guest.actor, participation, { action: "send", organizationId: guest.organizationId, confirm: confirm(organiser), coachId, gymnasts: [{ athleteId, categoryId, birthYear: null }] });
    await expect(send(theirs, mine)).rejects.toEqual(refused("VERSION_CONFLICT"));
    await expect(send(hers, foreign)).rejects.toEqual(refused("VERSION_CONFLICT"));
    await expect(send(hers, mine, randomUUID())).rejects.toEqual(refused("VERSION_CONFLICT"));
    const insert = (athlete: string, category: string) =>
      db.execute(sql`insert into zaltyko.club_event_entries (organization_id, event_id, event_club_id, category_id, athlete_id, given_name, family_name, birth_year)
        values (${guest.organizationId}::uuid, ${id}::uuid, ${participation}::uuid, ${category}::uuid, ${athlete}::uuid, 'X', 'Y', 2015)`);
    await expect(insert(theirs, mine)).rejects.toThrow();
    await expect(insert(hers, foreign)).rejects.toThrow();
    expect(await stored(id)).toBe("[]");
  });

  it("does not send a name before the direction confirms it, and asks again when the organiser is called another way", async () => {
    const [organiser, guest] = await Promise.all([club("EV CONFIRMA", true), club("EV PERMISO")]);
    const { token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, []);
    const { categories } = await getJoined(guest.actor, participation);
    const send = async (confirmation: { version: string; organiser: string } | null, name: string) =>
      actAsJoined(guest.actor, participation, { action: "send", organizationId: guest.organizationId, confirm: confirmation, coachId: null, team: null, gymnasts: [{ athleteId: await guest.gymnast(name), categoryId: categories[0].id, birthYear: null }] });
    await expect(send(null, "Gala")).rejects.toEqual(refused("INVALID_RELATION"));
    await expect(send({ version: DATA_CONFIRM_VERSION, organiser: "Otro club" }, "Gala")).rejects.toEqual(refused("VERSION_CONFLICT"));
    await send(confirm(organiser), "Gala");
    await send(null, "Hada");
    const renamed = `${organiser.name} NUEVO`;
    await db.execute(sql`update zaltyko.organizations set name=${renamed} where id=${organiser.organizationId}::uuid`);
    await db.execute(sql`update zaltyko.club_checks set checked_name=${renamed} where organization_id=${organiser.organizationId}::uuid`);
    expect((await getJoined(guest.actor, participation)).confirmed).toBe(false);
    await expect(send(null, "Irene")).rejects.toEqual(refused("INVALID_RELATION"));
    await send({ version: DATA_CONFIRM_VERSION, organiser: renamed }, "Irene");
    const who = await one(sql`select confirmed_by_member_id::text as member, confirmed_organiser as organiser from zaltyko.club_event_clubs where id=${participation}::uuid`);
    expect(who).toEqual({ member: guest.owner.memberId, organiser: renamed });
  });

  it("the last place goes to one, whoever asks at the same time, and accepting does not take one that changed", async () => {
    const [organiser, first, second] = await Promise.all([club("EV PLAZAS", true), club("EV A"), club("EV B")]);
    const { id, token } = await opens(organiser, { places: 1 });
    const [one_, two] = [await joins(first, organiser, token, [await first.gymnast("Jara")]), await joins(second, organiser, token, [await second.gymnast("Kira")])];
    const { clubs } = await getOrganised(organiser.actor, id);
    const decide = (entries: { id: string; revision: number }[]) =>
      actOnEvent(organiser.actor, id, { action: "accept", organizationId: organiser.organizationId, entries: entries.map(({ id: entry, revision }) => ({ id: entry, revision })) });
    const both = await Promise.allSettled(clubs.map(({ entries }) => decide(entries)));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((both.find(({ status }) => status === "rejected") as PromiseRejectedResult).reason).toEqual(refused("CAPACITY_FULL"));
    // She learns nothing of it: sending is not refused, and nothing says that it is full.
    const { id: category } = (await getJoined(first.actor, one_)).categories[0];
    await actAsJoined(first.actor, one_, { action: "send", organizationId: first.organizationId, confirm: null, coachId: null, team: null, gymnasts: [{ athleteId: await first.gymnast("Lola"), categoryId: category, birthYear: null }] });
    await expect(updateEvent(organiser.actor, id, { ...poster({ places: 1 }), categories: (await getOrganised(organiser.actor, id)).categories.map((c, i) => ({ ...c, places: i === 0 ? 1 : null })), revision: 1 })).resolves.toBeUndefined();

    // What she looked at is no longer so: one was withdrawn, and one arrived afterwards.
    const before = (await getOrganised(organiser.actor, id)).clubs.flatMap(({ entries }) => entries).filter(({ status }) => status === "sent");
    const target = (await getJoined(second.actor, two)).entries[0];
    await actAsJoined(second.actor, two, { action: "withdraw", organizationId: second.organizationId, entryId: target.id, revision: target.revision });
    if (before.some(({ id: entry }) => entry === target.id)) await expect(decide(before)).rejects.toEqual(refused("VERSION_CONFLICT"));
    const race = await Promise.allSettled([
      actOnEvent(organiser.actor, id, { action: "new_link", organizationId: organiser.organizationId }),
      joinEvent((await club("EV C")).actor, { token }),
    ]);
    expect(race[0].status).toBe("fulfilled");
  });

  it("two people of a club join once, and nobody sends after the closing day", async () => {
    const [organiser, guest] = await Promise.all([club("EV DOBLE", true), club("EV PAREJA")]);
    const { id, token } = await opens(organiser);
    const partner = await guest.member("admin");
    const other = await resolveEventActor({ userId: partner.userId, organizationId: guest.organizationId, write: true });
    const [a, b] = await Promise.all([joinEvent(guest.actor, { token }), joinEvent(other, { token })]);
    expect(a).toBe(b);
    const { categories } = await getJoined(guest.actor, a);
    const send = async (name: string) =>
      actAsJoined(guest.actor, a, { action: "send", organizationId: guest.organizationId, confirm: confirm(organiser), coachId: null, team: null, gymnasts: [{ athleteId: await guest.gymnast(name), categoryId: categories[0].id, birthYear: null }] });
    await send("Mara");
    await db.execute(sql`update zaltyko.club_events set closes_on=current_date-1 where id=${id}::uuid`);
    await expect(send("Nora")).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    await expect(joinEvent((await club("EV FUERA")).actor, { token })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    // After it she stays crossed out, until her club empties her name.
    await accept(organiser, id);
    await change(guest, a, "withdraw");
    expect((await getOrganised(organiser.actor, id)).clubs[0].entries[0]).toMatchObject({ status: "withdrawn", givenName: "Mara" });
    await change(guest, a, "forget");
    expect((await getOrganised(organiser.actor, id)).clubs[0].entries[0]).toMatchObject({ status: "withdrawn", givenName: null, birthYear: null });
    expect(await stored(id)).not.toContain("Mara");
  });

  it("in time a withdrawal leaves nothing, and a refused one is only for her club", async () => {
    const [organiser, guest] = await Promise.all([club("EV BAJAS", true), club("EV RETIRA")]);
    const { id, token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, [await guest.gymnast("Olga")]);
    await accept(organiser, id, "refuse");
    expect((await getOrganised(organiser.actor, id)).clubs[0].entries).toEqual([]);
    expect((await getJoined(guest.actor, participation)).entries[0]).toMatchObject({ status: "refused", name: expect.stringContaining("Olga") });
    await change(guest, participation, "withdraw");
    expect(await stored(id)).toBe("[]");
  });

  it("a corrected file is sent with one press, and another year waits again", async () => {
    const [organiser, guest] = await Promise.all([club("EV CORRIGE", true), club("EV FICHA")]);
    const { id, token } = await opens(organiser);
    const athlete = await guest.gymnast("Petra");
    const participation = await joins(guest, organiser, token, [athlete]);
    await accept(organiser, id);
    const person = sql`(select person_id from zaltyko.athletes where id=${athlete}::uuid)`;
    await db.execute(sql`update zaltyko.people set family_name='Corregido' where id=${person}`);
    expect((await getJoined(guest.actor, participation)).entries[0].nowSays).toBe("Petra Corregido, 2015");
    await change(guest, participation, "correct");
    expect((await getOrganised(organiser.actor, id)).clubs[0].entries[0]).toMatchObject({ familyName: "Corregido", status: "accepted" });
    await db.execute(sql`update zaltyko.people set date_of_birth='2012-02-02' where id=${person}`);
    await change(guest, participation, "correct");
    expect((await getOrganised(organiser.actor, id)).clubs[0].entries[0]).toMatchObject({ birthYear: 2012, status: "sent" });
    expect((await getJoined(guest.actor, participation)).entries[0].nowSays).toBeNull();
  });

  it("past the date there is no name anywhere, also when the daily run has not come", async () => {
    const [organiser, guest] = await Promise.all([club("EV OLVIDA", true), club("EV PASADO")]);
    const { id, token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, [await guest.gymnast("Queta")]);
    await accept(organiser, id);
    // It was in twenty days: today is the thirty-first after it.
    await moves(id, -51);
    expect(JSON.stringify([await getOrganised(organiser.actor, id), await getJoined(guest.actor, participation)])).not.toContain("Queta");
    expect((await getJoined(guest.actor, participation)).entries).toHaveLength(1);
    await moves(id, 1);
    expect(JSON.stringify(await getOrganised(organiser.actor, id))).toContain("Queta");
    await moves(id, -1);
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "false");
    await eraseEventNames();
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "true");
    const left = await one(sql`select count(*)::int as n, count(given_name)::int as names, count(birth_year)::int as years, count(coach_name)::int as coaches, count(athlete_id)::int as files
      from zaltyko.club_event_entries where event_id=${id}::uuid`);
    expect(left).toEqual({ n: 1, names: 0, years: 0, coaches: 0, files: 0 });
    const said = JSON.stringify((await db.execute(sql`select * from zaltyko.audit_log where organization_id in (${organiser.organizationId}::uuid, ${guest.organizationId}::uuid)`)).rows);
    expect(said).toContain("club_event.entries_sent");
    expect(said).not.toContain("Queta");
    // One that is cancelled does not wait.
    const other = await opens(organiser, { title: "Se cancela" });
    await joins(guest, organiser, other.token, [await guest.gymnast("Rita")]);
    await actOnEvent(organiser.actor, other.id, { action: "cancel", organizationId: organiser.organizationId });
    expect(JSON.stringify(await getOrganised(organiser.actor, other.id))).not.toContain("Rita");
    await eraseEventNames();
    expect(await stored(other.id)).not.toContain("Rita");
  });

  it("a club that goes away takes its side, and erasing a gymnast erases her here", async () => {
    const [organiser, guest, third] = await Promise.all([club("EV CIERRA", true), club("EV SE VA"), club("EV QUEDA")]);
    const { id, token } = await opens(organiser);
    const athlete = await guest.gymnast("Sole");
    await joins(guest, organiser, token, [athlete, await guest.gymnast("Tina")]);
    const stays = await joins(third, organiser, token, [await third.gymnast("Uma")]);
    await db.execute(sql`delete from zaltyko.athletes where id=${athlete}::uuid`);
    expect(await stored(id)).not.toContain("Sole");
    // As the closing of a club does it: by `organization_id` in every table with a key to the clubs, then the club.
    const erase = async (organizationId: string) => {
      const tables = await db.execute(sql`select distinct conrelid::regclass::text as name from pg_constraint
        where contype='f' and confrelid='zaltyko.organizations'::regclass and conrelid::regclass::text like '%club_event%'`);
      for (const { name } of tables.rows) await db.execute(sql.raw(`delete from ${name} where organization_id='${organizationId}'`));
      const left = await one(sql`select (select count(*)::int from zaltyko.club_event_entries where organization_id=${organizationId}::uuid)
        + (select count(*)::int from zaltyko.club_event_clubs where organization_id=${organizationId}::uuid) as n`);
      expect(left.n).toBe(0);
    };
    await erase(guest.organizationId);
    expect((await getOrganised(organiser.actor, id)).clubs.map(({ name }) => name)).toEqual([third.name]);
    // With a confirmation signed by one of its people, an order and scores: nothing of it holds the club back.
    await accept(organiser, id);
    await actOnEvent(organiser.actor, id, eventActionSchema.parse({ organizationId: organiser.organizationId, action: "draw", categoryId: null }));
    const [scored] = (await getOrganised(organiser.actor, id)).clubs.flatMap(({ entries }) => entries);
    await actOnEvent(organiser.actor, id, eventActionSchema.parse({ organizationId: organiser.organizationId, action: "score", scores: [{ entryId: scored!.id, line: 0, score: 9_000 }] }));
    await erase(organiser.organizationId);
    await expect(getJoined(third.actor, stays)).rejects.toEqual(refused("NOT_FOUND"));
    expect(await stored(id)).toBe("[]");
  });

  it("the file has only who is in or was crossed out, cannot run a formula, and says who took it", async () => {
    const [organiser, guest] = await Promise.all([club("EV FICHERO", true), club("EV LISTA")]);
    const { id, token } = await opens(organiser);
    const names = ["=cmd()", "\t+1", "＝2", 'Lía "La; Rápida"'];
    const athletes = [];
    for (const name of names) athletes.push(await guest.gymnast(name));
    const participation = await joins(guest, organiser, token, athletes);
    await accept(organiser, id);
    const { categories } = await getJoined(guest.actor, participation);
    await actAsJoined(guest.actor, participation, { action: "send", organizationId: guest.organizationId, confirm: null, coachId: null, team: null, gymnasts: [{ athleteId: await guest.gymnast("Sin mirar"), categoryId: categories[0].id, birthYear: null }] });
    const text = await downloadList(organiser.actor, id);
    expect(text).not.toContain("Sin mirar");
    for (const cell of text.split(/[;\r\n]+/)) expect(cell).not.toMatch(/^[=+\-@\t＝]/u);
    expect(text).toContain('"Lía ""La; Rápida"""');
    const [last] = (await db.execute(sql`select actor_user_id::text as who, metadata from zaltyko.audit_log where organization_id=${organiser.organizationId}::uuid and action='club_event.list_downloaded'`)).rows;
    expect(last).toEqual({ who: organiser.owner.userId, metadata: { entries: 4 } });
  });

  it("from the poster to the final list, with the changes told and the organiser's own gymnasts", async () => {
    const [organiser, guest] = await Promise.all([club("EV ENTERO", true), club("EV VISITA")]);
    const request = randomUUID();
    const id = await createEvent(organiser.actor, { ...poster(), clientRequestId: request });
    expect(await createEvent(organiser.actor, { ...poster(), clientRequestId: request })).toBe(id);
    const { linkToken, categories, revision } = await getOrganised(organiser.actor, id);
    expect(await readPoster(linkToken!)).toMatchObject({ taking: true, poster: { organiser: organiser.name, organiserCountry: "España", title: "Amistoso de invierno" } });
    const participation = await joins(guest, organiser, linkToken!, [await guest.gymnast("Vera"), await guest.gymnast("Wen")]);
    const own = await joinEvent(organiser.actor, { eventId: id });
    await actAsJoined(organiser.actor, own, { action: "send", organizationId: organiser.organizationId, confirm: confirm(organiser), coachId: null, team: null, gymnasts: [{ athleteId: await organiser.gymnast("Xana"), categoryId: categories[0].id, birthYear: null }] });
    await accept(organiser, id);
    await updateEvent(organiser.actor, id, { ...poster({ startsAt: "11:30", place: "Otro pabellón" }), categories, revision });
    await expect(updateEvent(organiser.actor, id, { ...poster(), categories, revision })).rejects.toEqual(refused("VERSION_CONFLICT"));
    await expect(updateEvent(organiser.actor, id, { ...poster(), categories: [categories[1]], revision: revision + 1 })).rejects.toEqual(refused("INVALID_RELATION"));
    expect((await getJoined(guest.actor, participation)).changes).toMatchObject([
      { changes: [{ field: "startsAt", before: "10:00", after: "11:30" }, { field: "place", before: "Pabellón de prueba", after: "Otro pabellón" }] },
    ]);
    const guests = (await getOrganised(organiser.actor, id)).clubs;
    await actOnEvent(organiser.actor, id, { action: "paid", organizationId: organiser.organizationId, clubId: guests.find(({ own: mine }) => !mine)!.id });
    expect((await getJoined(guest.actor, participation)).paid).toBe(true);
    expect((await listOrganised(organiser.actor)).find((event) => event.id === id)).toMatchObject({ clubs: 2, inside: 3, waiting: 0 });
    expect(await listJoined(guest.actor)).toMatchObject([{ id: participation, organiser: organiser.name, entries: 2 }]);
    expect(await listJoined(organiser.actor)).toEqual([]);
    expect((await downloadList(organiser.actor, id)).trim().split("\r\n")).toHaveLength(4);
    await actOnEvent(organiser.actor, id, { action: "remove_club", organizationId: organiser.organizationId, clubId: participation });
    await expect(getJoined(guest.actor, participation)).rejects.toEqual(refused("NOT_FOUND"));
    expect(await stored(id)).not.toContain("Vera");
  });

  it("one that has begun may last longer, and a category only waits for whom the organiser can see", async () => {
    const [organiser, guest] = await Promise.all([club("EV ENMARCHA", true), club("EV VISITA")]);
    const { id, token } = await opens(organiser);
    await joins(guest, organiser, token, [await guest.gymnast("Alma")]);
    await accept(organiser, id, "refuse");
    const now = await getOrganised(organiser.actor, id);
    // The only one in it was refused: she does not see her, so she could not know why it stays.
    await updateEvent(organiser.actor, id, { ...poster(), revision: now.revision, categories: [now.categories[1]!] });
    expect((await getOrganised(organiser.actor, id)).categories.map(({ name }) => name)).toEqual(["Infantil"]);

    await moves(id, -21);
    const begun = await getOrganised(organiser.actor, id);
    expect(begun.over).toBe(true);
    await moves(id, 1);
    const today = await getOrganised(organiser.actor, id);
    const same = { ...poster(), ...today.poster, categories: today.categories, revision: today.revision };
    const { organiser: _name, currency: _currency, ...said } = same;
    await updateEvent(organiser.actor, id, { ...said, endsOn: inDays(2) });
    expect((await getOrganised(organiser.actor, id)).poster.endsOn).toBe(inDays(2));
    await expect(updateEvent(organiser.actor, id, { ...said, revision: today.revision + 1, startsOn: inDays(-3), endsOn: inDays(2), closesOn: inDays(-4) })).rejects.toEqual(refused("INVALID_DATE_RANGE"));
  });

  it("a club that arrives later does not read that something had changed for somebody before", async () => {
    const [organiser, first, second] = await Promise.all([club("EV CAMBIOS", true), club("EV PRIMERO"), club("EV SEGUNDO")]);
    const { id, token } = await opens(organiser);
    const early = await joins(first, organiser, token, []);
    const { revision, categories } = await getOrganised(organiser.actor, id);
    await updateEvent(organiser.actor, id, { ...poster({ place: "Otro sitio" }), categories, revision });
    const late = await joins(second, organiser, token, []);
    expect((await getJoined(first.actor, early)).changes).toHaveLength(1);
    expect((await getJoined(second.actor, late)).changes).toEqual([]);
    expect((await getOrganised(organiser.actor, id)).changes).toHaveLength(1);
  });

  it("the daily run fails out loud when the tables are not the expected ones", async () => {
    await db.execute(sql`alter table zaltyko.club_event_entries rename column coach_name to coach`);
    try {
      expect(await isClubEventsStorageAvailable()).toBe(false);
      const organiser = await seedAcademy("EV LIMPIEZA");
      await db.execute(sql`insert into zaltyko.club_events (organization_id, kind, title, starts_on, ends_on, time_zone, place, closes_on, currency, status, client_request_id)
        values (${organiser.organizationId}::uuid, 'show', 'Vieja', current_date-90, current_date-90, 'Europe/Madrid', 'Casa', current_date-90, 'EUR', 'open', ${randomUUID()}::uuid)`);
      await expect(eraseEventNames()).rejects.toThrow();
    } finally {
      await db.execute(sql`alter table zaltyko.club_event_entries rename column coach to coach_name`);
    }
    expect((await eraseEventNames()).events).toBeGreaterThan(0);
  });

  const act = (organiser: Club, id: string, command: Record<string, unknown>) =>
    actOnEvent(organiser.actor, id, eventActionSchema.parse({ organizationId: organiser.organizationId, ...command }));
  const sends = async (guest: Club, organiser: Club, participation: string, athletes: string[], team: string | null = null) => {
    const { categories } = await getJoined(guest.actor, participation);
    await actAsJoined(guest.actor, participation, {
      action: "send", organizationId: guest.organizationId, confirm: confirm(organiser), coachId: null, team,
      gymnasts: athletes.map((athleteId) => ({ athleteId, categoryId: categories[0]!.id, birthYear: null })),
    });
  };

  it("a club reads when its own pass and how they did, once each thing is published, and nothing of the others", async () => {
    const [organiser, first, second] = await Promise.all([club("EV ORDEN", true), club("EV LUNA"), club("EV MAR")]);
    const { id, token } = await opens(organiser);
    const mine = await joins(first, organiser, token, []);
    await sends(first, organiser, mine, [await first.gymnast("Alma"), await first.gymnast("Bruna")], "Conjunto A");
    await sends(first, organiser, mine, [await first.gymnast("Carla")]);
    const theirs = await joins(second, organiser, token, [await second.gymnast("Secreta"), await second.gymnast("Oculta")]);
    await accept(organiser, id);
    const looks = async () => (await getJoined(first.actor, mine)).entries.map(({ name, passes, result }) => ({ name: name!.split(" ")[0], passes, result }));
    const inside = async () => (await getOrganised(organiser.actor, id)).clubs.flatMap(({ entries }) => entries);

    await expect(act(organiser, id, { action: "publish_order" })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    await act(organiser, id, { action: "schedule", categories: [{ id: (await getOrganised(organiser.actor, id)).categories[0]!.id, passesOn: inDays(20), passesAt: "10:30" }] });
    await act(organiser, id, { action: "draw", categoryId: null });
    // The team is one: four numbers for five gymnasts.
    expect([...new Set((await inside()).map(({ order }) => order))].sort()).toEqual([1, 2, 3, 4]);
    // Drawn, but not published: nobody else reads anything, not even the hour.
    expect((await looks()).every(({ passes, result }) => passes === null && result === null)).toBe(true);
    expect((await getJoined(first.actor, mine)).categories[0]!.passesAt).toBeNull();
    expect((await readPoster(token))!.poster.categories[0]!.passesAt).toBeNull();

    const carla = (await inside()).find(({ givenName }) => givenName === "Carla")!;
    await act(organiser, id, { action: "move", entryId: carla.id, to: 1 });
    expect((await inside()).find(({ givenName }) => givenName === "Carla")!.order).toBe(1);
    expect([...new Set((await inside()).map(({ order }) => order))].sort()).toEqual([1, 2, 3, 4]);
    await act(organiser, id, { action: "publish_order" });
    const alma = (await looks()).find(({ name }) => name === "Alma")!;
    expect((await looks()).find(({ name }) => name === "Carla")!.passes).toEqual({ order: 1, of: 4, group: null, place: 1, startsWith: null });
    expect((await looks()).find(({ name }) => name === "Bruna")!.passes).toEqual(alma.passes);
    expect((await getJoined(first.actor, mine)).categories[0]!.passesAt).toBe("10:30");
    await expect(act(organiser, id, { action: "draw", categoryId: null })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));

    // Whoever is accepted later goes last, and nobody's number changes.
    const before = (await inside()).map(({ id: entry, order }) => [entry, order]);
    await sends(second, organiser, theirs, [await second.gymnast("Tardía")]);
    await accept(organiser, id);
    const after = await inside();
    expect(after.filter(({ id: entry }) => before.some(([known]) => known === entry)).map(({ id: entry, order }) => [entry, order]).sort()).toEqual(before.sort());
    expect(after.find(({ givenName }) => givenName === "Tardía")!.order).toBe(5);

    const score = (name: string, ...scores: (number | null)[]) => scores.map((value, line) => ({ entryId: after.find(({ givenName }) => givenName === name)!.id, line, score: value }));
    await act(organiser, id, { action: "score", scores: [...score("Alma", 12_000, 11_500), ...score("Carla", 11_500, 12_000), ...score("Secreta", 10_000, 10_000), ...score("Oculta", 13_000)] });
    expect((await looks()).every(({ result }) => result === null)).toBe(true);
    await act(organiser, id, { action: "publish_results" });
    // The team carries one score, equal totals share the place, and one that lacks a score has none.
    expect((await looks()).map(({ name, result }) => [name, result!.total, result!.place])).toEqual([["Alma", 23_500, 1], ["Bruna", 23_500, 1], ["Carla", 23_500, 1]]);
    const others = (await getJoined(second.actor, theirs)).entries.map(({ name, result }) => [name!.split(" ")[0], result?.place ?? null]);
    expect(Object.fromEntries(others)).toEqual({ Secreta: 3, Oculta: null, "Tardía": null });
    expect(JSON.stringify(await getJoined(first.actor, mine))).not.toMatch(/Secreta|Oculta|Tardía|EV MAR/);

    // Out: without number and without scores. And what is scored cannot change under scores that are there.
    const { categories, revision } = await getOrganised(organiser.actor, id);
    await expect(updateEvent(organiser.actor, id, { ...poster(), revision, categories: [{ ...categories[0]!, programme: ["Suelo"] }, categories[1]!] })).rejects.toEqual(refused("INVALID_RELATION"));
    const out = after.find(({ givenName }) => givenName === "Secreta")!;
    await act(organiser, id, { action: "refuse", entries: [{ id: out.id, revision: out.revision }] });
    expect(await one(sql`select pass_order, (select count(*)::int from zaltyko.club_event_scores s where s.entry_id=n.id) as scores from zaltyko.club_event_entries n where id=${out.id}::uuid`)).toEqual({ pass_order: null, scores: 0 });
    // A category without places gives scores and nothing else.
    await db.execute(sql`update zaltyko.club_event_categories set ranked=false where event_id=${id}::uuid`);
    expect((await looks())[0]!.result).toMatchObject({ total: 23_500, place: null });

    // Thirty days later there are neither names, scores nor judges.
    await actAsJoined(first.actor, mine, { action: "judge", organizationId: first.organizationId, judge: "Persona Jueza, nivel 2" });
    expect((await getOrganised(organiser.actor, id)).clubs.map(({ judge }) => judge).sort()).toEqual(["Persona Jueza, nivel 2", null]);
    await moves(id, -51);
    await eraseEventNames();
    expect(await one(sql`select (select count(*)::int from zaltyko.club_event_scores where event_id=${id}::uuid) as scores,
      (select count(*)::int from zaltyko.club_event_clubs where event_id=${id}::uuid and judge is not null) as judges,
      (select count(*)::int from zaltyko.club_event_entries where event_id=${id}::uuid and team is not null) as teams`)).toEqual({ scores: 0, judges: 0, teams: 0 });
  });

  it("in artistic a team only adds scores, and each one reads her group and where she starts", async () => {
    const [organiser, guest] = await Promise.all([club("EV ARTISTICA", true), club("EV EQUIPO")]);
    const { id, token } = await opens(organiser, { discipline: "gaf" });
    const participation = await joins(guest, organiser, token, []);
    const names = ["Alma", "Bruna", "Carla", "Dora"];
    await sends(guest, organiser, participation, await Promise.all(names.map((name) => guest.gymnast(name))), "Equipo A");
    await accept(organiser, id);
    const category = (await getOrganised(organiser.actor, id)).categories[0]!;
    await act(organiser, id, { action: "schedule", categories: [{ id: category.id, passesOn: null, passesAt: "09:00", groups: 2 }] });
    await act(organiser, id, { action: "draw", categoryId: null });
    const entries = (await getOrganised(organiser.actor, id)).clubs.flatMap((one) => one.entries);
    expect(entries.map(({ order }) => order).sort()).toEqual([1, 2, 3, 4]);
    await act(organiser, id, { action: "publish_order" });
    const read = (await getJoined(guest.actor, participation)).entries.map(({ passes }) => [passes!.group, passes!.place, passes!.startsWith].join()).sort();
    expect(read).toEqual(["1,1,Suelo", "1,2,Suelo", "2,1,Salto", "2,2,Salto"]);
    // The score of one is only hers.
    await act(organiser, id, { action: "score", scores: [{ entryId: entries[0]!.id, line: 0, score: 9_000 }] });
    expect(await one(sql`select count(*)::int as scores from zaltyko.club_event_scores where event_id=${id}::uuid`)).toEqual({ scores: 1 });
    // Three count: with the fourth missing there is still a team, and its club reads only its own.
    await act(organiser, id, { action: "score", scores: entries.slice(0, 3).flatMap(({ id: entryId }) => [0, 1].map((line) => ({ entryId, line, score: 10_000 }))) });
    expect((await getJoined(guest.actor, participation)).teams).toEqual([]);
    await act(organiser, id, { action: "publish_results" });
    expect((await getJoined(guest.actor, participation)).teams).toEqual([{ categoryId: category.id, team: "Equipo A", total: 60_000, place: 1 }]);
    await act(organiser, id, { action: "team_counts", counts: 4 });
    expect((await getJoined(guest.actor, participation)).teams).toEqual([]);
    // With numbers given, what a team is does not change any more.
    const { revision, categories } = await getOrganised(organiser.actor, id);
    await expect(updateEvent(organiser.actor, id, { ...poster({ discipline: "gr" }), categories, revision })).rejects.toEqual(refused("INVALID_RELATION"));
  });

  it("what the clubs have read does not move when somebody leaves, is corrected or arrives", async () => {
    const [organiser, guest] = await Promise.all([club("EV QUIETO", true), club("EV MUEVE")]);
    const { id, token } = await opens(organiser, { discipline: "gaf" });
    const participation = await joins(guest, organiser, token, []);
    const athletes = await Promise.all(Array.from({ length: 8 }, (_, index) => guest.gymnast(`Gimnasta${index}`)));
    await sends(guest, organiser, participation, athletes);
    await accept(organiser, id);
    const category = (await getOrganised(organiser.actor, id)).categories[0]!;
    await act(organiser, id, { action: "schedule", categories: [{ id: category.id, passesOn: inDays(20), passesAt: "09:00", groups: 2 }] });
    // Not even how many groups there are is read before it is shown.
    expect((await readPoster(token))!.poster.categories[0]).toMatchObject({ groups: 1, passOf: null });
    await act(organiser, id, { action: "draw", categoryId: null });
    await act(organiser, id, { action: "publish_order" });
    const read = async () => Object.fromEntries((await getJoined(guest.actor, participation)).entries.map(({ name, passes }) => [name, passes && [passes.order, passes.group, passes.place].join()]));
    const before = await read();
    const by = async (order: number) => (await getOrganised(organiser.actor, id)).clubs.flatMap((one) => one.entries).find((entry) => entry.order === order && entry.status === "accepted")!;
    await expect(act(organiser, id, { action: "schedule", categories: [{ id: category.id, passesOn: null, passesAt: "09:00", groups: 1 }] })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));

    // The last one leaves after the closing day, and another is corrected into another year.
    await db.execute(sql`update zaltyko.club_events set closes_on=current_date-1 where id=${id}::uuid`);
    const [last, third] = [await by(8), await by(3)];
    await actAsJoined(guest.actor, participation, { action: "withdraw", organizationId: guest.organizationId, entryId: last.id, revision: last.revision });
    await db.execute(sql`update zaltyko.people p set date_of_birth='2014-01-01' from zaltyko.club_event_entries n join zaltyko.athletes a on a.id=n.athlete_id where n.id=${third.id}::uuid and p.id=a.person_id`);
    await actAsJoined(guest.actor, participation, { action: "correct", organizationId: guest.organizationId, entryId: third.id, revision: third.revision });
    await accept(organiser, id);
    const after = await read();
    const [gone, again] = [`${last.givenName} ${last.familyName}`, `${third.givenName} ${third.familyName}`];
    for (const [name, passes] of Object.entries(before)) if (name !== gone && name !== again) expect(after[name], name).toBe(passes);
    // Nobody inherits a number that was read: hers is a new one, at the end of the last group.
    expect(after[again]).toBe("9,2,5");
    expect(after[gone]).toBeNull();

    // Another day for the event: the hours that were of the old one do not stay behind.
    const now = await getOrganised(organiser.actor, id);
    await updateEvent(organiser.actor, id, { ...poster({ discipline: "gaf", startsOn: inDays(30), endsOn: inDays(30) }), categories: now.categories, revision: now.revision });
    expect((await getOrganised(organiser.actor, id)).categories[0]).toMatchObject({ passesOn: null, passesAt: "09:00" });
  });

  it("a group of rhythmic is whole: in one category, with the same score, also for who comes in later", async () => {
    const [organiser, guest, other] = await Promise.all([club("EV ENTERO", true), club("EV CONJUNTO"), club("EV SOLA")]);
    const { id, token } = await opens(organiser);
    const participation = await joins(guest, organiser, token, []);
    const { categories } = await getJoined(guest.actor, participation);
    const [alma, bruna, carla] = await Promise.all(["Alma", "Bruna", "Carla"].map((name) => guest.gymnast(name)));
    await expect(
      actAsJoined(guest.actor, participation, {
        action: "send", organizationId: guest.organizationId, confirm: confirm(organiser), coachId: null, team: "Conjunto A",
        gymnasts: [{ athleteId: alma!, categoryId: categories[0]!.id, birthYear: null }, { athleteId: bruna!, categoryId: categories[1]!.id, birthYear: null }],
      })
    ).rejects.toEqual(refused("INVALID_RELATION"));
    await sends(guest, organiser, participation, [alma!, bruna!], "Conjunto A");
    await joins(other, organiser, token, [await other.gymnast("Sola")]);
    await accept(organiser, id);
    await act(organiser, id, { action: "draw", categoryId: null });
    await act(organiser, id, { action: "publish_order" });
    const entries = async () => (await getOrganised(organiser.actor, id)).clubs.flatMap((one) => one.entries);
    const of = async (name: string) => (await entries()).find(({ givenName }) => givenName === name)!;
    const score = async (name: string, value: number) => act(organiser, id, { action: "score", scores: [0, 1].map((line) => ({ entryId: "", line, score: value })).map((one) => ({ ...one, entryId: scored[name]! })) });
    const scored = { Alma: (await of("Alma")).id, Sola: (await of("Sola")).id } as Record<string, string>;
    await score("Alma", 12_000);
    await score("Sola", 10_000);
    await act(organiser, id, { action: "publish_results" });
    // The substitute arrives by herself, with the name of the group in small letters.
    await sends(guest, organiser, participation, [carla!], "conjunto a");
    await accept(organiser, id);
    expect((await of("Carla")).order).toBe((await of("Alma")).order);
    const places = async (from: Club, participationId: string) => (await getJoined(from.actor, participationId)).entries.map(({ result }) => result && [result.total, result.place].join());
    expect(await places(guest, participation)).toEqual(["24000,1", "24000,1", "24000,1"]);

    // After the event her club erases one name: she was there, and nobody else's place moves.
    await moves(id, -25);
    const lone = await joinedOf(other, id);
    expect(await places(other, lone)).toEqual(["20000,2"]);
    for (const { id: entryId, revision } of (await getJoined(guest.actor, participation)).entries) {
      await expect(actAsJoined(guest.actor, participation, { action: "withdraw", organizationId: guest.organizationId, entryId, revision })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
      await actAsJoined(guest.actor, participation, { action: "forget", organizationId: guest.organizationId, entryId, revision });
    }
    expect(await places(other, lone)).toEqual(["20000,2"]);
    expect(await stored(id)).not.toMatch(/Alma|Bruna|Carla/);
    await moves(id, -31);
    await eraseEventNames();
    expect(await stored(id)).not.toMatch(/onjunto/);
  });

  it("in rhythmic a gymnast goes alone and in a group, and counts once for the limit of the club", async () => {
    const [organiser, guest] = await Promise.all([club("EV DOBLE", true), club("EV RITMICA")]);
    const group = { name: "Conjunto alevín", bornFrom: null, bornTo: null, places: null, programme: ["5 pelotas"], ranked: true };
    const { token } = await opens(organiser, { clubPlaces: 2, categories: [poster().categories[0]!, group] });
    const participation = await joins(guest, organiser, token, []);
    const [alma, bruna] = [await guest.gymnast("Alma"), await guest.gymnast("Bruna")];
    const { categories } = await getJoined(guest.actor, participation);
    const send = (category: number, athletes: string[], team: string | null) =>
      actAsJoined(guest.actor, participation, {
        action: "send", organizationId: guest.organizationId, confirm: confirm(organiser), coachId: null, team,
        gymnasts: athletes.map((athleteId) => ({ athleteId, categoryId: categories[category]!.id, birthYear: null })),
      });
    await send(0, [alma], null);
    await send(1, [alma, bruna], "Conjunto A");
    const now = await getJoined(guest.actor, participation);
    expect([now.entries.length, now.going]).toEqual([3, 2]);
    expect(now.gymnasts.find(({ id }) => id === alma)!.inside.sort()).toEqual(categories.map(({ id }) => id).sort());
    await expect(send(0, [await guest.gymnast("Carla")], null)).rejects.toEqual(refused("CAPACITY_FULL"));
  });

  it("a club brings as many as the organiser said, whoever sends them", async () => {
    const [organiser, guest] = await Promise.all([club("EV TOPE", true), club("EV GRANDE")]);
    const { token } = await opens(organiser, { clubPlaces: 2 });
    const participation = await joins(guest, organiser, token, []);
    const three = await Promise.all(["Alma", "Bruna", "Carla"].map((name) => guest.gymnast(name)));
    await expect(sends(guest, organiser, participation, three)).rejects.toEqual(refused("CAPACITY_FULL"));
    await sends(guest, organiser, participation, three.slice(0, 2));
    await expect(sends(guest, organiser, participation, three.slice(2))).rejects.toEqual(refused("CAPACITY_FULL"));
    await change(guest, participation, "withdraw");
    await sends(guest, organiser, participation, three.slice(2));
  });

  it("moving an event again and again does not keep the names for longer than was said", async () => {
    const organiser = await club("EV APLAZA", true);
    const { id } = await opens(organiser);
    await db.execute(sql`update zaltyko.club_events set created_at=created_at - interval '17 months' where id=${id}::uuid`);
    const { revision, categories } = await getOrganised(organiser.actor, id);
    const later = (days: number) => updateEvent(organiser.actor, id, { ...poster({ startsOn: inDays(days), endsOn: inDays(days) }), categories, revision });
    await expect(later(60)).rejects.toEqual(refused("INVALID_DATE_RANGE"));
    await later(25);
  });

  it("refuses dates that do not make sense", async () => {
    const organiser = await club("EV FECHAS", true);
    const create = (extra: Partial<EventPosterInput>) => createEvent(organiser.actor, { ...poster(extra), clientRequestId: randomUUID() });
    await expect(create({ startsOn: inDays(-2), endsOn: inDays(3), closesOn: inDays(-3) })).rejects.toEqual(refused("INVALID_DATE_RANGE"));
    await expect(create({ startsOn: inDays(900), endsOn: inDays(900) })).rejects.toEqual(refused("INVALID_DATE_RANGE"));
    const parsed = createEventSchema.safeParse({ organizationId: organiser.organizationId, clientRequestId: randomUUID(), ...poster({ closesOn: inDays(30), endsOn: inDays(2) }) });
    expect(parsed.error?.issues.map(({ path }) => path[0]).sort()).toEqual(["closesOn", "endsOn"]);
    const { id } = await opens(organiser);
    await moves(id, -40);
    const event = await getOrganised(organiser.actor, id);
    await expect(updateEvent(organiser.actor, id, { ...poster(), categories: event.categories, revision: event.revision })).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
  });
});
