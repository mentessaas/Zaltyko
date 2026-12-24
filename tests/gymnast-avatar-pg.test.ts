import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { BOWS, FIRST_LOOK, GLASSES, type GymnastLook, HAIR_COLORS, HAIR_STYLES, SKIN_TONES } from "@/lib/gymnast-avatar/look";
import { exportCanonicalAcademyData } from "@/modules/data-rights/application/canonical-academy-return";
import { getFamilyHome } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { forgetAvatarsWithoutFamily, getClubAvatar, removeFamilyAvatar, saveFamilyAvatar } from "@/modules/gymnast-avatar/application/gymnast-avatar-service";
import { getAthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { seedAcademy } from "./helpers/group-class-fixture";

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
const candidate = () => readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261224150000_athlete_avatars_candidate.sql"), "utf8");
const AFRO = { ...FIRST_LOOK, hair: "afro", skin: "t7" } as const;

describe.skipIf(!disposablePgEnabled)("the gymnast of each family on disposable PostgreSQL", () => {
  let academy: Academy;
  let alma: string;
  let vera: string;
  let mother: string;
  let father: string;
  let stranger: string;
  let familyId: string;
  let applied = false;

  const account = async () => {
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`ci-avatar-${userId}@example.invalid`})`);
    return userId;
  };
  const link = async (ofFamily: string, userId: string) =>
    db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid
      where id = (select guardian_id from zaltyko.family_guardians where family_id = ${ofFamily}::uuid)`);
  const home = async (userId: string, athleteId: string) =>
    getFamilyHome({ userId, athleteId, access: await resolveFamilyPortalAccess({ userId }) });
  const record = async (athleteId: string) =>
    getAthleteRecord(await resolveOwnerScope({ userId: academy.owner.userId, organizationId: academy.organizationId }), {
      athleteId,
      userId: academy.owner.userId,
    });
  const allowedBy = async () => (await db.execute(sql`select shown_to_club_by_user_id::text as id from zaltyko.athlete_avatars`)).rows[0]!.id;
  const access = (ofFamily: string, on: boolean) =>
    db.execute(sql`update zaltyko.family_guardians set can_view_athletes = ${on} where family_id = ${ofFamily}::uuid`);
  const rows = async () => Number((await db.execute(sql`select count(*)::int as n from zaltyko.athlete_avatars`)).rows[0]!.n);
  const save = (userId: string, athleteId: string, showToClub?: boolean) => saveFamilyAvatar({ userId, athleteId, look: AFRO, showToClub });

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "true");
    academy = await seedAcademy("AVATAR");
    alma = await academy.athlete("Alma", "Vega Ruiz");
    vera = await academy.athlete("Vera", "Campos");
    [mother, father, stranger] = [await account(), await account(), await account()];
    const contact = (name: string) => ({ name, email: `ci-avatar-${randomUUID()}@example.invalid`, phone: "+34600000000" });
    const one = await family(academy, [alma], contact("Rosa"));
    familyId = one.familyId;
    await link(one.familyId, mother);
    // Each parent has a family of their own with her: both may see her.
    await link((await family(academy, [alma], contact("Luis"))).familyId, father);
    await link((await family(academy, [vera], contact("Pilar"))).familyId, stranger);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (applied) await run("drop table zaltyko.athlete_avatars");
  });
  beforeEach(async () => {
    if (applied) await db.execute(sql`delete from zaltyko.athlete_avatars`);
  });

  it("is simply not there before the table is", async () => {
    expect((await home(mother, alma)).avatar).toBeNull();
    expect(await record(alma)).not.toHaveProperty("avatar");
    await expect(save(mother, alma)).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE", status: 503 });
    await run(candidate());
    applied = true;
    await expect(run(candidate())).rejects.toThrow(/athlete_avatars absent/);
  });

  it("is one for the whole family: either parent sees her and changes her", async () => {
    expect((await home(mother, alma)).avatar).toEqual({ look: null, shownToClub: false });
    await save(mother, alma);
    expect((await home(father, alma)).avatar).toEqual({ look: AFRO, shownToClub: false });
    await saveFamilyAvatar({ userId: father, athleteId: alma, look: FIRST_LOOK, showToClub: false });
    expect((await home(mother, alma)).avatar!.look).toEqual(FIRST_LOOK);
    expect(await rows()).toBe(1);
  });

  it("takes everything that can be chosen", async () => {
    const lists = { hair: HAIR_STYLES, hairColor: HAIR_COLORS, skin: SKIN_TONES, glasses: GLASSES, bow: BOWS };
    for (const [what, list] of Object.entries(lists)) {
      for (const { id } of list) {
        const look = { ...FIRST_LOOK, [what]: id } as GymnastLook;
        await saveFamilyAvatar({ userId: mother, athleteId: alma, look, showToClub: false });
        expect((await home(mother, alma)).avatar!.look).toEqual(look);
      }
    }
  });

  it("gives another family, and an unknown gymnast, the same 404", async () => {
    await save(mother, alma);
    for (const [userId, athleteId] of [[stranger, alma], [mother, vera], [mother, randomUUID()]] as const) {
      await expect(save(userId, athleteId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
      await expect(removeFamilyAvatar({ userId, athleteId })).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    }
    expect((await home(mother, alma)).avatar!.look).toEqual(AFRO);
    expect(await rows()).toBe(1);
  });

  it("is seen by the club only while a parent wants it", async () => {
    await save(mother, alma);
    expect(await record(alma)).not.toHaveProperty("avatar");
    await save(mother, alma, true);
    expect((await record(alma)).avatar).toEqual(AFRO);
    // The other parent changes her hair: what was decided stays, and so does who decided it.
    await save(father, alma);
    expect((await record(alma)).avatar).toEqual(AFRO);
    expect(await allowedBy()).toBe(mother);
    await save(father, alma, false);
    expect(await record(alma)).not.toHaveProperty("avatar");
    // A page that the mother left open does not show her again.
    await save(mother, alma);
    expect(await record(alma)).not.toHaveProperty("avatar");
    expect((await home(mother, alma)).avatar!.shownToClub).toBe(false);
    // Another club never reaches her, whatever id it asks for.
    await save(mother, alma, true);
    expect(await getClubAvatar({ organizationId: randomUUID(), athleteId: alma })).toBeNull();
  });

  it("goes when a parent removes her, also twice and also with the switch off", async () => {
    await save(mother, alma, true);
    vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "false");
    try {
      expect((await home(mother, alma)).avatar).toBeNull();
      expect(await record(alma)).not.toHaveProperty("avatar");
      await removeFamilyAvatar({ userId: father, athleteId: alma });
      await removeFamilyAvatar({ userId: father, athleteId: alma });
      expect(await rows()).toBe(0);
    } finally {
      vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "true");
    }
  });

  it("stops at once when the club withdraws the access of that family", async () => {
    await save(mother, alma, true);
    await access(familyId, false);
    try {
      await expect(save(mother, alma)).rejects.toMatchObject({ code: "NOT_FOUND" });
      // The permission was hers: without her, the club sees nothing until the father says so.
      expect(await record(alma)).not.toHaveProperty("avatar");
      expect((await home(father, alma)).avatar).toEqual({ look: AFRO, shownToClub: false });
      await save(father, alma, true);
      expect((await record(alma)).avatar).toEqual(AFRO);
      expect(await allowedBy()).toBe(father);
    } finally {
      await access(familyId, true);
    }
  });

  it("can still be removed by who saved her when the club has withdrawn the access", async () => {
    await save(mother, alma, true);
    await access(familyId, false);
    try {
      await removeFamilyAvatar({ userId: mother, athleteId: alma });
      expect(await rows()).toBe(0);
      await expect(removeFamilyAvatar({ userId: mother, athleteId: alma })).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      await access(familyId, true);
    }
  });

  it("does not outlive the link that made her: archived, out of the family or without access", async () => {
    const ways: Array<[() => Promise<unknown>, () => Promise<unknown>]> = [
      [() => access(familyId, false), () => access(familyId, true)],
      [
        () => db.execute(sql`update zaltyko.athletes set is_active = false where id = ${alma}::uuid`),
        () => db.execute(sql`update zaltyko.athletes set is_active = true where id = ${alma}::uuid`),
      ],
      [
        () => db.execute(sql`update zaltyko.family_members set ends_on = '2026-10-01' where family_id = ${familyId}::uuid`),
        () => db.execute(sql`update zaltyko.family_members set ends_on = null where family_id = ${familyId}::uuid`),
      ],
    ];
    for (const [end, undo] of ways) {
      await save(mother, alma, true);
      await save(stranger, vera);
      expect(await forgetAvatarsWithoutFamily()).toBe(0);
      await end();
      try {
        expect(await getClubAvatar({ organizationId: academy.organizationId, athleteId: alma })).toBeNull();
        expect(await forgetAvatarsWithoutFamily()).toBe(1);
        expect(await rows()).toBe(1);
      } finally {
        await undo();
      }
    }
  });

  it("stays, out of sight, while the club is only suspended", async () => {
    await save(mother, alma, true);
    await db.execute(sql`update zaltyko.organizations set status = 'suspended' where id = ${academy.organizationId}::uuid`);
    try {
      expect(await getClubAvatar({ organizationId: academy.organizationId, athleteId: alma })).toBeNull();
      expect(await forgetAvatarsWithoutFamily()).toBe(0);
    } finally {
      await db.execute(sql`update zaltyko.organizations set status = 'trial' where id = ${academy.organizationId}::uuid`);
    }
  });

  it("is not for who only pays", async () => {
    await save(mother, alma);
    await access(familyId, false);
    try {
      // She still pays the fees, and has never been given the gymnasts.
      await db.execute(sql`update zaltyko.athlete_avatars set saved_by_user_id = ${father}::uuid`);
      await expect(save(mother, alma)).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(removeFamilyAvatar({ userId: mother, athleteId: alma })).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      await access(familyId, true);
    }
  });

  it("goes with the account that saved her", async () => {
    const other = await account();
    await db.execute(sql`insert into zaltyko.athlete_avatars (organization_id, athlete_id, hair, hair_color, skin, glasses, bow, saved_by_user_id)
      values (${academy.organizationId}::uuid, ${vera}::uuid, 'mono', 'negro', 't1', 'no', 'no', ${other}::uuid)`);
    await db.execute(sql`delete from auth.users where id = ${other}::uuid`);
    expect(await rows()).toBe(0);
    // And with it goes the permission it gave to the club.
    await save(mother, alma);
    const third = await account();
    await db.execute(sql`update zaltyko.athlete_avatars set shown_to_club_at = now(), shown_to_club_by_user_id = ${third}::uuid`);
    await db.execute(sql`delete from auth.users where id = ${third}::uuid`);
    expect(await rows()).toBe(1);
    expect(await getClubAvatar({ organizationId: academy.organizationId, athleteId: alma })).toBeNull();
  });

  it("shows no code that the app no longer knows", async () => {
    await save(mother, alma, true);
    await db.execute(sql`update zaltyko.athlete_avatars set hair = 'retirado'`);
    expect((await home(mother, alma)).avatar).toEqual({ look: null, shownToClub: true });
    expect(await record(alma)).not.toHaveProperty("avatar");
  });

  it("is counted, and not told, when the club takes its data", async () => {
    await save(mother, alma, true);
    const { body } = await exportCanonicalAcademyData({ userId: academy.owner.userId, organizationId: academy.organizationId });
    const bundle = JSON.parse(body) as { data: Record<string, unknown>; coverage: { excludedTables: Array<Record<string, unknown>> } };
    expect(bundle.data).not.toHaveProperty("athlete_avatars");
    expect(bundle.coverage.excludedTables).toContainEqual(expect.objectContaining({ table: "athlete_avatars", rowCount: 1, valuesExported: false }));
    expect(body).not.toContain("afro");
  });
});
