import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { recordManualPaymentForCharge } from "@/modules/billing/application/ledger-service";
import { forgetExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { getExtraOptions, prepareExtraCharges } from "@/modules/extra-charges/application/extra-charges";
import { chargeJoining, getJoinQuestion, listJoinedWithout } from "@/modules/extra-charges/application/joining";
import { EXTRA_CHARGES_FLAG } from "@/modules/extra-charges/config";
import { seasonOf, SPANISH_COURSE } from "@/modules/club-rules/domain/course";
import { proposedName } from "@/modules/extra-charges/domain/extra-charge";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

const CANDIDATE = readFileSync(join(process.cwd(), "docs/deployment/candidates/20261228180000_extra_charges_candidate.sql"), "utf8");
type Academy = Awaited<ReturnType<typeof seedAcademy>>;
type Command = Parameters<typeof chargeJoining>[0];

describe.skipIf(!disposablePgEnabled)("the enrolment of a girl who joins, on disposable PostgreSQL", () => {
  let club: Academy;
  let other: Academy;
  let base: string;
  let far: string;
  let name: string;
  let vega: string;
  let moreno: { familyId: string; payerId: string };
  let before = false;
  const scope = (actor: Actor = club.owner, locationId?: string) => resolveOwnerScope({ userId: actor.userId, organizationId: club.organizationId, locationId });
  const joins = async (given: string, surnames: string, group = base) => {
    const athleteId = await club.athlete(given, surnames);
    await club.existingMembership(group, athleteId);
    return athleteId;
  };
  const withFamily = async (given: string, surnames: string, tutor: string, group = base) => {
    const athleteId = await joins(given, surnames, group);
    await family(club, [athleteId], { name: tutor, email: `${athleteId}@example.invalid`, phone: `+346${String(Date.now()).slice(-8)}` });
    return athleteId;
  };
  const question = async (athleteId: string, actor?: Actor) => getJoinQuestion(await scope(actor), athleteId);
  const ask = (athleteId: string, payer: Command["payer"], extra: Partial<Command> = {}): Command => ({
    organizationId: club.organizationId, locationId: null, sites: null, athleteId, name, cents: 3000, dueDate: addDays(club.today, 15), payer, actor: club.owner, idempotencyKey: `join-${randomUUID()}`, ...extra,
  });
  const enrol = (athleteIds: string[], extra: Partial<Parameters<typeof prepareExtraCharges>[0]> = {}) =>
    prepareExtraCharges({
      organizationId: club.organizationId, locationId: null, sites: null, kind: "enrolment", name, cents: 3000, returningCents: null, federationCents: null,
      dueDate: addDays(club.today, 10), athleteIds, expectedCents: 3000 * athleteIds.length, actor: club.owner, idempotencyKey: `extra-${randomUUID()}`, ...extra,
    });
  const homes = async (athleteId: string) =>
    (await db.execute(sql`select member.family_id::text as id from zaltyko.family_members as member join zaltyko.families as home on home.id = member.family_id and home.is_active
      where member.athlete_id = ${athleteId}::uuid and member.ends_on is null`)).rows.map(({ id }) => String(id));
  const written = async (athleteId: string) =>
    (await db.execute(sql`select extra.name, charge.amount_cents::int as cents, charge.family_id::text as family, charge.id::text as id from zaltyko.extra_charges as extra
      join zaltyko.charges as charge on charge.invoice_line_id = extra.invoice_line_id where extra.athlete_id = ${athleteId}::uuid`)).rows;
  /** As if it had happened so many days ago. */
  const aged = (table: "athletes" | "extra_charges", where: ReturnType<typeof sql>, days: number) =>
    db.execute(sql`update ${sql.raw(`zaltyko.${table}`)} set created_at = now() - make_interval(days => ${days}) where ${where}`);

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv(EXTRA_CHARGES_FLAG, "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    before = (await db.execute(sql`select to_regclass('zaltyko.extra_charges') is not null as there`)).rows[0]!.there === true;
    if (!before) await db.execute(sql.raw(CANDIDATE));
    forgetExtraChargesInstalled();
    [club, other] = [await seedAcademy("JOIN", 2), await seedAcademy("JOIN OTHER")];
    name = proposedName("enrolment", club.today);
    base = await club.group("Base");
    far = await club.group("Sur", { locationId: club.locationIds[1]! });
    vega = await joins("Vega", "Moreno Díaz");
    const martina = await joins("Martina", "Moreno Díaz");
    moreno = await family(club, [vega, martina], { name: "Raquel", email: "raquel-j@example.invalid", phone: "+34600444001" });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled && !before) await db.execute(sql`drop table if exists zaltyko.extra_charges`);
    forgetExtraChargesInstalled();
  });

  it("a club that has never charged an enrolment is not asked", async () => {
    const noelia = await joins("Noelia", "Prieto Lara");
    expect(await question(noelia)).toBeNull();
    expect(await listJoinedWithout(await scope())).toEqual([]);
  });

  it("proposes the last price for whoever was new, and nobody to pay for a girl without family", async () => {
    await enrol([vega], { cents: 3000 });
    await enrol([await withFamily("Berta", "Antes", "Blanca")], { cents: 2500, expectedCents: 2500 });
    const noelia = await joins("Noelia", "Lara Prieto");
    expect(await question(noelia)).toEqual({ name, cents: 3000, currency: "EUR", today: club.today, payer: null, adults: [], families: [] });
  });

  it("offers, without choosing, whoever pays for girls with her same two surnames", async () => {
    const lia = await joins("Lía", "MORENO  Diaz");
    expect((await question(lia))!.families).toEqual([{ familyId: moreno.familyId, payer: "Raquel Tutora", gymnasts: ["Martina", "Vega"] }]);
    expect((await question(await joins("Eva", "Moreno")))!.families).toEqual([]);
    expect((await question(await joins("Eva", "Díaz Moreno")))!.families).toEqual([]);
  });

  it("writes who pays and what she owes in one go, and asking twice is the same request", async () => {
    const noa = await joins("Noa", "Sanz Gil");
    const command = ask(noa, { name: "Marta Sanz", phone: "600 11 22 33" }, { cents: 2550 });
    const [one, again] = [await chargeJoining(command), await chargeJoining(command)];
    expect(one).toMatchObject({ payer: "Marta Sanz", cents: 2550, currency: "EUR", sees: false });
    expect(again).toEqual(one);
    expect(await written(noa)).toEqual([{ name, cents: 2550, family: (await homes(noa))[0], id: one.chargeId }]);
    expect(await question(noa)).toBeNull();
    // What it gives is what the payment needs.
    await recordManualPaymentForCharge({ organizationId: club.organizationId, chargeId: one.chargeId, amountCents: one.cents, method: "cash", receivedAt: new Date().toISOString(), expectedOutstandingCents: one.cents, idempotencyKey: `pay-${randomUUID()}`, actor: club.owner });
    const log = JSON.stringify((await db.execute(sql`select after from zaltyko.audit_log where organization_id = ${club.organizationId}::uuid union all select payload from zaltyko.outbox_events where organization_id = ${club.organizationId}::uuid`)).rows);
    expect(log).not.toMatch(/Marta|Sanz|600112233|Matrícula/);
  });

  it("puts a sister in her family, once she has said so, and tells if that family sees it", async () => {
    const lia = await joins("Lía", "Moreno Díaz");
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`${userId}@example.invalid`})`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid where organization_id = ${club.organizationId}::uuid
      and person_id in (select id from zaltyko.people where organization_id = ${club.organizationId}::uuid and given_name = 'Raquel')`);
    expect(await chargeJoining(ask(lia, { familyId: moreno.familyId }))).toMatchObject({ payer: "Raquel Tutora", sees: true });
    expect(await homes(lia)).toEqual([moreno.familyId]);
    expect((await written(lia))[0]).toMatchObject({ family: moreno.familyId });
  });

  it("asks before joining two families when somebody writes a name that already pays, whatever the telephone", async () => {
    const eva = await joins("Eva", "Otra Cosa");
    const command = ask(eva, { name: "raquel  TUTORA", phone: null });
    const no = await chargeJoining(command).catch((cause: unknown) => cause);
    expect(no).toMatchObject({ code: "FAMILY_MATCH", status: 409, details: { adult: "Raquel Tutora", families: [{ familyId: moreno.familyId, payer: "Raquel Tutora" }] } });
    expect([await homes(eva), await written(eva)]).toEqual([[], []]);
    await chargeJoining({ ...command, payer: { name: "Raquel Tutora", phone: null, sameFamily: null }, idempotencyKey: `join-${randomUUID()}` });
    expect((await homes(eva))[0]).not.toBe(moreno.familyId);
    const sol = await joins("Sol", "Otra Cosa");
    await chargeJoining(ask(sol, { name: "Raquel Tutora", phone: null, sameFamily: moreno.familyId }));
    expect(await homes(sol)).toEqual([moreno.familyId]);
  });

  it("whoever already has who pays is charged as she is, and nobody changes her family from here", async () => {
    const cloe = await withFamily("Cloe", "Vidal Roca", "Carmen");
    expect(await question(cloe)).toMatchObject({ payer: "Carmen Tutora", families: [] });
    const [home] = await homes(cloe);
    await expect(chargeJoining(ask(cloe, { familyId: moreno.familyId }))).rejects.toMatchObject({ status: 409 });
    await expect(chargeJoining(ask(cloe, { name: "Otra Persona", phone: null }))).rejects.toMatchObject({ status: 409 });
    expect(await homes(cloe)).toEqual([home]);
    expect(await chargeJoining(ask(cloe, null))).toMatchObject({ payer: "Carmen Tutora" });
  });

  it("offers the adults of her own family when nobody was written down as who pays, as a list brings them", async () => {
    const leire = await withFamily("Leire", "Moreno Díaz", "Lourdes");
    const [home] = await homes(leire);
    await db.execute(sql`delete from zaltyko.family_payers where family_id = ${home}::uuid`);
    const said = (await question(leire))!;
    // Hers, not whoever pays for others with her surnames.
    expect([said.payer, said.families, said.adults.map(({ name: who }) => who)]).toEqual([null, [], ["Lourdes Tutora"]]);
    const theirs = String((await db.execute(sql`select guardian_id::text as id from zaltyko.family_payers where family_id = ${moreno.familyId}::uuid`)).rows[0]!.id);
    await expect(chargeJoining(ask(leire, { guardianId: theirs }))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    expect(await chargeJoining(ask(leire, { guardianId: said.adults[0]!.guardianId }))).toMatchObject({ payer: "Lourdes Tutora" });
    expect([await homes(leire), (await written(leire)).length]).toEqual([[home], 1]);
    // Two pay and none is the main one: there is nothing to ask, and no button that leads nowhere.
    const inma = await withFamily("Inma", "Dos Pagan", "Isabel");
    await db.execute(sql`update zaltyko.family_payers set is_primary = false where family_id = ${(await homes(inma))[0]!}::uuid`);
    expect((await listJoinedWithout(await scope())).map(({ athleteId }) => athleteId)).toContain(inma);
    await db.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship)
      select organization_id, ${(await homes(inma))[0]!}::uuid, guardian_id, 'parent' from zaltyko.family_payers where family_id = ${moreno.familyId}::uuid`);
    await db.execute(sql`insert into zaltyko.family_payers (organization_id, family_id, guardian_id, is_primary, starts_on)
      select organization_id, ${(await homes(inma))[0]!}::uuid, guardian_id, false, starts_on from zaltyko.family_payers where family_id = ${moreno.familyId}::uuid`);
    expect(await question(inma)).toBeNull();
    expect((await listJoinedWithout(await scope())).map(({ athleteId }) => athleteId)).not.toContain(inma);
  });

  it("all or nothing: without who pays, twice, or with a wrong day nothing is written, not even the family", async () => {
    const mia = await joins("Mía", "Nada Escrito");
    await expect(chargeJoining(ask(mia, null))).rejects.toMatchObject({ code: "FAMILY_PAYER_REQUIRED" });
    await expect(chargeJoining(ask(mia, { name: "Pilar", phone: null }))).rejects.toThrow("apellido");
    await expect(chargeJoining(ask(mia, { name: "Pilar Nada", phone: "12" }))).rejects.toThrow("teléfono");
    await expect(chargeJoining(ask(mia, { name: "Pilar Nada", phone: null }, { dueDate: addDays(club.today, -1) }))).rejects.toThrow("ya ha pasado");
    expect([await homes(mia), await written(mia)]).toEqual([[], []]);
    const both = await Promise.allSettled([1, 2].map(() => chargeJoining(ask(mia, { name: "Pilar Nada", phone: null }))));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect([(await homes(mia)).length, (await written(mia)).length]).toEqual([1, 1]);
  });

  it("is only for who sees the money and the families, at her sites and in her club", async () => {
    const [coach, manager, south] = [await club.member("coach"), await club.member("manager"), await club.member("admin", [club.locationIds[1]!])];
    const zoe = await joins("Zoe", "Sur Lejos", far);
    const known = await withFamily("Iria", "Sur Lejos", "Inma", far);
    const north = await joins("Uxía", "Norte Lejos");
    expect(await question(zoe, manager)).toBeNull();
    // She may charge at her site, but families are shared by every site: only with who pays already written.
    expect(await question(zoe, south)).toBeNull();
    expect(await question(known, south)).toMatchObject({ payer: "Inma Tutora", families: [] });
    expect(await question(north, south)).toBeNull();
    const hers = { actor: south, sites: [club.locationIds[1]!] };
    await expect(chargeJoining(ask(zoe, { name: "Pilar Sur", phone: null }, hers))).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
    await expect(chargeJoining(ask(north, null, hers))).rejects.toMatchObject({ status: 409 });
    expect(await chargeJoining(ask(known, null, hers))).toMatchObject({ payer: "Inma Tutora" });
    for (const actor of [coach, manager]) await expect(chargeJoining(ask(zoe, { name: "Pilar Sur", phone: null }, { actor }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const stranger = await other.athlete("Ajena", "Moreno Díaz");
    expect(await question(stranger)).toBeNull();
    await expect(chargeJoining(ask(stranger, { name: "Pilar Sur", phone: null }))).rejects.toMatchObject({ status: 409 });
    const theirs = await family(other, [stranger], { name: "Lejana", email: "lejana-j@example.invalid", phone: "+34600444009" });
    await expect(chargeJoining(ask(zoe, { familyId: theirs.familyId }))).rejects.toMatchObject({ status: 409 });
    expect(await homes(zoe)).toEqual([]);
  });

  it("says in Cobros who came in later without it, for a month, and never who was left out on purpose", async () => {
    await db.execute(sql`delete from zaltyko.extra_charges where organization_id = ${club.organizationId}::uuid and athlete_id <> ${vega}::uuid`);
    await aged("athletes", sql`organization_id = ${club.organizationId}::uuid`, 200);
    await aged("extra_charges", sql`organization_id = ${club.organizationId}::uuid`, 0);
    const list = async (actor?: Actor) => (await listJoinedWithout(await scope(actor))).map(({ name: who }) => who);
    expect(await list()).toEqual([]);
    await aged("extra_charges", sql`organization_id = ${club.organizationId}::uuid`, 60);
    const [late, old, paid] = [await joins("Tarde", "Nueva Hoy"), await joins("Vieja", "Nueva Antes"), await withFamily("Pagada", "Nueva Hoy", "Paca")];
    await aged("athletes", sql`id = ${old}::uuid`, 31);
    await enrol([paid]);
    expect(await listJoinedWithout(await scope())).toEqual([{ athleteId: late, name: "Tarde Nueva Hoy", givenName: "Tarde", groupIds: [base] }]);
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${late}::uuid`);
    expect(await list()).toEqual([]);
    const south = await club.member("admin", [club.locationIds[1]!]);
    await joins("Sur", "Sin Familia", far);
    await withFamily("Sura", "Con Familia", "Sonia", far);
    expect(await list(south)).toEqual(["Sura Con Familia"]);
    expect((await list()).sort()).toEqual(["Sur Sin Familia", "Sura Con Familia"]);
  });

  it("follows the name the club gave it this season, and leaves the one of last season behind", async () => {
    const march = `${seasonOf(club.today, SPANISH_COURSE).from.slice(0, 4)}-03-10`;
    const only = (day: string, called: string) =>
      db.execute(sql`update zaltyko.extra_charges set name = ${called}, created_at = ${day}::date where organization_id = ${club.organizationId}::uuid and athlete_id = ${vega}::uuid`);
    await db.execute(sql`delete from zaltyko.extra_charges where organization_id = ${club.organizationId}::uuid and athlete_id <> ${vega}::uuid`);
    const girl = await joins("Nueva", "Temporada Hoy");
    await only(`${seasonOf(club.today, SPANISH_COURSE).from.slice(0, 4)}-07-02`, "Inscripción del curso");
    expect(await question(girl)).toMatchObject({ name: "Inscripción del curso" });
    // «Cobrar otra cosa» begins with that name too: with another, everybody would be charged again.
    expect((await getExtraOptions(await scope()))!.enrolmentName).toBe("Inscripción del curso");
    // Who has another one of this season is not asked for a second.
    const team = await withFamily("Equipo", "Dos Matrículas", "Elsa");
    await enrol([team], { name: "Matrícula de escuela" });
    await aged("extra_charges", sql`athlete_id = ${team}::uuid`, 1);
    await enrol([await withFamily("Otra", "Una Matrícula", "Olga")], { name: "Matrícula de competición" });
    expect(await question(team)).toBeNull();
    expect((await listJoinedWithout(await scope())).map(({ athleteId }) => athleteId)).not.toContain(team);
    await db.execute(sql`delete from zaltyko.extra_charges where organization_id = ${club.organizationId}::uuid and athlete_id <> ${vega}::uuid`);
    await only(march, "Inscripción vieja");
    expect(await question(girl)).toMatchObject({ name });
    expect(await listJoinedWithout(await scope())).toEqual([]);
    expect((await getExtraOptions(await scope()))!.enrolmentName).toBeUndefined();
  });
});
