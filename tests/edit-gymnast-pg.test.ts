import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getOwnerGuardianContacts, updateOwnerGuardianContact } from "@/modules/families/application/owner-guardian-contacts";
import { updateOwnerAthleteProfile } from "@/modules/athletes/application/owner-athlete-profile";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("her data, on disposable PostgreSQL", () => {
  beforeAll(assertDisposablePostgres);
  const setup = async () => {
    const club = await seedAcademy(`EDIT ${randomUUID().slice(0, 6)}`, 2);
    const athleteId = await club.athlete("Alma", "Vidal");
    const change = (extra: object, actor: Actor = club.owner, locationId = club.locationIds[0]!, key = `edit-${randomUUID()}`) =>
      updateOwnerAthleteProfile({
        organizationId: club.organizationId, locationId, athleteId, actor, idempotencyKey: key,
        expectedGivenName: "Alma", expectedFamilyName: "Vidal", givenName: "Alma", familyName: "Vidal", ...extra,
      });
    const birth = async () => (await db.execute(sql`select date_of_birth::text as day from zaltyko.people where id = (select person_id from zaltyko.athletes where id = ${athleteId}::uuid)`)).rows[0]!.day;
    return { club, athleteId, change, birth };
  };

  it("writes, corrects and takes away the birthday, and refuses what somebody changed meanwhile", async () => {
    const { change, birth } = await setup();
    const key = `edit-${randomUUID()}`;
    await change({ birth: { expected: null, next: "2016-03-02" } }, undefined, undefined, key);
    expect(await change({ birth: { expected: null, next: "2016-03-02" } }, undefined, undefined, key)).toMatchObject({ replayed: true });
    expect(await birth()).toBe("2016-03-02");
    await expect(change({ birth: { expected: null, next: "2015-01-01" } })).rejects.toMatchObject({ status: 409 });
    await expect(change({ birth: { expected: "2016-03-02", next: "2090-01-01" } })).rejects.toThrow();
    await expect(change({ birth: { expected: "2016-03-02", next: "2016-02-30" } })).rejects.toThrow();
    await change({ birth: { expected: "2016-03-02", next: null } });
    expect(await birth()).toBeNull();
  });

  it("a gymnast without a group is changed by who has every site, and by nobody else", async () => {
    const { club, change } = await setup();
    const [north] = club.locationIds;
    const other = await seedAcademy("EDIT OTHER");
    for (const actor of [await club.member("manager", north), await club.member("coach", north), await club.member("coach"), other.owner]) {
      await expect(change({ givenName: "Alba" }, actor)).rejects.toMatchObject({ status: expect.any(Number) });
    }
    expect(await change({ givenName: "Alba" })).toMatchObject({ givenName: "Alba" });
  });

  it("one of another site is changed from any by who has every site", async () => {
    const { club, athleteId, change } = await setup();
    const [north, south] = club.locationIds;
    await club.existingMembership(await club.group("Sur", { locationId: south }), athleteId);
    await expect(change({ givenName: "Alba" }, await club.member("manager", north), north)).rejects.toMatchObject({ status: 404 });
    expect(await change({ givenName: "Alba" }, club.owner, north)).toMatchObject({ givenName: "Alba" });
  });

  it("the mother of one who does not train yet has her telephone put right", async () => {
    const { club, athleteId } = await setup();
    const { familyId } = await family(club, [athleteId], { name: "Pilar", email: `ci-${randomUUID()}@example.invalid`, phone: "+34600000000" });
    const guardianId = String((await db.execute(sql`select guardian_id::text as id from zaltyko.family_guardians where family_id = ${familyId}::uuid`)).rows[0]!.id);
    const scope = { organizationId: club.organizationId, locationId: club.locationIds[0]!, guardianId, actor: club.owner };
    const { contacts } = await getOwnerGuardianContacts(scope);
    const phone = contacts.phone!;
    const changed = await updateOwnerGuardianContact({ ...scope, kind: "phone", expectedContactId: phone.contactId, expectedValue: phone.value, expectedUpdatedAt: phone.updatedAt, value: "+34600333444", idempotencyKey: `contact-${randomUUID()}` });
    expect(changed.contacts.phone!.value).toBe("+34600333444");
    const [north] = club.locationIds;
    await expect(getOwnerGuardianContacts({ ...scope, actor: await club.member("manager", north) })).rejects.toMatchObject({ status: 403 });
    const other = await seedAcademy("EDIT CONTACT");
    await expect(getOwnerGuardianContacts({ ...scope, organizationId: other.organizationId, locationId: other.locationIds[0]!, actor: other.owner })).rejects.toMatchObject({ status: 404 });
  });
});
