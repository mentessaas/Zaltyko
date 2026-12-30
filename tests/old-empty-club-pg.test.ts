import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { findLegacyAcademyMemberships } from "@/lib/auth/legacy-academy-access";
import { resolveUserHome } from "@/lib/auth/resolve-user-home";
import { bootstrapOrganization } from "@/modules/organizations/application/bootstrap-organization";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";

describe.skipIf(!disposablePgEnabled)("somebody with a club of the version before this one, on disposable PostgreSQL", { timeout: 30_000 }, () => {
  beforeEach(() => assertDisposablePostgres());

  async function oldClub(role: "owner" | "coach" = "owner") {
    const [userId, profileId, academyId, tenantId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`old-${userId}@example.invalid`})`);
    await db.execute(sql`insert into public.profiles (id, user_id, tenant_id, role) values (${profileId}::uuid, ${userId}::uuid, ${tenantId}::uuid, ${role})
      on conflict (user_id) do update set id = excluded.id, tenant_id = excluded.tenant_id, role = excluded.role`);
    let ownerId = profileId;
    if (role === "coach") {
      const boss = randomUUID();
      ownerId = randomUUID();
      await db.execute(sql`insert into auth.users (id, email) values (${boss}::uuid, ${`old-${boss}@example.invalid`})`);
      await db.execute(sql`insert into public.profiles (id, user_id, tenant_id, role) values (${ownerId}::uuid, ${boss}::uuid, ${tenantId}::uuid, 'owner')
        on conflict (user_id) do update set id = excluded.id, tenant_id = excluded.tenant_id`);
    }
    await db.execute(sql`insert into public.academies (id, tenant_id, name, owner_id) values (${academyId}::uuid, ${tenantId}::uuid, 'Club de antes', ${ownerId}::uuid)`);
    await db.execute(sql`insert into public.memberships (user_id, academy_id, role) values (${userId}::uuid, ${academyId}::uuid, ${role})`);
    const gymnast = () => db.execute(sql`insert into public.athletes (tenant_id, academy_id, name) values (${tenantId}::uuid, ${academyId}::uuid, 'Lucía')`);
    const start = () =>
      bootstrapOrganization({
        userId, organizationName: "Club nuevo", locationName: "Pabellón", countryCode: "ES", timezone: "Europe/Madrid", primaryDiscipline: "artistic",
        additionalDisciplines: [], complementaryActivities: [], idempotencyKey: `old-club-${randomUUID()}`,
      });
    return { userId, academyId, gymnast, start };
  }

  it("opens a new one when the old one has no gymnast, and leaves the old one as it was", async () => {
    const { userId, academyId, start } = await oldClub();
    expect(await findLegacyAcademyMemberships(userId)).toEqual([]);
    expect(await resolveUserHome({ userId })).toMatchObject({ destination: "owner_setup", redirectUrl: "/owner/setup" });
    await expect(start()).resolves.toMatchObject({ organizationId: expect.any(String) });
    expect((await db.execute(sql`select name from public.academies where id = ${academyId}::uuid`)).rows).toEqual([{ name: "Club de antes" }]);
  });

  it("still asks a person to look at it when there is a gymnast in it", async () => {
    const { userId, gymnast, start } = await oldClub();
    await gymnast();
    expect(await findLegacyAcademyMemberships(userId)).toHaveLength(1);
    await expect(start()).rejects.toMatchObject({ status: 409, details: { reason: "legacy-academy-link-required" } });
  });

  it("is no way round for a club that Zaltyko stopped, nor for who may not sign in", async () => {
    const [stopped, held, person, shut] = [await oldClub(), await oldClub(), await oldClub(), await oldClub()];
    await db.execute(sql`update public.academies set is_suspended = true where id = ${stopped.academyId}::uuid`);
    await db.execute(sql`update public.academies set status = 'fraud_hold', fraud_hold_at = now(), fraud_hold_reason = 'manual_review' where id = ${held.academyId}::uuid`);
    await db.execute(sql`update public.profiles set is_suspended = true where user_id = ${person.userId}::uuid`);
    await db.execute(sql`update public.profiles set can_login = false where user_id = ${shut.userId}::uuid`);
    for (const { userId, start } of [stopped, held, person, shut]) {
      expect(await findLegacyAcademyMemberships(userId)).toHaveLength(1);
      await expect(start()).rejects.toMatchObject({ status: 409 });
    }
  });

  it("changes nothing for a coach of an old club", async () => {
    const { userId, start } = await oldClub("coach");
    expect(await findLegacyAcademyMemberships(userId)).toHaveLength(1);
    await expect(start()).rejects.toMatchObject({ status: 409 });
  });
});
