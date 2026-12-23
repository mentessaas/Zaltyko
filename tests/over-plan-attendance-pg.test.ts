import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@/db";
import { recordAttendance } from "@/modules/attendance/application/attendance-service";
import { createOperationalGroup } from "@/modules/groups/application/group-management-service";
import { findCanonicalCoachOrFamilyEntry } from "@/modules/organizations/application/resolve-canonical-owner-entry";
import { extendSessionHorizons } from "@/modules/scheduling/application/session-horizon";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { commandKey, seedAcademy } from "./helpers/group-class-fixture";

/**
 * A club over its plan's limits cannot add anything, but it always takes its
 * lists and its calendar never runs dry (Elvis, 2026-12-23).
 */
describe.skipIf(!disposablePgEnabled)("a club over its plan on disposable PostgreSQL", () => {
  beforeAll(assertDisposablePostgres);

  it("takes its list, keeps its calendar growing and still cannot add", async () => {
    const academy = await seedAcademy("over plan");
    const [organizationId, locationId] = [academy.organizationId, academy.locationIds[0]!];
    const athletes: string[] = [];
    for (let index = 0; index < 31; index += 1) athletes.push(await academy.athlete(`N${index}`));
    const classId = await academy.classTemplate("Clase", { capacity: 40 });
    await academy.pricedEnrollment(athletes[0]!, classId);
    const [enrollment] = await academy.enrollments();
    await db.execute(sql`
      insert into zaltyko.class_template_weekdays (organization_id, class_template_id, iso_weekday, starts_at_local, ends_at_local)
      values (${organizationId}::uuid, ${classId}::uuid, 1, '17:00', '18:00')
    `);
    const session = await db.execute(sql`
      insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${organizationId}::uuid, ${locationId}::uuid, ${classId}::uuid, 'scheduled', now() - interval '1 hour', now())
      returning id::text
    `);
    const sessionId = String(session.rows[0]!.id);

    await expect(
      createOperationalGroup({
        organizationId,
        locationId,
        programId: null,
        name: "Uno más",
        capacity: null,
        idempotencyKey: commandKey(),
        actor: academy.owner,
      })
    ).rejects.toMatchObject({ code: "PLAN_OVER_CAPACITY" });

    await expect(
      recordAttendance({
        organizationId,
        expectedLocationId: locationId,
        sessionId,
        enrollmentId: enrollment!.id,
        status: "present",
        idempotencyKey: commandKey(),
        actor: academy.owner,
      })
    ).resolves.toMatchObject({ sessionId, status: "present" });

    const last = async () =>
      Number(
        (
          await db.execute(sql`
            select extract(day from max(starts_at) - now())::int as days from zaltyko.sessions
            where organization_id = ${organizationId}::uuid and class_template_id = ${classId}::uuid
          `)
        ).rows[0]!.days
      );
    expect(await last()).toBeLessThanOrEqual(0);
    await extendSessionHorizons({ correlationId: "00000000-0000-4000-8000-000000000001" });
    expect(await last()).toBeGreaterThan(100);
  });

  it("knows where a returning coach and a returning guardian live", async () => {
    const academy = await seedAcademy("returning");
    const coach = await academy.member("coach");
    expect(await findCanonicalCoachOrFamilyEntry(coach.userId)).toMatchObject({
      redirectUrl: `/owner/attendance?organizationId=${academy.organizationId}`,
    });
    expect(await findCanonicalCoachOrFamilyEntry(academy.owner.userId)).toBeNull();

    const userId = randomUUID();
    const personId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`ci-guardian-${userId}@example.invalid`})`);
    await db.execute(sql`
      insert into zaltyko.people (id, organization_id, given_name, family_name)
      values (${personId}::uuid, ${academy.organizationId}::uuid, 'Tutora', 'Prueba')
    `);
    await db.execute(sql`
      insert into zaltyko.guardians (organization_id, person_id, auth_user_id)
      values (${academy.organizationId}::uuid, ${personId}::uuid, ${userId}::uuid)
    `);
    expect(await findCanonicalCoachOrFamilyEntry(userId)).toMatchObject({ redirectUrl: "/familia" });
    await db.execute(sql`update zaltyko.guardians set is_active = false where auth_user_id = ${userId}::uuid`);
    expect(await findCanonicalCoachOrFamilyEntry(userId)).toBeNull();
  });
});
