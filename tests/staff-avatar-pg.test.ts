import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { LEOTARD_COLORS, LEOTARD_CUTS } from "@/lib/club-ui/design";
import { BODIES, FACES, FIRST_COACH_LOOK, GLASSES, HAIR_COLORS, HAIR_STYLES, SKIN_TONES } from "@/lib/gymnast-avatar/look";
import { exportCanonicalAcademyData } from "@/modules/data-rights/application/canonical-academy-return";
import { getMyAvatar, getTeamAvatars, removeMyAvatar, saveMyAvatar } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import type { SaveStaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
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
const candidate = () => readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261225100000_staff_avatars_candidate.sql"), "utf8");
const MINE: SaveStaffAvatar = { look: { ...FIRST_COACH_LOOK, body: "hombre", face: "barba", hair: "rapado" }, color: "cielo", cut: "band" };

describe.skipIf(!disposablePgEnabled)("the drawing of the team on disposable PostgreSQL", () => {
  let academy: Academy;
  let other: Academy;
  let stranger: string;
  let applied = false;
  const rows = async () => Number((await db.execute(sql`select count(*)::int as n from zaltyko.staff_avatars`)).rows[0]!.n);
  const account = async () => {
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`ci-staff-avatar-${userId}@example.invalid`})`);
    return userId;
  };
  const member = async (organizationId: string, userId: string, role: string, status = "active") =>
    (
      await db.execute(sql`insert into zaltyko.organization_members (organization_id, user_id, role, status)
        values (${organizationId}::uuid, ${userId}::uuid, ${role}, ${status}) returning id::text`)
    ).rows[0]!.id as string;

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_STAFF_AVATAR_ENABLED", "true");
    academy = await seedAcademy("STAFF_AVATAR");
    other = await seedAcademy("STAFF_AVATAR_OTHER");
    stranger = await account();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (applied) await run("drop table zaltyko.staff_avatars");
  });
  beforeEach(async () => {
    if (applied) await db.execute(sql`delete from zaltyko.staff_avatars`);
  });

  it("is not there before the candidate, and nothing breaks", async () => {
    expect(await getMyAvatar(academy.owner.userId)).toBeNull();
    expect((await getTeamAvatars(academy.organizationId)).size).toBe(0);
    await expect(saveMyAvatar(academy.owner.userId, MINE)).rejects.toMatchObject({ status: 503 });
    await run(candidate());
    applied = true;
    await expect(run(candidate())).rejects.toThrow(/staff_avatars absent/);
  });

  it("is made, changed and removed by its own account", async () => {
    const me = academy.owner.userId;
    expect(await getMyAvatar(me)).toEqual({ saved: null, stored: false });
    await saveMyAvatar(me, MINE);
    await saveMyAvatar(me, { ...MINE, cut: "wave" });
    expect(await rows()).toBe(1);
    expect((await getMyAvatar(me))!.saved).toMatchObject({ look: MINE.look, leotard: { shape: "tracksuit", color: { id: "cielo" }, cut: { id: "wave" } } });
    expect(await getMyAvatar(other.owner.userId)).toEqual({ saved: null, stored: false });
    await removeMyAvatar(other.owner.userId);
    expect(await rows()).toBe(1);
    await removeMyAvatar(me);
    expect(await rows()).toBe(0);
  });

  it("keeps every choice of the app", async () => {
    const me = academy.owner.userId;
    const lists = { body: BODIES, hair: HAIR_STYLES, hairColor: HAIR_COLORS, skin: SKIN_TONES, glasses: GLASSES, face: FACES } as const;
    for (const [what, list] of Object.entries(lists)) {
      for (const { id } of list) await saveMyAvatar(me, { ...MINE, look: { ...MINE.look, [what]: id } });
    }
    for (const { id } of LEOTARD_COLORS) await saveMyAvatar(me, { ...MINE, color: id });
    for (const { id } of LEOTARD_CUTS) await saveMyAvatar(me, { ...MINE, cut: id });
    expect(await rows()).toBe(1);
  });

  it("is only for who works in a club, and who left can still see it and remove it", async () => {
    expect(await getMyAvatar(stranger)).toBeNull();
    await expect(saveMyAvatar(stranger, MINE)).rejects.toMatchObject({ status: 404 });
    const coach = await account();
    const membership = await member(academy.organizationId, coach, "coach");
    await saveMyAvatar(coach, MINE);
    await db.execute(sql`update zaltyko.organization_members set status='suspended' where id=${membership}::uuid`);
    expect((await getMyAvatar(coach))!.saved).not.toBeNull();
    await expect(saveMyAvatar(coach, MINE)).rejects.toMatchObject({ status: 404 });
    await removeMyAvatar(coach);
    expect(await getMyAvatar(coach)).toBeNull();
  });

  it("is seen in the team of their club, only while they are in it, and in no other", async () => {
    const coach = await account();
    const membership = await member(academy.organizationId, coach, "coach");
    await saveMyAvatar(coach, MINE);
    expect([...(await getTeamAvatars(academy.organizationId)).keys()]).toEqual([membership]);
    expect((await getTeamAvatars(other.organizationId)).size).toBe(0);
    vi.stubEnv("ZALTYKO_STAFF_AVATAR_ENABLED", "false");
    expect((await getTeamAvatars(academy.organizationId)).size).toBe(0);
    expect(await getMyAvatar(coach)).toBeNull();
    vi.stubEnv("ZALTYKO_STAFF_AVATAR_ENABLED", "true");
    await db.execute(sql`update zaltyko.organization_members set status='suspended' where id=${membership}::uuid`);
    expect((await getTeamAvatars(academy.organizationId)).size).toBe(0);
  });

  it("goes with the account", async () => {
    const coach = await account();
    await member(academy.organizationId, coach, "coach");
    await saveMyAvatar(coach, MINE);
    await db.execute(sql`delete from auth.users where id=${coach}::uuid`);
    expect(await rows()).toBe(0);
  });

  it("drops what this version does not know", async () => {
    await saveMyAvatar(academy.owner.userId, MINE);
    await db.execute(sql`update zaltyko.staff_avatars set hair='retirado'`);
    expect(await getMyAvatar(academy.owner.userId)).toEqual({ saved: null, stored: true });
    expect((await getTeamAvatars(academy.organizationId)).size).toBe(0);
  });

  it("is not in the data that a club takes away, which does not even name it", async () => {
    await saveMyAvatar(academy.owner.userId, MINE);
    const { body } = await exportCanonicalAcademyData({ userId: academy.owner.userId, organizationId: academy.organizationId });
    expect(body).not.toContain("staff_avatars");
  });
});
