import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getFamilyHome } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { charge, family } from "./helpers/family-fixture";
import { seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

describe.skipIf(!disposablePgEnabled)("the home of the family on disposable PostgreSQL", () => {
  let vegas: string;
  let others: string;
  let lucia: string;
  let noa: string;
  let sister: string;
  let academy: Academy;
  let payer: { familyId: string; payerId: string };

  /** A family whose tutor has an account. */
  const account = async (academy: Academy, athleteIds: string[], name: string) => {
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`ci-home-${userId}@example.invalid`})`);
    const ids = await family(academy, athleteIds, { name, email: `ci-home-${randomUUID()}@example.invalid`, phone: "+34600000000" });
    await db.execute(sql`
      update zaltyko.guardians set auth_user_id = ${userId}::uuid
      where id = (select guardian_id from zaltyko.family_guardians where family_id = ${ids.familyId}::uuid)`);
    return { userId, ...ids };
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("FAMILIA");
    const base = await academy.group("Base 3");
    const secret = await academy.group("Conjunto de otra familia");
    lucia = await academy.athlete("Lucía", "Vega Ruiz");
    noa = await academy.athlete("Noa", "Campos");
    await academy.existingMembership(base, lucia);
    await academy.existingMembership(secret, noa);
    sister = await academy.athlete("Triana", "Vega Ruiz");
    const one = await account(academy, [lucia, sister], "Rosa");
    payer = one;
    const two = await account(academy, [noa], "Pilar");
    await charge(academy, { family: one, athleteId: lucia, reference: "CI-LUCIA", cents: 4500, dueOn: "2026-12-05" });
    await charge(academy, { family: two, athleteId: noa, reference: "CI-NOA", cents: 9900, dueOn: "2026-12-05" });
    [vegas, others] = [one.userId, two.userId];
  });
  const home = async (userId: string, athleteId: string) =>
    getFamilyHome({ userId, athleteId, access: await resolveFamilyPortalAccess({ userId }) });

  it("gives a family its gymnast, her group and its own fees, and nothing of the others", async () => {
    const seen = await home(vegas, lucia);
    expect(seen).toMatchObject({ groupName: "Base 3", missing: [], timezone: "Europe/Madrid", kids: expect.arrayContaining([expect.objectContaining({ athleteId: lucia, name: "Lucía Vega" })]) });
    expect(seen.kids).toHaveLength(2);
    expect(Object.values(seen.feeOwners)).toEqual([["Lucía Vega"]]);
    expect(seen.look.color && seen.look.cut).toBeTruthy();
    expect(seen.fees!.fees.map(({ reference, pendingCents }) => [reference, pendingCents])).toEqual([["CI-LUCIA", 4500]]);
    expect(JSON.stringify(seen)).not.toMatch(/Noa|Conjunto|CI-NOA/);
  });

  it("answers the same 404 for the gymnast of another family and for one that does not exist", async () => {
    await expect(home(vegas, noa)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(home(others, lucia)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(home(vegas, randomUUID())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps a class that is already over today, and an old fee that nobody paid", async () => {
    const monday = await academy.classTemplate("Clase de hoy");
    await db.execute(sql`insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
      values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${sister}::uuid, ${monday}::uuid, 'active', '2026-09-01', 'owner')`);
    // Noon in Madrid: an hour ago is always today.
    const noon = new Date(`${academy.today}T11:00:00Z`);
    await db.execute(sql`insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${monday}::uuid, 'scheduled',
        ${noon.toISOString()}::timestamptz - interval '2 hours', ${noon.toISOString()}::timestamptz - interval '1 hour')`);
    for (let month = 0; month < 25; month += 1) {
      const due = new Date(Date.UTC(2027, month, 5)).toISOString().slice(0, 10);
      await charge(academy, { family: payer, athleteId: sister, reference: `CI-PAID-${month}`, cents: 1000, paidCents: 1000, dueOn: due, period: `${due.slice(0, 7)}-01`, invoiceStatus: "paid" });
    }
    const access = await resolveFamilyPortalAccess({ userId: vegas });
    const seen = await getFamilyHome({ userId: vegas, athleteId: sister, access, now: noon });
    expect(seen.overview.upcomingSessions.map(({ className }) => className)).toEqual(["Clase de hoy"]);
    expect(seen.fees!.fees.find(({ reference }) => reference === "CI-LUCIA")).toMatchObject({ pendingCents: 4500 });
  });

  it("stops at once when the club withdraws the access, whatever was resolved before", async () => {
    const access = await resolveFamilyPortalAccess({ userId: vegas });
    await db.execute(sql`update zaltyko.family_guardians set is_active = false where family_id = ${payer.familyId}::uuid`);
    try {
      await expect(getFamilyHome({ userId: vegas, athleteId: lucia, access })).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      await db.execute(sql`update zaltyko.family_guardians set is_active = true where family_id = ${payer.familyId}::uuid`);
    }
  });

  it("does not mix two clubs of the same tutor", async () => {
    const other = await seedAcademy("FAMILIA DOS");
    const nora = await other.athlete("Nora", "Vega");
    const theirs = await family(other, [nora], { name: "Rosa", email: `ci-home-${randomUUID()}@example.invalid`, phone: "+34600000001" });
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${vegas}::uuid
      where id = (select guardian_id from zaltyko.family_guardians where family_id = ${theirs.familyId}::uuid)`);
    await charge(other, { family: theirs, athleteId: nora, reference: "CI-NORA", cents: 2000, dueOn: "2026-12-05" });
    const [here, there] = [await home(vegas, lucia), await home(vegas, nora)];
    expect(here.kids).toHaveLength(3);
    expect(here.fees!.fees.map(({ reference }) => reference)).not.toContain("CI-NORA");
    expect(there.fees!.fees.map(({ reference }) => reference)).toEqual(["CI-NORA"]);
    expect(there.overview.organizationName).not.toBe(here.overview.organizationName);
  });

  it("does not offer the fees to a tutor who does not pay", async () => {
    await db.execute(sql`update zaltyko.family_payers set ends_on = '2026-10-01' where guardian_id = (select id from zaltyko.guardians where auth_user_id = ${others}::uuid)`);
    expect((await home(others, noa)).fees).toBeNull();
  });
});
