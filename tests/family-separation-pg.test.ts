import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { payerPhones } from "@/modules/owner-directory/application/pending-fees";
import { addFamilyAdult, adultsWithoutPayer } from "@/modules/families/application/family-adults";
import { separateFromFamily } from "@/modules/families/application/family-separation";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

describe.skipIf(!disposablePgEnabled)("two families joined by mistake, on disposable PostgreSQL", { timeout: 30_000 }, () => {
  beforeEach(() => {
    assertDisposablePostgres();
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
  });

  const familyOf = async (athleteId: string) =>
    (await db.execute(sql`select family_id::text as id, starts_on::text as since from zaltyko.family_members where athlete_id = ${athleteId}::uuid and ends_on is null`)).rows as Array<{ id: string; since: string }>;
  const adultsOf = async (familyId: string) =>
    (await db.execute(sql`select guardian_id::text as id from zaltyko.family_guardians where family_id = ${familyId}::uuid and is_active order by created_at`)).rows.map(({ id }) => String(id));
  const guardian = async (academy: Academy, familyId: string, name: string) => {
    const [person, id] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${academy.organizationId}::uuid, ${name}, 'Prueba')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${id}::uuid, ${academy.organizationId}::uuid, ${person}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship) values (${academy.organizationId}::uuid, ${familyId}::uuid, ${id}::uuid, 'parent')`);
    return id;
  };
  /** Lía and Noa in one family that Marta pays, in the same class at 45 a month. */
  async function joined(label: string) {
    const academy = await seedAcademy(label);
    const money = fees(academy);
    const monday = await academy.classTemplate("Lunes");
    const plan = await money.plan("Cuota", 4500, [monday]);
    const [lia, noa] = [await academy.athlete("Lía"), await academy.athlete("Noa")];
    for (const girl of [lia, noa]) await money.pay(await money.enroll(girl, monday), plan);
    const payer = await money.family([lia, noa]);
    const marta = (await adultsOf(payer.familyId))[0]!;
    const command = (extra: Partial<Parameters<typeof separateFromFamily>[0]> = {}) => ({
      organizationId: academy.organizationId, familyId: payer.familyId, sisters: [lia], adults: [], athleteId: noa, actor: academy.owner, idempotencyKey: commandKey(), ...extra,
    });
    return { academy, money, lia, noa, payer, marta, command, month: academy.today.slice(0, 7) };
  }

  it("gives her a family of her own, with nobody, from the day she was there, once", async () => {
    const { lia, noa, payer, marta, command } = await joined("APART");
    const first = command();
    const { familyId, replayed } = await separateFromFamily(first);
    expect([familyId === payer.familyId, replayed]).toEqual([false, false]);
    expect(await familyOf(noa)).toEqual([{ id: familyId, since: "2026-09-01" }]);
    expect(await familyOf(lia)).toEqual([{ id: payer.familyId, since: "2026-09-01" }]);
    expect([await adultsOf(familyId), await adultsOf(payer.familyId)]).toEqual([[], [marta]]);
    await expect(separateFromFamily(first)).resolves.toEqual({ familyId, replayed: true });
    await expect(separateFromFamily({ ...first, adults: [marta] })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  });

  it("quotes each one apart this month, with her mother beside her, and charges nobody twice", async () => {
    const { academy, money, noa, payer, marta, command, month } = await joined("MONEY");
    const pilar = await guardian(academy, payer.familyId, "Pilar");
    expect(await money.quote(payer.familyId, month)).toMatchObject({ totalAmountCents: 9000 });
    const { familyId } = await separateFromFamily(command({ adults: [pilar] }));
    expect([await adultsOf(familyId), await adultsOf(payer.familyId)]).toEqual([[pilar], [marta]]);
    expect(await money.quote(payer.familyId, month)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    const hers = await money.quote(familyId, month);
    expect(hers).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    await money.issue({ familyId, familyPayerId: hers.payers[0]!.familyPayerId }, month);
    await money.issue(payer, month);

    // Already charged together: what is charged stays, and that month cannot go out again for her.
    const late = await joined("MONEY LATE");
    await late.money.issue(late.payer, late.month);
    const eva = await guardian(late.academy, late.payer.familyId, "Eva");
    const apart = await separateFromFamily(late.command({ adults: [eva] }));
    const lines = await db.execute(sql`select count(*)::int as n from zaltyko.invoice_lines as line join zaltyko.invoices as invoice on invoice.id = line.invoice_id where invoice.family_id = ${late.payer.familyId}::uuid`);
    expect(lines.rows[0]!.n).toBe(2);
    // Nor is it offered: it would be refused for ever.
    expect(await late.money.quote(apart.familyId, late.month)).toBeUndefined();
    const next = new Date(Date.UTC(Number(late.month.slice(0, 4)), Number(late.month.slice(5)), 1)).toISOString().slice(0, 7);
    expect(await late.money.quote(apart.familyId, next)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    expect((await familyOf(noa)).length).toBe(1);
  });

  it("asks who pays the others when who paid goes with her, and keeps the old invoices", async () => {
    const { academy, money, payer, marta, command, month } = await joined("PAYER");
    await money.issue(payer, month);
    const pilar = await guardian(academy, payer.familyId, "Pilar");
    const { familyId } = await separateFromFamily(command({ adults: [marta] }));
    expect(await adultsOf(payer.familyId)).toEqual([pilar]);
    expect(Object.keys(await adultsWithoutPayer(db, academy.organizationId, [payer.familyId, familyId]))).toEqual([payer.familyId]);
  });

  it("refuses to leave the others with nobody, what has changed meanwhile, and who may not", async () => {
    const { academy, lia, noa, payer, marta, command } = await joined("NO");
    await expect(separateFromFamily(command({ adults: [marta] }))).rejects.toMatchObject({ status: 422 });
    for (const extra of [{ sisters: [randomUUID()] }, { adults: [randomUUID()] }, { familyId: randomUUID() }, { athleteId: randomUUID() }]) {
      await expect(separateFromFamily(command(extra))).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    }
    const other = await seedAcademy("NO OTHER");
    for (const actor of [other.owner, await academy.member("manager"), await academy.member("coach"), await academy.member("admin", academy.locationIds[0])]) {
      await expect(separateFromFamily(command({ actor }))).rejects.toMatchObject({ status: 403 });
    }
    expect([await familyOf(lia), await familyOf(noa)].flat().map(({ id }) => id)).toEqual([payer.familyId, payer.familyId]);
    // Two at once: one of them.
    const both = await Promise.allSettled([separateFromFamily(command()), separateFromFamily(command())]);
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("knows the telephone of who pays what is owed, only of this club and for who sees money", async () => {
    const { academy, money, payer, month } = await joined("PHONE");
    const access = { organizationId: academy.organizationId, locationIds: academy.locationIds, wholeAcademy: true, isCoach: false, canSeeFamily: true, canSeeMoney: true };
    await money.issue(payer, month);
    expect(await payerPhones(access, [payer.familyId])).toEqual({});
    const [marta] = await adultsOf(payer.familyId);
    await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary) values (${academy.organizationId}::uuid, ${marta}::uuid, 'phone', '+34600000000', '+34600000000', true)`);
    expect(await payerPhones(access, [payer.familyId])).toEqual({ [payer.familyId]: "+34600000000" });
    for (const less of [{ canSeeMoney: false }, { canSeeFamily: false }]) expect(await payerPhones({ ...access, ...less }, [payer.familyId])).toEqual({});
    expect(await payerPhones({ ...access, organizationId: (await seedAcademy("PHONE OTHER")).organizationId }, [payer.familyId])).toEqual({});
  });

  it("does not send to one person what is of two, nor to who was before", async () => {
    const { academy, money, payer, month } = await joined("TWO PAYERS");
    const access = { organizationId: academy.organizationId, locationIds: academy.locationIds, wholeAcademy: true, isCoach: false, canSeeFamily: true, canSeeMoney: true };
    const [marta] = await adultsOf(payer.familyId);
    await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary) values (${academy.organizationId}::uuid, ${marta}::uuid, 'phone', '+34600000000', '+34600000000', true)`);
    await money.issue(payer, month);
    const ana = await guardian(academy, payer.familyId, "Ana");
    const who = randomUUID();
    await db.execute(sql`insert into zaltyko.family_payers (id, organization_id, family_id, guardian_id, is_primary, starts_on) values (${who}::uuid, ${academy.organizationId}::uuid, ${payer.familyId}::uuid, ${ana}::uuid, false, '2026-09-01')`);
    await db.execute(sql`update zaltyko.charges set family_payer_id = ${who}::uuid where id = (select id from zaltyko.charges where family_id = ${payer.familyId}::uuid order by id limit 1)`);
    expect(await payerPhones(access, [payer.familyId])).toEqual({});
    await db.execute(sql`update zaltyko.charges set family_payer_id = ${who}::uuid where family_id = ${payer.familyId}::uuid`);
    expect(await payerPhones(access, [payer.familyId])).toEqual({});
  });

  it("only leaves this one when she has another", async () => {
    const { academy, lia, noa, payer, marta, command } = await joined("ANOTHER");
    const hers = randomUUID();
    await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${hers}::uuid, ${academy.organizationId}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on) values (${academy.organizationId}::uuid, ${hers}::uuid, ${noa}::uuid, 'parent', '2026-09-01')`);
    await guardian(academy, payer.familyId, "Pilar");
    await expect(separateFromFamily(command({ adults: [marta] }))).rejects.toMatchObject({ status: 422 });
    await expect(separateFromFamily(command())).resolves.toEqual({ familyId: hers, replayed: false });
    expect([(await familyOf(noa)).map(({ id }) => id), (await familyOf(lia)).map(({ id }) => id)]).toEqual([[hers], [payer.familyId]]);
  });

  it("joins them again if that was the mistake", async () => {
    const { academy, noa, payer, command } = await joined("BACK");
    await separateFromFamily(command());
    const asked = await addFamilyAdult({ organizationId: academy.organizationId, athleteId: noa, name: "Marta Paga", phone: null, email: null, actor: academy.owner, idempotencyKey: commandKey() }).catch((error: unknown) => error);
    // Without a telephone nobody supposes that it is the same person.
    expect(asked).toMatchObject({ joined: false });
    expect((await familyOf(noa))[0]!.id).not.toBe(payer.familyId);
  });
});
