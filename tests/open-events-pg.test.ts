/** Open events on a disposable PostgreSQL (ADR-0042): who sees one, who goes, what a club that nobody checked cannot do, documents, and what goes with time. */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const kept = vi.hoisted(() => ({ files: new Set<string>(), fails: false }));
vi.mock("@/modules/club-events/infrastructure/event-file-storage", () => {
  const path = (event: string, file: string, type: string) => `${event}/${file}.${type === "application/pdf" ? "pdf" : "mp3"}`;
  return {
    eventFilePath: path,
    putEventFile: async (event: string, file: string, type: string) => {
      if (kept.fails) throw new Error("storage");
      kept.files.add(path(event, file, type));
    },
    removeEventFiles: async (paths: string[]) => {
      if (kept.fails) throw new Error("storage");
      for (const one of paths) kept.files.delete(one);
    },
    eventFileLink: async (event: string, file: string, type: string) => `https://files.invalid/${path(event, file, type)}`,
  };
});

import { db } from "@/db";
import { getSaved, listSaved } from "@/modules/club-events/application/follow";
import { getJoined, joinEvent, readPoster } from "@/modules/club-events/application/joined";
import {
  addFile, cancelCoachEvent, createCoachEvent, eraseOldOpenEvents, fileLink, getOpenEvent, goToEvent, keepOpen, leaveEvent, listForReview, listMine, listShown, mayRead, removeFile, reviewEvent,
  setOpenness, updateCoachEvent,
} from "@/modules/club-events/application/open";
import { actOnEvent, createEvent, getOrganised, updateEvent } from "@/modules/club-events/application/organiser";
import { areClubEventsAvailable, areOpenEventsAvailable, readEvent, resolveEventActor } from "@/modules/club-events/application/shared";
import type { EventPosterInput } from "@/modules/club-events/domain/club-event";
import { CLOSED, FILES_MAX, UNCHECKED_EVENTS_MAX, type CoachEventInput, type Openness } from "@/modules/club-events/domain/open-event";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const OPEN = "20261231200000_open_events_candidate.sql";
/** Without the bucket: this database has no storage. */
const file = (name: string) =>
  readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8").replace(/insert into storage\.buckets[\s\S]*?with check \(bucket_id <> 'event-files'\);\n/, "");
const refused = (code: string) => expect.objectContaining({ code });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

describe.skipIf(!disposablePgEnabled)("Open events on disposable PostgreSQL", () => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });
  const undo: string[] = [];

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["CLUB_EVENTS", "OPEN_EVENTS", "NEW_UI", "USER_NOTICES"]) vi.stubEnv(`ZALTYKO_${flag}_ENABLED`, "true");
    for (const [table, candidate, all] of [
      ["zaltyko.user_notices", "20261224120000_user_notices_candidate.sql", "zaltyko.user_notices"],
      ["zaltyko.coach_accounts", "20261224170000_coach_accounts_candidate.sql", "zaltyko.coach_plans, zaltyko.coach_accounts"],
      ["zaltyko.club_checks", "20261224200000_coach_profile_candidate.sql", "zaltyko.coach_profile_entries, zaltyko.club_checks"],
      [
        "zaltyko.club_events",
        "20261228180000_club_events_candidate.sql",
        "zaltyko.club_event_scores, zaltyko.club_event_entries, zaltyko.club_event_clubs, zaltyko.club_event_changes, zaltyko.club_event_categories, zaltyko.club_events",
      ],
      ["zaltyko.club_event_saves", "20261228210000_club_event_saves_candidate.sql", "zaltyko.club_event_saves"],
      ["zaltyko.club_event_people", OPEN, "zaltyko.club_event_people, zaltyko.club_event_files, zaltyko.club_event_trash"],
    ] as const) {
      if ((await db.execute(sql`select to_regclass(${table}) is not null as there`)).rows[0]!.there) continue;
      // The events that are there before it are closed ones.
      if (candidate === OPEN) {
        await seedAcademy("AB ANTES", 1).then(({ organizationId }) =>
          db.execute(sql`insert into zaltyko.club_events (organization_id, kind, title, starts_on, ends_on, time_zone, place, closes_on, currency, client_request_id)
            values (${organizationId}::uuid, 'competition', 'De antes', current_date+9, current_date+9, 'Europe/Madrid', 'Un sitio', current_date+5, 'EUR', gen_random_uuid())`)
        );
      }
      await db.execute(sql.raw(file(candidate)));
      undo.push(all);
    }
  });
  afterAll(async () => {
    for (const all of undo.reverse()) await db.execute(sql.raw(`drop table ${all}`));
    await db.execute(sql.raw("drop function if exists zaltyko.club_event_file_gone()"));
    vi.unstubAllEnvs();
  });

  async function club(label: string, checked = false) {
    const academy = await seedAcademy(label, 2);
    const { organizationId } = academy;
    const owner = await academy.member("owner");
    if (checked) await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organizationId}::uuid, ${`CI group classes ${label}`})`);
    return { ...academy, owner, actor: await resolveEventActor({ userId: owner.userId, organizationId, write: true }) };
  }
  type Club = Awaited<ReturnType<typeof club>>;
  const person = async () => {
    const id = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${id}::uuid, ${`ci-open-${id}@example.invalid`})`);
    return id;
  };
  const coach = async (name = "Entrenadora de prueba") => {
    const id = await person();
    const { rows: columns } = await db.execute(sql`select column_name from information_schema.columns where table_schema='zaltyko' and table_name='coach_accounts'`);
    expect(columns.length).toBeGreaterThan(3);
    await db.execute(sql`insert into zaltyko.coach_accounts (user_id, display_name, country_code, disciplines, terms_version) values (${id}::uuid, ${name}, 'ES', array['gaf'], '2026-12-24')`);
    return id;
  };
  const poster = (extra: Partial<EventPosterInput> = {}): EventPosterInput => ({
    kind: "competition", discipline: "gaf", title: "Trofeo abierto", startsOn: inDays(40), endsOn: inDays(40), startsAt: "10:00", place: "Pabellón", closesOn: inDays(20), priceCents: null,
    teamPriceCents: null, places: null, clubPlaces: null, asksJudge: false, details: null, contact: "612 345 678",
    categories: [{ name: "Alevín", bornFrom: null, bornTo: null, places: null, programme: [], ranked: true }], ...extra,
  });
  const opens = async (organiser: Club, openness?: Openness, extra: Partial<EventPosterInput> = {}) => {
    const id = await createEvent(organiser.actor, { ...poster(extra), clientRequestId: randomUUID() }, openness);
    return { id, token: (await getOrganised(organiser.actor, id)).linkToken! };
  };
  const course = (extra: Partial<CoachEventInput> = {}): CoachEventInput => ({
    kind: "course", title: "Curso de viga", startsOn: inDays(30), endsOn: inDays(30), startsAt: null, place: "Málaga", priceCents: null, places: null, details: null, contact: null, seenBy: "everybody", ...extra,
  });
  const EVERYBODY: Openness = { seenBy: "everybody", forClubs: true, forPeople: true };
  const past = (id: string, days: number) =>
    db.execute(sql`update zaltyko.club_events set starts_on=current_date-${days}::int, ends_on=current_date-${days}::int, closes_on=current_date-${days}::int, created_at=now()-make_interval(days => ${days + 30}) where id=${id}::uuid`);

  it("leaves the events that were there as they were, and is closed to direct clients", async () => {
    expect(await areOpenEventsAvailable(0)).toBe(true);
    const old = (await db.execute(sql`select seen_by, for_clubs, for_people, hidden_at, owner_user_id from zaltyko.club_events where title='De antes'`)).rows;
    if (old.length) expect(old[0]).toEqual({ seen_by: "link", for_clubs: true, for_people: false, hidden_at: null, owner_user_id: null });
    const [reach] = (
      await db.execute(sql`select bool_or(has_table_privilege(r.rolname, t, 'select,insert,update,delete')) as any
        from pg_roles r, unnest(array['zaltyko.club_event_people','zaltyko.club_event_files','zaltyko.club_event_trash']) t where r.rolname in ('anon','authenticated','service_role')`)
    ).rows;
    expect(reach!.any).toBe(false);
    await expect(db.execute(sql.raw(file(OPEN)))).rejects.toThrow();
  });

  it("with the switch off the events are as before: an unchecked club opens none, and there is no open page", async () => {
    const [checked, unchecked] = [await club("AB APAGADO", true), await club("AB APAGADO DOS")];
    const { id } = await opens(checked, EVERYBODY);
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "false");
    expect(await areClubEventsAvailable()).toBe(true);
    expect(await getOpenEvent(null, id)).toBeNull();
    expect(await listShown(unchecked.owner.userId)).toEqual([]);
    await expect(createEvent(unchecked.actor, { ...poster(), clientRequestId: randomUUID() })).rejects.toBeTruthy();
    const { id: before } = await opens(checked);
    expect((await db.execute(sql`select seen_by, for_people from zaltyko.club_events where id=${before}::uuid`)).rows[0]).toEqual({ seen_by: "link", for_people: false });
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "true");
  });

  it("an unchecked club opens an event, and no other club enters nor sends it a name until Zaltyko has looked at it", async () => {
    const [organiser, other] = [await club("AB SIN MIRAR"), await club("AB OTRO")];
    const { id, token } = await opens(organiser, EVERYBODY);
    expect((await readPoster(token))!.poster.title).toBe("Trofeo abierto");
    for (const way of [{ token }, { openId: id }]) await expect(joinEvent(other.actor, way)).rejects.toBeTruthy();
    expect((await getOpenEvent(null, id))!.indexed).toBe(false);
    await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organiser.organizationId}::uuid, 'CI group classes AB SIN MIRAR')`);
    expect((await getOpenEvent(null, id))!.indexed).toBe(true);
    const joined = await joinEvent(other.actor, { openId: id });
    expect((await getJoined(other.actor, joined)).poster.title).toBe("Trofeo abierto");
  });

  it("an unchecked club has five alive at most, and a checked one more", async () => {
    const organiser = await club("AB CINCO");
    for (let at = 0; at < UNCHECKED_EVENTS_MAX; at++) await opens(organiser);
    await expect(opens(organiser)).rejects.toEqual(refused("CAPACITY_FULL"));
    await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${organiser.organizationId}::uuid, 'CI group classes AB CINCO')`);
    await opens(organiser);
  });

  it("is read by whom its organiser says, and by nobody else", async () => {
    const organiser = await club("AB QUIEN VE", true);
    const [inClub, trainer, family] = [(await club("AB QUIEN MIRA")).owner.userId, await coach(), await person()];
    const link = await opens(organiser);
    const inside = await opens(organiser, { ...CLOSED, seenBy: "inside" });
    const all = await opens(organiser, { ...CLOSED, seenBy: "everybody" });
    const sees = async (who: string | null) => (await Promise.all([link, inside, all].map(({ id }) => getOpenEvent(who, id)))).map(Boolean);
    expect(await sees(null)).toEqual([false, false, true]);
    expect(await sees(family)).toEqual([false, false, true]);
    expect(await sees(inClub)).toEqual([false, true, true]);
    expect(await sees(trainer)).toEqual([false, true, true]);
    expect(await sees(organiser.owner.userId)).toEqual([true, true, true]);
    // The link opens its own event and no other.
    expect(await mayRead(db, family, link.id, link.token)).not.toBeNull();
    expect(await mayRead(db, family, inside.id, link.token)).toBeNull();
    const mine = (await listShown(inClub)).map(({ id }) => id);
    expect(mine).toEqual(expect.arrayContaining([inside.id, all.id]));
    expect(mine).not.toContain(link.id);
    // Somebody else reads neither the link nor who runs it.
    const page = (await getOpenEvent(inClub, all.id))!;
    expect(page.organiser).toBeNull();
    for (const secret of [all.token, organiser.owner.userId, organiser.organizationId]) expect(JSON.stringify(page)).not.toContain(secret);
  });

  it("people sign up where they may, one place each, and only the organiser reads their names", async () => {
    const organiser = await club("AB GENTE", true);
    const [ana, eva, leo] = [await person(), await person(), await person()];
    const closed = await opens(organiser, { ...CLOSED, seenBy: "everybody" });
    await expect(goToEvent(ana, closed.id, "Ana")).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    const { id } = await opens(organiser, { seenBy: "everybody", forClubs: false, forPeople: true }, { kind: "course", places: 2, categories: [] });
    await goToEvent(ana, id, "Ana");
    await goToEvent(ana, id, "Ana Ruiz");
    await expect(goToEvent(organiser.owner.userId, id, "Yo")).rejects.toEqual(refused("INVALID_RELATION"));
    // Two for the last place.
    const last = await Promise.allSettled([goToEvent(eva, id, "Eva"), goToEvent(leo, id, "Leo")]);
    expect(last.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await getOpenEvent(organiser.owner.userId, id))!.organiser!.people.map(({ name }) => name)).toContain("Ana Ruiz");
    const hers = (await getOpenEvent(ana, id))!;
    expect(hers.goes).toBe(true);
    expect(JSON.stringify(hers)).not.toContain("Ruiz");
    expect(JSON.stringify(await getOpenEvent(null, id))).not.toContain("Ruiz");
    expect((await listMine(ana)).going.map((one) => one.id)).toEqual([id]);
    await expect(setOpenness(organiser.owner.userId, id, { ...CLOSED, seenBy: "everybody" })).rejects.toEqual(refused("INVALID_RELATION"));
    await leaveEvent(ana, id);
    await leaveEvent(ana, id);
    expect((await listMine(ana)).going).toEqual([]);
  });

  it("going back to «only the link» takes it from whoever kept it, and a stranger cannot change it", async () => {
    const [organiser, other] = [await club("AB CERRAR", true), await club("AB AJENO", true)];
    const { id } = await opens(organiser, EVERYBODY);
    const her = await person();
    await keepOpen(her, id);
    expect((await listSaved(her)).map((one) => one.id)).toEqual([id]);
    for (const who of [other.owner.userId, her]) await expect(setOpenness(who, id, CLOSED)).rejects.toEqual(refused("NOT_FOUND"));
    await setOpenness(organiser.owner.userId, id, CLOSED);
    expect(await getOpenEvent(her, id)).toBeNull();
    expect((await getSaved(her, id))?.poster ?? null).toBeNull();
    await expect(keepOpen(her, id)).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("a coach opens a course by herself, changes it and cancels it, and nobody else does", async () => {
    const [trainer, other, her] = [await coach("Marta Prueba"), await coach(), await person()];
    await expect(createCoachEvent(her, { ...course(), clientRequestId: randomUUID() })).rejects.toEqual(refused("NOT_FOUND"));
    const clientRequestId = randomUUID();
    const id = await createCoachEvent(trainer, { ...course(), clientRequestId });
    expect(await createCoachEvent(trainer, { ...course(), clientRequestId })).toBe(id);
    expect((await getOpenEvent(null, id))!.poster.organiser).toBe("Marta Prueba");
    expect((await getOpenEvent(null, id))!.indexed).toBe(false);
    await goToEvent(her, id, "Eva");
    const { revision } = (await getOpenEvent(trainer, id))!;
    await expect(updateCoachEvent(other, id, { ...course({ title: "Otro" }), revision })).rejects.toEqual(refused("NOT_FOUND"));
    await updateCoachEvent(trainer, id, { ...course({ place: "Ronda" }), revision });
    await expect(updateCoachEvent(trainer, id, { ...course(), revision })).rejects.toEqual(refused("VERSION_CONFLICT"));
    expect((await getOpenEvent(her, id))!.changes.flatMap(({ changes }) => changes.map(({ field }) => field))).toContain("place");
    expect((await getOpenEvent(null, id))!.changes).toEqual([]);
    // No club takes gymnasts to it.
    const someClub = await club("AB A CURSO", true);
    await expect(joinEvent(someClub.actor, { openId: id })).rejects.toBeTruthy();
    await expect(cancelCoachEvent(other, id)).rejects.toEqual(refused("NOT_FOUND"));
    await cancelCoachEvent(trainer, id);
    expect((await getOpenEvent(her, id))!.status).toBe("cancelled");
    await expect(goToEvent(other, id, "Tarde")).rejects.toEqual(refused("INVALID_STATE_TRANSITION"));
    for (let at = 0; at < UNCHECKED_EVENTS_MAX; at++) await createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() });
    await expect(createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() })).rejects.toEqual(refused("CAPACITY_FULL"));
    // Her account takes her events with it.
    await db.execute(sql`delete from auth.users where id=${trainer}::uuid`);
    expect((await db.execute(sql`select 1 from zaltyko.club_events where owner_user_id=${trainer}::uuid`)).rows).toEqual([]);
  });

  it("the database refuses an event of nobody, of two, or a competition of a coach", async () => {
    const trainer = await coach();
    const { organizationId } = await club("AB REGLAS");
    const insert = (org: string | null, who: string | null, name: string | null, kind: string, clubs: boolean, people: boolean) =>
      db.execute(sql`insert into zaltyko.club_events (organization_id, owner_user_id, owner_name, kind, title, starts_on, ends_on, time_zone, place, closes_on, currency, client_request_id, for_clubs, for_people)
        values (${org}::uuid, ${who}::uuid, ${name}, ${kind}, 'X', current_date+9, current_date+9, 'Europe/Madrid', 'Y', current_date+5, 'EUR', gen_random_uuid(), ${clubs}, ${people})`);
    await expect(insert(null, null, null, "course", false, true)).rejects.toThrow();
    await expect(insert(organizationId, trainer, "Eva", "course", false, true)).rejects.toThrow();
    await expect(insert(null, trainer, "Eva", "competition", false, true)).rejects.toThrow();
    await expect(insert(null, trainer, "Eva", "course", true, true)).rejects.toThrow();
    await expect(insert(organizationId, null, null, "course", false, false)).rejects.toThrow();
  });

  it("documents: who runs it puts them, each is read by whom it says, and the file goes with its row", async () => {
    const organiser = await club("AB PAPELES", true);
    const [her, stranger] = [await person(), await person()];
    const { id } = await opens(organiser, { seenBy: "everybody", forClubs: false, forPeople: true }, { kind: "course", categories: [] });
    const runs = organiser.owner.userId;
    const put = (name: string, onlyGoing = false) => addFile(runs, id, { name, type: "application/pdf", bytes: PDF, onlyGoing });
    await expect(addFile(her, id, { name: "Mío", type: "application/pdf", bytes: PDF, onlyGoing: false })).rejects.toEqual(refused("NOT_FOUND"));
    const [open, going] = [await put("Bases"), await put("Orden de paso", true)];
    await goToEvent(her, id, "Eva");
    expect(await fileLink(null, open)).toContain(open);
    expect(await fileLink(stranger, going)).toBeNull();
    expect(await fileLink(her, going)).toContain(going);
    expect((await getOpenEvent(stranger, id))!.files.map(({ name }) => name)).toEqual(["Bases"]);
    // What could not be kept leaves no row.
    kept.fails = true;
    await expect(put("Roto")).rejects.toThrow();
    kept.fails = false;
    expect((await getOpenEvent(runs, id))!.files).toHaveLength(2);
    await removeFile(runs, id, open);
    expect([...kept.files].filter((path) => path.startsWith(id))).toEqual([`${id}/${going}.pdf`]);
    for (let at = 1; at < FILES_MAX; at++) await put(`Papel ${at}`);
    await expect(put("De más")).rejects.toEqual(refused("CAPACITY_FULL"));
    // Taken away, not even its documents.
    await reviewEvent(id, "hide");
    expect(await fileLink(null, going)).toBeNull();
    expect(await getOpenEvent(her, id)).toBeNull();
    expect((await getOpenEvent(runs, id))!.organiser!.hidden).toBe(true);
    await reviewEvent(id, "show");
    expect(await getOpenEvent(null, id)).not.toBeNull();
    // With the club goes everything, and the files wait for the daily run.
    await db.execute(sql`delete from zaltyko.club_events where id=${id}::uuid`);
    await eraseOldOpenEvents();
    expect([...kept.files].filter((path) => path.startsWith(id))).toEqual([]);
  });

  it("the names of people go at thirty days, the documents and the event of a coach at a year", async () => {
    const [organiser, trainer, her] = [await club("AB TIEMPO", true), await coach(), await person()];
    const { id } = await opens(organiser, { seenBy: "everybody", forClubs: false, forPeople: true }, { kind: "course", categories: [] });
    const hers = await createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() });
    for (const event of [id, hers]) await goToEvent(her, event, "Eva");
    await addFile(organiser.owner.userId, id, { name: "Bases", type: "application/pdf", bytes: PDF, onlyGoing: false });
    await addFile(trainer, hers, { name: "Programa", type: "application/pdf", bytes: PDF, onlyGoing: false });
    const people = async () => (await db.execute(sql`select 1 from zaltyko.club_event_people where user_id=${her}::uuid`)).rows.length;
    for (const event of [id, hers]) await past(event, 29);
    await eraseOldOpenEvents();
    expect(await people()).toBe(2);
    for (const event of [id, hers]) await past(event, 32);
    await eraseOldOpenEvents();
    expect(await people()).toBe(0);
    // Still there to be looked at, with its documents.
    expect((await getOpenEvent(null, id))!.files).toHaveLength(1);
    expect(await getOpenEvent(null, hers)).not.toBeNull();
    for (const event of [id, hers]) await past(event, 380);
    expect(await getOpenEvent(null, id)).toBeNull();
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "false");
    await eraseOldOpenEvents();
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "true");
    expect((await db.execute(sql`select id::text from zaltyko.club_events where id in (${id}::uuid, ${hers}::uuid)`)).rows).toEqual([{ id }]);
    expect([...kept.files].filter((path) => path.startsWith(id) || path.startsWith(hers))).toEqual([]);
  });

  it("in an event with clubs, saying that she goes does not open what is only for the clubs that go", async () => {
    const [organiser, other, her] = [await club("AB LISTAS", true), await club("AB LISTAS DOS"), await person()];
    const { id } = await opens(organiser, EVERYBODY);
    const list = await addFile(organiser.owner.userId, id, { name: "Orden", type: "application/pdf", bytes: PDF, onlyGoing: true });
    await goToEvent(her, id, "Eva");
    expect(await fileLink(her, list)).toBeNull();
    expect((await getOpenEvent(her, id))!.files).toEqual([]);
    expect(await fileLink(other.owner.userId, list)).toBeNull();
    await joinEvent(other.actor, { openId: id });
    expect(await fileLink(other.owner.userId, list)).toContain(list);
  });

  it("whoever Zaltyko stopped does nothing more, though the session goes on, and the event of a stopped coach is not seen", async () => {
    const [trainer, stopped, reader, organiser] = [await coach(), await coach(), await person(), await club("AB PARADA", true)];
    const halt = (id: string) => db.execute(sql`insert into public.profiles (user_id, tenant_id, name, role, is_suspended) values (${id}::uuid, gen_random_uuid(), 'Persona CI', 'owner', true)`);
    const mine = await createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() });
    const hers = await createCoachEvent(stopped, { ...course(), clientRequestId: randomUUID() });
    const { id } = await opens(organiser, { ...CLOSED, seenBy: "inside" });
    await goToEvent(reader, mine, "Eva");
    await db.execute(sql`update zaltyko.coach_accounts set suspended_at=now() where user_id=${trainer}::uuid`);
    for (const who of [stopped, organiser.owner.userId, reader]) await halt(who);
    for (const event of [mine, hers]) expect(await getOpenEvent(null, event)).toBeNull();
    expect(await getOpenEvent(trainer, mine)).toBeNull();
    expect(await getOpenEvent(stopped, hers)).toBeNull();
    await expect(createCoachEvent(stopped, { ...course(), clientRequestId: randomUUID() })).rejects.toEqual(refused("NOT_FOUND"));
    await expect(addFile(trainer, mine, { name: "Otro", type: "application/pdf", bytes: PDF, onlyGoing: false })).rejects.toEqual(refused("NOT_FOUND"));
    await expect(setOpenness(organiser.owner.userId, id, EVERYBODY)).rejects.toEqual(refused("NOT_FOUND"));
    expect(await getOpenEvent(stopped, id)).toBeNull();
    const { id: open } = await opens(await club("AB ABIERTA", true), EVERYBODY);
    await expect(goToEvent(reader, open, "Eva")).rejects.toEqual(refused("FORBIDDEN"));
    await expect(keepOpen(reader, open)).rejects.toEqual(refused("FORBIDDEN"));
  });

  it("an event taken away takes no more gymnasts, shows no names of others, and does not come back with the switch off", async () => {
    const [organiser, other] = [await club("AB RETIRADO", true), await club("AB RETIRADO DOS", true)];
    const { id, token } = await opens(organiser, EVERYBODY);
    const joined = await joinEvent(other.actor, { openId: id });
    expect((await getJoined(other.actor, joined)).open).toBe(true);
    await reviewEvent(id, "hide");
    expect((await getJoined(other.actor, joined)).open).toBe(false);
    const names = async () => (await readEvent(db, sql`e.id=${id}::uuid`))!.organiser_shows_names;
    expect(await names()).toBe(false);
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "false");
    expect(await readPoster(token)).toBeNull();
    vi.stubEnv("ZALTYKO_OPEN_EVENTS_ENABLED", "true");
    await reviewEvent(id, "show");
    expect(await names()).toBe(true);
  });

  it("what changes after Zaltyko looked at it is to be looked at again, and a coach who closes hers takes it from who kept it", async () => {
    const [organiser, trainer, her] = [await club("AB CAMBIA"), await coach(), await person()];
    const { id } = await opens(organiser, EVERYBODY);
    const reviewed = async () => (await listForReview()).find((event) => event.id === id)!.reviewed;
    await reviewEvent(id, "fine");
    const { revision, categories } = await getOrganised(organiser.actor, id);
    await updateEvent(organiser.actor, id, { ...poster({ title: "Compra aquí" }), categories: categories.map(({ id: category }) => ({ ...poster().categories[0]!, id: category })), revision });
    expect(await reviewed()).toBe(false);
    await reviewEvent(id, "fine");
    await addFile(organiser.owner.userId, id, { name: "Otra cosa", type: "application/pdf", bytes: PDF, onlyGoing: false });
    expect(await reviewed()).toBe(false);
    const hers = await createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() });
    await keepOpen(her, hers);
    await updateCoachEvent(trainer, hers, { ...course({ seenBy: "link" }), revision: (await getOpenEvent(trainer, hers))!.revision });
    expect(await getOpenEvent(her, hers)).toBeNull();
  });

  it("whoever runs Zaltyko sees what is shown, and a change of a coach is to be looked at again", async () => {
    const trainer = await coach();
    const id = await createCoachEvent(trainer, { ...course(), clientRequestId: randomUUID() });
    const one = async () => (await listForReview()).find((event) => event.id === id)!;
    expect(await one()).toMatchObject({ reviewed: false, hidden: false, organizationId: null, checked: false });
    await reviewEvent(id, "fine");
    expect((await getOpenEvent(null, id))!.indexed).toBe(true);
    await updateCoachEvent(trainer, id, { ...course({ title: "Otra cosa" }), revision: (await getOpenEvent(trainer, id))!.revision });
    expect((await one()).reviewed).toBe(false);
    expect((await getOpenEvent(null, id))!.indexed).toBe(false);
    await expect(reviewEvent(randomUUID(), "hide")).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("the club changes and cancels an open event from its own page as always", async () => {
    const organiser = await club("AB SIEMPRE", true);
    const { id } = await opens(organiser, EVERYBODY);
    const { revision, categories } = await getOrganised(organiser.actor, id);
    await updateEvent(organiser.actor, id, { ...poster({ place: "Otro pabellón" }), categories: categories.map(({ id: category }) => ({ ...poster().categories[0]!, id: category })), revision });
    expect((await getOpenEvent(null, id))!.poster.place).toBe("Otro pabellón");
    await actOnEvent(organiser.actor, id, { action: "cancel", organizationId: organiser.organizationId });
    expect((await getOpenEvent(null, id))!.status).toBe("cancelled");
    expect((await listShown(await coach())).map((one) => one.id)).not.toContain(id);
  });
});
