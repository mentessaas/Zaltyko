import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { addFamilyAdult, adultsWithoutPayer, setFamilyPayers } from "@/modules/families/application/family-adults";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

describe.skipIf(!disposablePgEnabled)("the adults of a family, on disposable PostgreSQL", () => {
  let club: Academy;
  let other: Academy;
  const add = (athleteId: string, name: string, extra: Partial<Parameters<typeof addFamilyAdult>[0]> = {}) =>
    addFamilyAdult({ organizationId: club.organizationId, athleteId, name, phone: null, email: null, actor: club.owner, idempotencyKey: `adult-${randomUUID()}`, ...extra });
  const familyOf = async (athleteId: string) =>
    (await db.execute(sql`
      select member.family_id::text as id, person.given_name || ' ' || person.family_name as name, link.relationship::text as relationship, guardian.id::text as "guardianId",
        (select string_agg(contact.kind || ':' || contact.value, ' ' order by contact.kind) from zaltyko.guardian_contacts as contact where contact.guardian_id = guardian.id) as contacts,
        (select payer.starts_on::text from zaltyko.family_payers as payer where payer.family_id = member.family_id and payer.guardian_id = guardian.id and payer.is_primary) as pays
      from zaltyko.family_members as member
      left join zaltyko.family_guardians as link on link.family_id = member.family_id
      left join zaltyko.guardians as guardian on guardian.id = link.guardian_id
      left join zaltyko.people as person on person.id = guardian.person_id
      where member.athlete_id = ${athleteId}::uuid and member.ends_on is null order by link.created_at`)).rows as Array<Record<string, string | null>>;
  const emptyFamily = async (athleteId: string) => {
    const id = randomUUID();
    await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${id}::uuid, ${club.organizationId}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on) values (${club.organizationId}::uuid, ${id}::uuid, ${athleteId}::uuid, 'parent', '2026-09-01')`);
    return id;
  };
  const adult = async (familyId: string, name: string) => {
    const [person, guardian] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${club.organizationId}::uuid, ${name}, 'Prueba')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardian}::uuid, ${club.organizationId}::uuid, ${person}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship) values (${club.organizationId}::uuid, ${familyId}::uuid, ${guardian}::uuid, 'parent')`);
    return guardian;
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    [club, other] = [await seedAcademy("ADULTS"), await seedAcademy("ADULTS OTHER")];
    await db.execute(sql`update zaltyko.organizations set country_code = 'ES' where id = ${club.organizationId}::uuid`);
  });

  it("adds a mother with the telephone as it is written, and she is who pays from this month on", async () => {
    const girl = await club.athlete("Gala");
    const { familyId, joined } = await add(girl, "Marisa Ledesma Gil", { phone: "612 34 56 78", email: "Marisa@Example.invalid" });
    expect(joined).toBe(false);
    expect(await familyOf(girl)).toEqual([
      expect.objectContaining({ id: familyId, name: "Marisa Ledesma Gil", contacts: "email:marisa@example.invalid phone:+34612345678", pays: `${club.today.slice(0, 7)}-01` }),
    ]);
  });

  it("asks before joining two families, saying with whom and who pays, and writes nothing meanwhile", async () => {
    const [one, two] = [await club.athlete("Lía", "Campos"), await club.athlete("Noa", "Campos")];
    const first = await add(one, "Eva Sanz", { phone: "645678901" });
    const asked = await add(two, "Eva Sanz", { phone: "645678901" }).catch((error: unknown) => error);
    expect(asked).toMatchObject({ code: "FAMILY_MATCH", status: 409, details: { adult: "Eva Sanz", families: [{ familyId: first.familyId, gymnasts: ["Lía Campos"], payer: "Eva Sanz" }] } });
    expect(await familyOf(two)).toEqual([]);
    // «No, es otra familia»: her own, that shares nothing with the first one.
    const apart = await add(two, "Eva Sanz", { phone: "645678901", sameFamily: null });
    expect(apart.joined).toBe(false);
    expect(apart.familyId).not.toBe(first.familyId);
    expect(await familyOf(two)).toEqual([expect.objectContaining({ id: apart.familyId, name: "Eva Sanz" })]);

    // Now that person is in two families: it asks with which one, and joins only the one that is said.
    const three = await club.athlete("Uxía", "Campos");
    const both = await add(three, "Eva Sanz", { phone: "645678901" }).catch((error: unknown) => error);
    expect(both).toMatchObject({ code: "FAMILY_MATCH", details: { families: [{ familyId: first.familyId, gymnasts: ["Lía Campos"] }, { familyId: apart.familyId, gymnasts: ["Noa Campos"] }] } });
    // An answer about a family that is not of that person is not an answer.
    await expect(add(three, "Eva Sanz", { phone: "645678901", sameFamily: randomUUID() })).rejects.toMatchObject({ code: "FAMILY_MATCH" });
    expect(await add(three, "Eva Sanz", { phone: "645678901", sameFamily: apart.familyId })).toEqual({ familyId: apart.familyId, joined: true });
  });

  it("refuses somebody who is no longer in the club, also when the club has that mother", async () => {
    const [one, gone] = [await club.athlete("Iris", "Bravo"), await club.athlete("Cloe", "Bravo")];
    const { familyId } = await add(one, "Olga Bravo", { phone: "656789012" });
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${gone}::uuid`);
    for (const sameFamily of [undefined, familyId, null]) await expect(add(gone, "Olga Bravo", { phone: "656789012", sameFamily })).rejects.toThrow("Esa gimnasta ya no está en el club.");
    await expect(add(await other.athlete("Ajena"), "Olga Bravo", { phone: "656789012", sameFamily: familyId })).rejects.toThrow("Esa gimnasta ya no está en el club.");
  });

  it("puts a sister in the family that already has that mother, and does not write her twice", async () => {
    const [one, two] = [await club.athlete("Vega", "Moreno"), await club.athlete("Martina", "Moreno")];
    await emptyFamily(two);
    const first = await add(one, "Raquel Díaz", { phone: "623456789" });
    const second = await add(two, "raquel diaz", { phone: "+34 623 456 789", sameFamily: first.familyId });
    expect(second).toEqual({ familyId: first.familyId, joined: true });
    expect(await familyOf(two)).toHaveLength(1);
    await expect(add(two, "Raquel Díaz", { phone: "623456789" })).rejects.toThrow("Esa persona ya está en su familia.");
  });

  it("another person with the same telephone is another person, and the second adult does not take the place of who pays", async () => {
    const girl = await club.athlete("Ona");
    await add(girl, "Sara Rius", { phone: "634567890" });
    await add(girl, "Pau Rius", { phone: "634567890" });
    expect((await familyOf(girl)).map(({ name, pays }) => [name, Boolean(pays)])).toEqual([["Sara Rius", true], ["Pau Rius", false]]);
  });

  it("asks for what is missing in plain words, and writes nothing", async () => {
    const girl = await club.athlete("Lía");
    await expect(add(girl, "Marta")).rejects.toThrow("Escribe también su apellido.");
    await expect(add(girl, "Marta Sol", { phone: "61234" })).rejects.toThrow("Ese teléfono no está completo");
    await expect(add(girl, "Marta Sol", { email: "marta@" })).rejects.toThrow("Ese correo no está completo.");
    expect(await familyOf(girl)).toEqual([]);
  });

  it("does the same thing once when the answer is lost", async () => {
    const girl = await club.athlete("Iris");
    const idempotencyKey = `adult-${randomUUID()}`;
    const [one, two] = [await add(girl, "Eva Luna", { idempotencyKey }), await add(girl, "Eva Luna", { idempotencyKey })];
    expect(two).toEqual(one);
    expect(await familyOf(girl)).toHaveLength(1);
  });

  it("says who pays in many families at once, before the month that is prepared, and leaves alone those that already have it", async () => {
    const girls = await Promise.all(["Una", "Dos", "Tres"].map((name) => club.athlete(name)));
    const families = [];
    for (const girl of girls) families.push(await emptyFamily(girl));
    const adults = [await adult(families[0]!, "Ada"), await adult(families[1]!, "Bea")];
    const second = await adult(families[1]!, "Ceci");
    const free = await adultsWithoutPayer(db, club.organizationId, families);
    expect(families.map((id) => free[id]!.map(({ name }) => name))).toEqual([["Ada Prueba"], ["Bea Prueba", "Ceci Prueba"], []]);
    const payers = [{ familyId: families[0]!, guardianId: adults[0]! }, { familyId: families[1]!, guardianId: second }];
    const command = { organizationId: club.organizationId, period: "2026-10", payers, actor: club.owner };
    expect(await setFamilyPayers(command)).toEqual({ set: 2 });
    expect(await setFamilyPayers(command)).toEqual({ set: 0 });
    expect((await familyOf(girls[1]!)).map(({ name, pays }) => [name, pays])).toEqual([["Bea Prueba", null], ["Ceci Prueba", "2026-10-01"]]);
    expect(await adultsWithoutPayer(db, club.organizationId, families)).toEqual({ [families[2]!]: [] });
    // Somebody who is not in that family.
    await expect(setFamilyPayers({ ...command, payers: [{ familyId: families[2]!, guardianId: adults[0]! }] })).rejects.toThrow("ya no está en su familia");
  });

  it("is only for who runs this club, in every site", async () => {
    const girl = await club.athlete("Noa");
    const family = await emptyFamily(girl);
    const guardianId = await adult(family, "Pía");
    const coach = await club.member("coach");
    const narrow = await club.member("admin", club.locationIds[0]);
    for (const actor of [coach, narrow, other.owner]) {
      await expect(add(girl, "Ana Sol", { actor })).rejects.toThrow(/dirección|sedes/);
      await expect(setFamilyPayers({ organizationId: club.organizationId, period: "2026-12", payers: [{ familyId: family, guardianId }], actor })).rejects.toThrow(/dirección|sedes/);
    }
    // Her own club, with a gymnast and a family of this one.
    await expect(addFamilyAdult({ organizationId: other.organizationId, athleteId: girl, name: "Ana Sol", phone: null, email: null, actor: other.owner, idempotencyKey: `adult-${randomUUID()}` })).rejects.toThrow("ya no está en el club");
    expect(await setFamilyPayers({ organizationId: other.organizationId, period: "2026-12", payers: [{ familyId: family, guardianId }], actor: other.owner })).toEqual({ set: 0 });
    expect((await familyOf(girl)).map(({ pays }) => pays)).toEqual([null]);
  });
});
