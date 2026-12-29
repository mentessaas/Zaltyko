import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { exportCanonicalAcademyData } from "@/modules/data-rights/application/canonical-academy-return";
import { validateCanonicalAcademyArchive } from "@/modules/data-rights/application/verify-canonical-academy-archive";
import {
  getGroupSeason,
  getSeasonOfClass,
  listSeasonGroups,
  removeGroupSeason,
  saveGroupSeason,
  startingAnswers,
} from "@/modules/group-season/application/season-service";
import type { SeasonAnswers } from "@/modules/group-season/domain/answers";
import { startingAsks } from "@/modules/group-season/domain/macro/own";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy, type Actor } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** Runs the candidate file as it is, with its own begin and commit. */
async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
const candidate = () => readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261227160000_group_seasons_candidate.sql"), "utf8");

const answers: SeasonAnswers = {
  who: "base1", programme: "rfeg-2027", from: "2026-09-14", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [{ date: "2027-05-08", name: "Autonómico" }],
  off: [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }], days: [2, 4], minutes: 90, girls: 9, youngest: 8, picks: {}, exercises: [], own: null, asks: [],
  controls: [{ on: "2026-10-20", marks: { "f-pino": 2, subir: 1 } }], past: [{ until: "2026-11-02", was: { days: [2] } }],
  routines: { who: "base1", given: { BB: { order: [0, 2, 1, 3, 4, 5] } } },
};
/** They do not compete. */
const playing: SeasonAnswers = {
  who: "iniciacion", from: "2026-09-14", to: "2027-06-25", main: null, off: [], days: [2, 4], minutes: 60, girls: 9, youngest: 7, known: ["rod-adelante"], wish: ["rue-lateral"], out: {}, more: { "rod-atras": 1 }, since: null,
};

describe.skipIf(!disposablePgEnabled)("the season of a group on disposable PostgreSQL", () => {
  let academy: Academy;
  let other: Academy;
  let coach: Actor;
  let away: Actor;
  let group: string;
  let far: string;
  let session: string;
  let applied = false;

  const at = (locationId = academy.locationIds[0]!) => ({ organizationId: academy.organizationId, locationId });
  const save = (actor: Actor, change: object = {}, groupId = group) =>
    saveGroupSeason({ actor, groupId, command: { ...at(), expectedRevision: null, answers, ...change } });
  const open = (actor: Actor, groupId = group, query = at()) => getGroupSeason({ actor, groupId, query });
  const rows = async () => Number((await db.execute(sql`select count(*)::int as n from zaltyko.group_seasons`)).rows[0]!.n);

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["ZALTYKO_GROUP_SEASON_ENABLED", "ZALTYKO_CLASS_BUILDER_ENABLED", "ZALTYKO_NEW_UI_ENABLED"]) vi.stubEnv(flag, "true");
    academy = await seedAcademy("SEASON", 2);
    other = await seedAcademy("SEASON OTHER");
    coach = await academy.member("coach", academy.locationIds[0]);
    away = await academy.member("coach", academy.locationIds[1]);
    group = await academy.group("Base 1");
    far = await academy.group("Base 2", { locationId: academy.locationIds[1] });
    const classId = await academy.classTemplate("Base 1");
    await academy.link(group, classId);
    for (const day of [2, 4]) {
      await db.execute(sql`insert into zaltyko.class_template_weekdays (organization_id, class_template_id, iso_weekday, starts_at_local, ends_at_local)
        values (${academy.organizationId}::uuid, ${classId}::uuid, ${day}, '17:00', '18:30')`);
    }
    for (const [name, born] of [["Alba", "9 years 2 months"], ["Vera", "7 years 11 months"], ["Sin", null]] as const) {
      const id = await academy.athlete(name);
      await academy.existingMembership(group, id);
      if (born) {
        await db.execute(sql`update zaltyko.people set date_of_birth = (current_date - ${born}::interval)::date
          where id = (select person_id from zaltyko.athletes where id = ${id}::uuid)`);
      }
    }
    session = randomUUID();
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${session}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, 'scheduled',
        ((current_date + 2)::timestamp + time '17:00') at time zone 'Europe/Madrid', ((current_date + 2)::timestamp + time '18:30') at time zone 'Europe/Madrid')`);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (applied) await run("drop table zaltyko.group_seasons");
  });
  beforeEach(async () => {
    if (applied) await db.execute(sql`delete from zaltyko.group_seasons`);
  });

  it("is simply not there before the table is", async () => {
    await expect(open(coach)).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE", status: 503 });
    await expect(save(coach)).rejects.toMatchObject({ status: 503 });
    expect(await getSeasonOfClass({ ...at(), sessionId: session })).toBeNull();
    expect(await listSeasonGroups(academy.organizationId)).toBeNull();
    await run(candidate());
    applied = true;
    await expect(run(candidate())).rejects.toThrow(/group_seasons absent/);
  });

  it("starts from what the club knows, and only the age of the youngest", async () => {
    const view = await open(coach);
    expect(view).toMatchObject({ group: { id: group, name: "Base 1" }, today: academy.today, saved: null, known: { days: [2, 4], minutes: 90, girls: 3, youngest: 7 } });
    expect(view.sessions.map(({ id }) => id)).toEqual([session]);
    expect(startingAnswers(view)).toMatchObject({ days: [2, 4], minutes: 90, girls: 3, youngest: 7 });
    expect(JSON.stringify(view)).not.toMatch(/Alba|Vera/);
  });

  it("is written by the direction and by the coaches of the site, and reads back the same", async () => {
    const { revision, replayed } = await save(coach);
    expect(replayed).toBe(false);
    // The answer was lost and she sends it again.
    expect(await save(coach)).toEqual({ revision, replayed: true });
    expect((await open(academy.owner)).saved).toEqual({ answers, revision });
    expect(await save(academy.owner, { expectedRevision: revision, answers: { ...answers, days: [1, 2, 4] } })).toEqual({ revision: revision + 1, replayed: false });
    const audit = await db.execute(sql`select action, after from zaltyko.audit_log where organization_id = ${academy.organizationId}::uuid and target_type = 'group_season' order by created_at`);
    expect(audit.rows.map(({ action }) => action)).toEqual(["group_season.created", "group_season.updated"]);
    expect(JSON.stringify(audit.rows)).not.toMatch(/f-pino|Autonómico/);
  });

  it("prepares the levels of its own sport, and refuses the ones of another", async () => {
    const as = async (discipline: string | null) => {
      if (!discipline) return db.execute(sql`update zaltyko.groups set program_id = null where id = ${group}::uuid`);
      const [profile, sport, program] = [randomUUID(), randomUUID(), randomUUID()];
      await db.execute(sql`insert into zaltyko.sport_profiles (id, country_code, discipline_key, profile_version) values (${profile}::uuid, 'ES', ${discipline}, ${`season-${profile.slice(0, 8)}`})`);
      await db.execute(sql`insert into zaltyko.organization_sports (id, organization_id, country_code, sport_profile_id, role) values (${sport}::uuid, ${academy.organizationId}::uuid, 'ES', ${profile}::uuid, 'additional')`);
      await db.execute(sql`insert into zaltyko.programs (id, organization_id, name, status, kind, organization_sport_id)
        values (${program}::uuid, ${academy.organizationId}::uuid, ${discipline}, 'active', 'gymnastics_sport', ${sport}::uuid)`);
      return db.execute(sql`update zaltyko.groups set program_id = ${program}::uuid where id = ${group}::uuid`);
    };
    const of = (who: string) => ({ ...answers, who, picks: {}, controls: [], past: [], routines: undefined });
    try {
      for (const [discipline, sports, mine, others] of [
        [null, ["gaf", "gam"], ["base1", "gam2"], ["gri3"]],
        ["artistic_male", ["gam"], ["gam2"], ["base1", "grc3", "iniciacion"]],
        ["rhythmic", ["gr"], ["gri3", "grc3"], ["base1", "gam2", "iniciacion"]],
      ] as const) {
        await as(discipline);
        expect((await open(coach)).known.sports).toEqual(sports);
        expect(startingAnswers(await open(coach)).who).toBe({ gaf: "iniciacion", gam: "gam1", gr: "gri1" }[sports[0]]);
        expect((await listSeasonGroups(academy.organizationId))?.has(group)).toBe(true);
        for (const who of mine) {
          await db.execute(sql`delete from zaltyko.group_seasons`);
          await save(coach, { answers: of(who) });
          expect((await open(coach)).saved?.answers?.who).toBe(who);
          // The plan of its class finds it too.
          expect((await getSeasonOfClass({ ...at(), sessionId: session }))?.answers?.who).toBe(who);
        }
        await db.execute(sql`delete from zaltyko.group_seasons`);
        for (const who of others) await expect(save(coach, { answers: who === "iniciacion" ? playing : of(who) })).rejects.toMatchObject({ code: "INVALID_RELATION", status: 422 });
        expect(await rows()).toBe(0);
      }
      // A sport that has no season.
      await as("trampoline");
      await expect(open(coach)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect((await listSeasonGroups(academy.organizationId))?.has(group)).toBe(false);
    } finally {
      await as(null);
    }
  });

  it("offers the list that another group of the same site has made its own, and no other", async () => {
    const own = { name: "Nivel 7", stage: 5, five: false };
    const asks = [...startingAsks("gaf", 5), "gaf:BB:3.201"];
    const level = (list: string[], sport = "gaf") => ({ ...answers, who: `own-${sport}`, own: { ...own }, asks: list, picks: {}, controls: [], past: [], routines: undefined });
    const second = await academy.group("Nivel 7 tarde");
    // The one of the other site, one that is not changed, and one of another club.
    const plain = await academy.group("Nivel 7 noche");
    const theirs = await other.group("De otro club");
    await save(coach, { answers: level(asks) }, second);
    await save(coach, { answers: level(startingAsks("gaf", 5)) }, plain);
    await saveGroupSeason({ actor: away, groupId: far, command: { ...at(academy.locationIds[1]), expectedRevision: null, answers: level([...asks, "gaf:FX:2.201"]) } });
    await saveGroupSeason({ actor: other.owner, groupId: theirs, command: { organizationId: other.organizationId, locationId: other.locationIds[0]!, expectedRevision: null, answers: level([...asks, "gaf:FX:2.202"]) } });
    expect((await open(coach)).written).toEqual([{ group: "Nivel 7 tarde", sport: "gaf", own, asks }]);
    expect((await open(coach, second)).written).toEqual([]);
    expect((await open(away, far, at(academy.locationIds[1]))).written).toEqual([]);
  });

  it("does not cover what somebody else changed", async () => {
    const { revision } = await save(coach);
    await save(academy.owner, { expectedRevision: revision, answers: { ...answers, minutes: 120 } });
    await expect(save(coach, { expectedRevision: revision, answers: { ...answers, minutes: 60 } })).rejects.toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    await expect(save(coach, { answers: { ...answers, minutes: 60 } })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await open(coach)).saved).toMatchObject({ revision: revision + 1, answers: { minutes: 120 } });
  });

  it("does not exist for another site, another club or a group that is over", async () => {
    await save(coach);
    await expect(open(away)).rejects.toMatchObject({ status: 403 });
    await expect(open(academy.owner, far)).rejects.toMatchObject({ status: 404 });
    await expect(open(other.owner)).rejects.toMatchObject({ status: 403 });
    await expect(save(other.owner)).rejects.toMatchObject({ status: 403 });
    await expect(open(academy.owner, randomUUID())).rejects.toMatchObject({ status: 404 });
    await db.execute(sql`update zaltyko.groups set status = 'archived' where id = ${far}::uuid`);
    await expect(open(academy.owner, far, at(academy.locationIds[1]))).rejects.toMatchObject({ status: 404 });
    expect(await rows()).toBe(1);
  });

  it("tells the plan of a class which season it belongs to", async () => {
    const asked = { ...at(), sessionId: session };
    expect(await getSeasonOfClass(asked)).toMatchObject({ groupId: group, groupName: "Base 1", answers: null, country: "ES" });
    await save(coach);
    expect(await getSeasonOfClass(asked)).toMatchObject({ groupId: group, answers });
    expect(await getSeasonOfClass({ ...asked, organizationId: other.organizationId })).toBeNull();
    expect((await listSeasonGroups(academy.organizationId))!.get(group)).toBe(true);
    expect((await listSeasonGroups(other.organizationId))!.has(group)).toBe(false);
  });

  it("is prepared again when what is stored is no longer understood", async () => {
    const { revision } = await save(coach);
    await db.execute(sql`update zaltyko.group_seasons set answers = '{"who":"otro"}'::jsonb`);
    expect((await open(coach)).saved).toEqual({ answers: null, revision });
    expect(await save(coach, { expectedRevision: revision })).toEqual({ revision: revision + 1, replayed: false });
    await db.execute(sql`update zaltyko.group_seasons set rules = rules - 1`);
    expect((await open(coach)).saved!.answers).toBeNull();
  });

  it("is removed by who sees the last version, and an old page does not write over the next one", async () => {
    await save(coach);
    const remove = (expectedRevision: number) => removeGroupSeason({ actor: coach, groupId: group, command: { ...at(), expectedRevision } });
    // It was made a while ago, and a page is still open with it.
    const { rows: [old] } = await db.execute<{ revision: number }>(sql`update zaltyko.group_seasons set revision = revision - 10 returning revision`);
    await expect(remove(old!.revision + 1)).rejects.toMatchObject({ status: 409 });
    await remove(old!.revision);
    await remove(old!.revision);
    expect(await rows()).toBe(0);
    expect(await save(academy.owner, { answers: { ...answers, minutes: 60 } })).toMatchObject({ replayed: false });
    await expect(save(coach, { expectedRevision: old!.revision })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await open(coach)).saved).toMatchObject({ answers: { minutes: 60 } });
  });

  it("is nobody else's: no client reads it, and it goes with its group", async () => {
    await save(coach);
    const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
    await client.connect();
    try {
      for (const role of ["anon", "authenticated", "service_role"]) {
        await client.query(`set role ${role}`);
        await expect(client.query("select * from zaltyko.group_seasons")).rejects.toThrow(/permission denied/);
        await client.query("reset role");
      }
    } finally {
      await client.end();
    }
    await expect(db.execute(sql`update zaltyko.group_seasons set answers = '[]'::jsonb`)).rejects.toThrow();
    await expect(db.execute(sql`update zaltyko.group_seasons set answers = jsonb_build_object('who', repeat('x', 20000))`)).rejects.toThrow();
  });

  it("is in what the club takes with it, without what is not classified", async () => {
    await save(coach);
    await db.execute(sql`update zaltyko.group_seasons set answers = answers || '{"nota":"sin clasificar"}'::jsonb`);
    const { body } = await exportCanonicalAcademyData({ userId: academy.owner.userId, organizationId: academy.organizationId });
    expect(JSON.parse(body).data.group_seasons).toEqual([expect.objectContaining({ group_id: group, revision: expect.any(Number), answers })]);
    expect(body).not.toContain("sin clasificar");
    // The other kind of season goes whole too.
    const { revision } = (await open(coach)).saved!;
    await save(coach, { expectedRevision: revision, answers: playing });
    const again = await exportCanonicalAcademyData({ userId: academy.owner.userId, organizationId: academy.organizationId });
    expect(JSON.parse(again.body).data.group_seasons[0].answers).toEqual(playing);
    expect(validateCanonicalAcademyArchive({ body: again.body, organizationId: academy.organizationId })).toMatchObject({ valid: true });
    expect(validateCanonicalAcademyArchive({ body, organizationId: academy.organizationId })).toMatchObject({ valid: true });
  });
});
