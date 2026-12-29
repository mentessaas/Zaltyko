/**
 * Following an event without going to it, on a disposable PostgreSQL (ADR-0041): what is saved is of a person, whoever organises never knows,
 * and the macrocycle of a group takes the day only from who coaches it.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { areEventSavesAvailable, forgetEvent, getSaved, listSaved, participationOf, saveEvent, type SavedEvent } from "@/modules/club-events/application/follow";
import { getJoined, joinEvent } from "@/modules/club-events/application/joined";
import { actOnEvent, createEvent, getOrganised, updateEvent } from "@/modules/club-events/application/organiser";
import { eraseEventNames } from "@/modules/club-events/application/purge";
import { putInSeason, seasonChoices } from "@/modules/club-events/application/season";
import { resolveEventActor } from "@/modules/club-events/application/shared";
import type { EventPosterInput } from "@/modules/club-events/domain/club-event";
import { SAVES_MAX } from "@/modules/club-events/domain/follow";
import { getGroupSeason, saveGroupSeason } from "@/modules/group-season/application/season-service";
import type { MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { listUserNotices } from "@/modules/user-notices/application/user-notices";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const file = (name: string) => readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8");
const refused = (code: string) => expect.objectContaining({ code });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!disposablePgEnabled)("Following an event between clubs on disposable PostgreSQL", () => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });
  const undo: string[] = [];

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["CLUB_EVENTS", "NEW_UI", "USER_NOTICES", "GROUP_SEASON", "CLASS_BUILDER"]) vi.stubEnv(`ZALTYKO_${flag}_ENABLED`, "true");
    for (const [table, candidate, all] of [
      ["zaltyko.user_notices", "20261224120000_user_notices_candidate.sql", "zaltyko.user_notices"],
      ["zaltyko.coach_accounts", "20261224170000_coach_accounts_candidate.sql", "zaltyko.coach_plans, zaltyko.coach_accounts"],
      ["zaltyko.club_checks", "20261224200000_coach_profile_candidate.sql", "zaltyko.coach_profile_entries, zaltyko.club_checks"],
      ["zaltyko.group_seasons", "20261227160000_group_seasons_candidate.sql", "zaltyko.group_seasons"],
      [
        "zaltyko.club_events",
        "20261228180000_club_events_candidate.sql",
        "zaltyko.club_event_scores, zaltyko.club_event_entries, zaltyko.club_event_clubs, zaltyko.club_event_changes, zaltyko.club_event_categories, zaltyko.club_events",
      ],
      ["zaltyko.club_event_saves", "20261228210000_club_event_saves_candidate.sql", "zaltyko.club_event_saves"],
    ] as const) {
      if ((await db.execute(sql`select to_regclass(${table}) is not null as there`)).rows[0]!.there) continue;
      await db.execute(sql.raw(file(candidate)));
      undo.push(all);
    }
  });
  afterAll(async () => {
    for (const all of undo.reverse()) await db.execute(sql.raw(`drop table ${all}`));
    vi.unstubAllEnvs();
  });

  async function club(label: string, checked = false) {
    const academy = await seedAcademy(label, 2);
    const { organizationId } = academy;
    const name = `CI group classes ${label}`;
    const owner = await academy.member("owner");
    if (checked) await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organizationId}::uuid, ${name})`);
    return { ...academy, name, owner, actor: await resolveEventActor({ userId: owner.userId, organizationId, write: true }) };
  }
  type Club = Awaited<ReturnType<typeof club>>;
  /** Somebody with an account and no club. */
  const person = async () => {
    const id = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${id}::uuid, ${`ci-save-${id}@example.invalid`})`);
    return id;
  };
  const poster = (extra: Partial<EventPosterInput> = {}): EventPosterInput => ({
    kind: "competition", discipline: "gaf", title: "Trofeo de prueba", startsOn: inDays(40), endsOn: inDays(40), startsAt: "10:00", place: "Pabellón de prueba",
    closesOn: inDays(20), priceCents: null, teamPriceCents: null, places: null, clubPlaces: null, asksJudge: false, details: null, contact: "612 345 678",
    categories: [{ name: "Alevín", bornFrom: null, bornTo: null, places: null, programme: [], ranked: true }],
    ...extra,
  });
  const opens = async (organiser: Club, extra: Partial<EventPosterInput> = {}) => {
    const id = await createEvent(organiser.actor, { ...poster(extra), clientRequestId: randomUUID() });
    return { id, token: (await getOrganised(organiser.actor, id)).linkToken! };
  };
  const changes = async (organiser: Club, id: string, extra: Partial<EventPosterInput>) => {
    const { revision, categories } = await getOrganised(organiser.actor, id);
    await updateEvent(organiser.actor, id, { ...poster(extra), categories: categories.map(({ id: category, name }) => ({ id: category, name, bornFrom: null, bornTo: null, places: null, programme: [], ranked: true })), revision });
  };
  const act = (organiser: Club, id: string, action: "new_link" | "stop_link" | "cancel") => actOnEvent(organiser.actor, id, { action, organizationId: organiser.organizationId });
  const bell = async (userId: string) => (await listUserNotices(userId)).notices.map(({ title, body, href }) => ({ title, body, href }));
  const saves = async (id: string) => Number((await db.execute(sql`select count(*)::int as n from zaltyko.club_event_saves where event_id=${id}::uuid`)).rows[0]!.n);

  it("is closed to direct clients, and without the switch nothing can be saved", async () => {
    expect(await areEventSavesAvailable(0)).toBe(true);
    const [reach] = (await db.execute(sql`select bool_or(has_table_privilege(r.rolname, 'zaltyko.club_event_saves', 'select,insert,update,delete')) as any
      from pg_roles r where r.rolname in ('anon','authenticated','service_role')`)).rows;
    expect(reach!.any).toBe(false);
    await expect(db.execute(sql.raw(file("20261228210000_club_event_saves_candidate.sql")))).rejects.toThrow();
    const organiser = await club("SV APAGADO", true);
    const { id, token } = await opens(organiser);
    const her = await person();
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "false");
    await expect(saveEvent(her, token)).rejects.toEqual(refused("NOT_FOUND"));
    expect(await listSaved(her)).toEqual([]);
    expect(await getSaved(her, id)).toBeNull();
    vi.stubEnv("ZALTYKO_CLUB_EVENTS_ENABLED", "true");
    await expect(saveEvent(her, "a".repeat(43))).rejects.toEqual(refused("NOT_FOUND"));
    await expect(saveEvent(her, "")).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("is of one person: nobody else reads it, and whoever organises never learns of it", async () => {
    const [organiser, her, another] = [await club("SV SUYO", true), await person(), await person()];
    const { id, token } = await opens(organiser);
    expect(await saveEvent(her, token)).toBe(id);
    expect(await saveEvent(her, token)).toBe(id);
    expect(await saves(id)).toBe(1);
    expect((await listSaved(her)).map((one) => one.id)).toEqual([id]);
    expect(await listSaved(another)).toEqual([]);
    expect(await getSaved(another, id)).toBeNull();
    const seen = JSON.stringify([await getOrganised(organiser.actor, id), await getSaved(her, id)]);
    for (const secret of [her, token, organiser.organizationId]) expect(JSON.stringify(await getSaved(her, id))).not.toContain(secret);
    expect(seen).not.toContain(her);
    // Nothing in the log of the club either.
    const log = await db.execute(sql`select action, actor_user_id::text, metadata::text from zaltyko.audit_log where organization_id=${organiser.organizationId}::uuid`);
    expect(JSON.stringify(log.rows)).not.toMatch(new RegExp(`${her}|save`));
    await forgetEvent(another, id);
    expect(await saves(id)).toBe(1);
    await forgetEvent(her, id);
    await forgetEvent(her, id);
    expect(await saves(id)).toBe(0);
  });

  it("reads what changes from when it was saved, and hears of it once; so do the clubs that go", async () => {
    const [organiser, guest] = [await club("SV CAMBIA", true), await club("SV VA")];
    const { id, token } = await opens(organiser);
    const her = await person();
    await changes(organiser, id, { place: "Otro pabellón" });
    await saveEvent(her, token);
    expect((await getSaved(her, id)) as SavedEvent).toMatchObject({ changes: [], taking: true, over: false });
    const participation = await joinEvent(guest.actor, { token });
    await changes(organiser, id, { place: "Otro pabellón", startsOn: inDays(47), endsOn: inDays(47) });
    const saved = (await getSaved(her, id)) as SavedEvent;
    expect(saved.poster.startsOn).toBe(inDays(47));
    expect(saved.changes.flatMap(({ changes: all }) => all.map(({ field }) => field))).toEqual(["startsOn"]);
    expect((await listSaved(her))[0]).toMatchObject({ changed: true });
    const told = { title: "Cambia «Trofeo de prueba»", body: "Ha cambiado: día. Ábrelo para ver cómo queda.", href: `/evento/guardados/${id}` };
    expect(await bell(her)).toEqual([told]);
    expect(await bell(guest.owner.userId)).toEqual([told]);
    expect(await bell(organiser.owner.userId)).toEqual([]);
    // Who hears of it because her club goes is taken to the page of her club.
    expect(await participationOf(guest.owner.userId, id)).toEqual({ id: participation, organizationId: guest.organizationId });
    expect(await participationOf(her, id)).toBeNull();
    expect((await listSaved(her, guest.organizationId))).toEqual([]);
    // The price of a poster that says the same tells nobody.
    await changes(organiser, id, { place: "Otro pabellón", startsOn: inDays(47), endsOn: inDays(47) });
    expect(await bell(her)).toHaveLength(1);
    await act(organiser, id, "cancel");
    expect((await bell(her))[0]).toEqual({ title: "Se cancela «Trofeo de prueba»", body: `Lo ha cancelado ${organiser.name}.`, href: `/evento/guardados/${id}` });
    expect((await getSaved(her, id)) as SavedEvent).toMatchObject({ status: "cancelled", taking: false });
  });

  it("a link that is changed or taken away stops who kept the old one, until she opens the new one", async () => {
    const organiser = await club("SV ENLACE", true);
    const { id, token } = await opens(organiser);
    const her = await person();
    await saveEvent(her, token);
    for (const action of ["new_link", "stop_link"] as const) {
      await act(organiser, id, action);
      expect(await getSaved(her, id)).toEqual({ cut: true, organiser: organiser.name });
      expect((await listSaved(her))[0]).toMatchObject({ title: "", poster: null, taking: false, changed: false });
      await changes(organiser, id, { title: `Secreto ${action}`, place: `Secreto ${action}` });
      expect(await bell(her)).toEqual([]);
      expect(JSON.stringify([await getSaved(her, id), await listSaved(her)])).not.toContain("Secreto");
      await act(organiser, id, "new_link");
      await saveEvent(her, (await getOrganised(organiser.actor, id)).linkToken!);
      // What changed while she could not see it is not told as new.
      expect((await getSaved(her, id)) as SavedEvent).toMatchObject({ changes: [] });
    }
    // Without the check of Zaltyko, the poster is of nobody, and its club cannot write to anybody through the bell.
    await db.execute(sql`delete from zaltyko.club_checks where organization_id=${organiser.organizationId}::uuid`);
    await changes(organiser, id, { title: "Secreto a voces" });
    expect(await bell(her)).toEqual([]);
    expect(await getSaved(her, id)).toMatchObject({ cut: true });
    expect((await listSaved(her))[0]).toMatchObject({ poster: null });
  });

  it("whoever organises cannot tell from her own event whether somebody follows it", async () => {
    const organiser = await club("SV ADIVINA", true);
    const [followed, alone] = [await opens(organiser), await opens(organiser)];
    await saveEvent(await person(), followed.token);
    const look = async (id: string) => {
      await changes(organiser, id, { place: "Otro sitio" });
      const { id: _id, linkToken: _token, changes: log, categories, ...rest } = await getOrganised(organiser.actor, id);
      // The ids of its categories are of each event.
      return JSON.stringify([rest, log.map(({ changes: all }) => all)]).replaceAll(categories[0]!.id, "category");
    };
    expect(await look(followed.id)).toBe(await look(alone.id));
  });

  it("saving and changing the link at once never leaves a save that the old link still opens", async () => {
    const organiser = await club("SV CARRERA", true);
    const { id } = await opens(organiser);
    for (let turn = 0; turn < 12; turn += 1) {
      const token = (await getOrganised(organiser.actor, id)).linkToken!;
      const her = await person();
      await Promise.allSettled([saveEvent(her, token), act(organiser, id, "new_link")]);
      const left = await getSaved(her, id);
      expect(left === null || "cut" in left).toBe(true);
    }
  });

  it("if whoever follows it cannot be stopped, the link does not change either", async () => {
    const organiser = await club("SV FALLA", true);
    const { id, token } = await opens(organiser);
    await saveEvent(await person(), token);
    await db.execute(sql`alter table zaltyko.club_event_saves rename column cut_at to cut_later`);
    try {
      await expect(act(organiser, id, "new_link")).rejects.toThrow();
    } finally {
      await db.execute(sql`alter table zaltyko.club_event_saves rename column cut_later to cut_at`);
    }
    expect((await getOrganised(organiser.actor, id)).linkToken).toBe(token);
  });

  it("a club enters from an event that its direction follows, with the link as it is now", async () => {
    const [organiser, guest] = [await club("SV ENTRA", true), await club("SV LUEGO")];
    const { id, token } = await opens(organiser);
    await expect(joinEvent(guest.actor, { savedId: id })).rejects.toEqual(refused("NOT_FOUND"));
    await saveEvent(guest.owner.userId, token);
    const participation = await joinEvent(guest.actor, { savedId: id });
    expect((await getJoined(guest.actor, participation)).eventId).toBe(id);
    const late = await club("SV TARDE");
    await saveEvent(late.owner.userId, token);
    await act(organiser, id, "new_link");
    await expect(joinEvent(late.actor, { savedId: id })).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("goes with the event, with the account and thirty days after, also of one that was cancelled", async () => {
    const organiser = await club("SV BORRA", true);
    const [first, second] = [await opens(organiser), await opens(organiser, { title: "Otro" })];
    const [her, leaving] = [await person(), await person()];
    for (const { token } of [first, second]) for (const who of [her, leaving]) await saveEvent(who, token);
    await db.execute(sql`delete from auth.users where id=${leaving}::uuid`);
    expect(await saves(first.id)).toBe(1);
    await act(organiser, second.id, "cancel");
    await eraseEventNames();
    expect(await saves(second.id)).toBe(1);
    const past = (id: string, days: number) => db.execute(sql`update zaltyko.club_events set starts_on=current_date-${days}::int, ends_on=current_date-${days}::int, closes_on=current_date-${days}::int where id=${id}::uuid`);
    await past(first.id, 29);
    await past(second.id, 32);
    // Also when the daily run has not come yet.
    expect((await listSaved(her)).map((one) => one.id)).toEqual([first.id]);
    expect(await getSaved(her, second.id)).toBeNull();
    await eraseEventNames();
    expect([await saves(first.id), await saves(second.id)]).toEqual([1, 0]);
  });

  it("has a limit for each person, and saving again what she has never reaches it", async () => {
    const organiser = await club("SV MUCHOS", true);
    const { id, token } = await opens(organiser);
    const her = await person();
    await saveEvent(her, token);
    await db.execute(sql`insert into zaltyko.club_events (organization_id, kind, title, starts_on, ends_on, time_zone, place, closes_on, currency, client_request_id)
      select ${organiser.organizationId}::uuid, 'show', 'Relleno ' || n, current_date, current_date, 'Europe/Madrid', 'Sitio', current_date, 'EUR', gen_random_uuid() from generate_series(2, ${SAVES_MAX}) n`);
    await db.execute(sql`insert into zaltyko.club_event_saves (user_id, event_id) select ${her}::uuid, id from zaltyko.club_events where organization_id=${organiser.organizationId}::uuid and title like 'Relleno%'`);
    expect(await saveEvent(her, token)).toBe(id);
    const another = await opens(await club("SV OTRO MAS", true), { title: "Uno más" });
    await expect(saveEvent(her, another.token)).rejects.toEqual(refused("CAPACITY_FULL"));
  });

  describe("in the macrocycle", () => {
    const macro = (extra: Partial<MacroAnswers> = {}): MacroAnswers => ({
      who: "base3", programme: "rfeg-2027", from: inDays(-30), to: inDays(200), main: inDays(120), name: "Nacional Base", meets: [], off: [], days: [2, 4], minutes: 90, girls: 9, youngest: 8,
      picks: {}, controls: [], past: [], ...extra,
    });
    const prepared = async (home: Club, extra: Partial<MacroAnswers> = {}, site = 0) => {
      const groupId = await home.group("Base 3", { locationId: home.locationIds[site] });
      const at = { organizationId: home.organizationId, locationId: home.locationIds[site]! };
      await saveGroupSeason({ actor: home.owner, groupId, command: { ...at, expectedRevision: null, answers: macro(extra) } });
      const read = async () => (await getGroupSeason({ actor: home.owner, groupId, query: at })).saved!.answers as MacroAnswers;
      return { groupId, at, read };
    };
    const facts = async (userId: string, id: string) => {
      const saved = (await getSaved(userId, id)) as SavedEvent;
      return { id, kind: saved.poster.kind, discipline: saved.poster.discipline, startsOn: saved.poster.startsOn };
    };

    it("goes before the main one, moves with its day, and the rest of the plan stays", async () => {
      const [organiser, home] = [await club("SV PLAN", true), await club("SV GRUPO")];
      const { id, token } = await opens(organiser);
      const { groupId, at, read } = await prepared(home, { meets: [{ date: inDays(60), name: "Autonómico" }] });
      const put = (main = false) => putInSeason({ actor: home.owner, groupId, ...at, eventId: id, main });
      // Not before she follows it: an id is not a key.
      await expect(put()).rejects.toEqual(refused("NOT_FOUND"));
      await saveEvent(home.owner.userId, token);
      expect(await seasonChoices(home.owner.userId, await facts(home.owner.userId, id))).toEqual([
        { ...at, groupId, group: "Base 3", club: home.name, main: { name: "Nacional Base", date: inDays(120) }, has: null, same: null },
      ]);
      await put();
      await put();
      expect((await read()).meets).toEqual([{ date: inDays(40), name: "Trofeo de prueba", event: id }, { date: inDays(60), name: "Autonómico" }]);
      await changes(organiser, id, { startsOn: inDays(75), endsOn: inDays(75) });
      expect((await seasonChoices(home.owner.userId, await facts(home.owner.userId, id)))![0]!.has).toEqual({ main: false, date: inDays(40) });
      await put();
      const after = await read();
      expect(after.meets).toEqual([{ date: inDays(60), name: "Autonómico" }, { date: inDays(75), name: "Trofeo de prueba", event: id }]);
      expect(after).toMatchObject({ main: inDays(120), name: "Nacional Base", to: inDays(200) });
    });

    it("later than the main one it is said, and only takes its place when she says so", async () => {
      const [organiser, home] = [await club("SV FINAL", true), await club("SV OBJETIVO")];
      const { id, token } = await opens(organiser, { startsOn: inDays(190), endsOn: inDays(190) });
      const { groupId, at, read } = await prepared(home);
      await saveEvent(home.owner.userId, token);
      const put = (main: boolean) => putInSeason({ actor: home.owner, groupId, ...at, eventId: id, main });
      await expect(put(false)).rejects.toMatchObject({ message: "Las demás competiciones van antes de la principal." });
      await put(true);
      expect(await read()).toMatchObject({ main: inDays(190), name: "Trofeo de prueba", mainEvent: id, meets: [{ date: inDays(120), name: "Nacional Base" }], to: inDays(215) });
      expect((await seasonChoices(home.owner.userId, await facts(home.owner.userId, id)))![0]!.has).toEqual({ main: true, date: inDays(190) });
    });

    it("is only for who coaches that group, in her site, and never of another club", async () => {
      const [organiser, home, other] = [await club("SV PERMISO", true), await club("SV MIO"), await club("SV AJENO")];
      const { id, token } = await opens(organiser);
      const [north, foreign] = [await prepared(home), await prepared(other)];
      const [coach, away, family] = [await home.member("coach", home.locationIds[0]), await home.member("coach", home.locationIds[1]), await person()];
      for (const userId of [coach.userId, away.userId, family]) await saveEvent(userId, token);
      const offered = async (userId: string) => (await seasonChoices(userId, await facts(userId, id)))!.map(({ groupId }) => groupId);
      expect(await offered(coach.userId)).toEqual([north.groupId]);
      expect(await offered(away.userId)).toEqual([]);
      expect(await offered(family)).toEqual([]);
      const put = (actor: { userId: string; memberId: string }, place: typeof north) => putInSeason({ actor, groupId: place.groupId, ...place.at, eventId: id, main: false });
      await put(coach, north);
      expect((await north.read()).meets).toHaveLength(1);
      await expect(put(away, north)).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|LOCATION_SCOPE_DENIED|NOT_FOUND/) });
      await expect(put(coach, foreign)).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });
      await expect(put(coach, { ...foreign, at: north.at })).rejects.toEqual(refused("NOT_FOUND"));
      expect((await foreign.read()).meets).toEqual([]);
      // Suspended in Zaltyko, or out of the club: nothing of its groups is offered.
      await db.execute(sql`update zaltyko.organization_members set status='suspended' where id=${coach.memberId}::uuid`);
      expect(await offered(coach.userId)).toEqual([]);
    });

    it("a camp has no macrocycle to go to, and one of another sport only the groups of that sport", async () => {
      const [organiser, home] = [await club("SV RITMICA", true), await club("SV SIN PLAN")];
      const { groupId, at } = await prepared(home);
      for (const extra of [{ discipline: "gr" }, { discipline: "gam" }, { kind: "camp", discipline: null }] as Partial<EventPosterInput>[]) {
        const { id, token } = await opens(organiser, extra);
        await saveEvent(home.owner.userId, token);
        // Women's is the only one prepared here.
        expect(await seasonChoices(home.owner.userId, await facts(home.owner.userId, id))).toEqual(extra.kind ? null : []);
        await expect(putInSeason({ actor: home.owner, groupId, ...at, eventId: id, main: false })).rejects.toEqual(refused("NOT_FOUND"));
      }
    });
  });
});
