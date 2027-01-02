import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getMonthlyInvoiceOptions, issueMonthlyInvoice } from "@/modules/billing/application/monthly-invoice-service";
import { forgetExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { prepareExtraCharges } from "@/modules/extra-charges/application/extra-charges";
import { readSeasonFees } from "@/modules/season-fees/application/agreed";
import { getFamilyInstalments } from "@/modules/season-fees/application/family-instalments";
import { prepareSeason, readSeasonMonth, saveSeasonFee } from "@/modules/season-fees/application/season-fees";
import type { SeasonFee } from "@/modules/season-fees/domain/season-fee";
import { getFamilyDiscounts } from "@/modules/sister-discount/application/family-sister-discount";
import { saveSisterDiscount } from "@/modules/sister-discount/application/save-sister-discount";
import { firstMonth, readHomes, readSisterRule } from "@/modules/sister-discount/application/sister-discount";
import { type SisterRule, TO_BEGIN } from "@/modules/sister-discount/domain/sister-discount";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

const FLAGS = ["ZALTYKO_SISTER_DISCOUNT_ENABLED", "ZALTYKO_SEASON_FEES_ENABLED", "ZALTYKO_EXTRA_CHARGES_ENABLED", "ZALTYKO_NEW_UI_ENABLED"];
const run = randomUUID().slice(0, 8);
const mail = (name: string) => `${name}-${run}@example.invalid`;
const byName = <Row extends { name: string }>(rows: Row[]) => rows.sort((a, b) => a.name.localeCompare(b.name));

describe.skipIf(!disposablePgEnabled)("less for the sisters, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  let other: typeof club;
  let [coach, manager]: Actor[] = [];
  let [north, south, month, soon, season] = ["", "", "", "", ""];
  let girls: Record<"ana" | "bea" | "carla" | "diana" | "nora" | "sol" | "luz", string>;
  let homes: Record<"three" | "alone" | "two", { familyId: string; payerId: string }>;
  let before = false;

  const save = async (rule: SisterRule | null, actor: Actor = club.owner) =>
    saveSisterDiscount({ organizationId: club.organizationId, seen: (await readSisterRule(db, club.organizationId)).seen, rule, actor });
  const quote = async (locationId = north, period = month) => (await getMonthlyInvoiceOptions({ organizationId: club.organizationId, locationId, servicePeriod: period, actor: club.owner })).families;
  const prices = async (locationId = north, period = month) =>
    byName((await quote(locationId, period)).flatMap(({ lines }) => lines.map(({ athleteName, amountCents, sister }) => ({ name: athleteName!.split(" ")[0]!, cents: amountCents, whole: sister?.wholeCents ?? null }))))
      .map(({ name, cents, whole }) => [name, cents, whole]);
  const issue = async (familyId: string, key = `sisters-${randomUUID()}`, hash?: string) => {
    const one = (await quote()).find((home) => home.familyId === familyId)!;
    return issueMonthlyInvoice({ organizationId: club.organizationId, locationId: north, servicePeriod: month, familyId, familyPayerId: one.payers[0]!.familyPayerId, dueDate: addDays(club.today, 40), quoteHash: hash ?? one.quoteHash, idempotencyKey: key, actor: club.owner });
  };
  const pays = async (athleteId: string, classId: string, cents: number, site: string) => {
    const [planId, enrollmentId] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence) values (${planId}::uuid, ${club.organizationId}::uuid, 'Cuota', ${cents}, 'EUR', 'monthly')`);
    await db.execute(sql`insert into zaltyko.enrollments (id, organization_id, location_id, athlete_id, class_template_id, price_plan_id, status, starts_on, source)
      values (${enrollmentId}::uuid, ${club.organizationId}::uuid, ${site}::uuid, ${athleteId}::uuid, ${classId}::uuid, ${planId}::uuid, 'active', '2026-09-01', 'owner')`);
    await db.execute(sql`insert into zaltyko.price_plan_class_template_coverage (organization_id, location_id, price_plan_id, class_template_id, starts_on) values (${club.organizationId}::uuid, ${site}::uuid, ${planId}::uuid, ${classId}::uuid, '2026-09-01')`);
    await db.execute(sql`insert into zaltyko.enrollment_price_assignments (organization_id, location_id, enrollment_id, price_plan_id, unit_amount_cents, currency, starts_on)
      values (${club.organizationId}::uuid, ${site}::uuid, ${enrollmentId}::uuid, ${planId}::uuid, ${cents}, 'EUR', '2026-09-01')`);
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of FLAGS) vi.stubEnv(flag, "true");
    before = (await db.execute(sql`select to_regclass('zaltyko.extra_charges') is not null as there`)).rows[0]!.there === true;
    if (!before) await db.execute(sql.raw(readFileSync(join(process.cwd(), "docs/deployment/candidates/20261228180000_extra_charges_candidate.sql"), "utf8")));
    forgetExtraChargesInstalled();
    [club, other] = [await seedAcademy("SISTERS", 2), await seedAcademy("SISTERS OTHER")];
    [north, south] = [club.locationIds[0]!, club.locationIds[1]!];
    [coach, manager] = [await club.member("coach"), await club.member("admin", north)];
    const [up, down] = [await club.classTemplate("Clase norte"), await club.classTemplate("Clase sur", { locationId: south })];
    season = await club.group("Base 4");
    const seasonClass = await club.classTemplate("Clase Base 4");
    await club.link(season, seasonClass);
    girls = {
      ana: await club.athlete("Ana", "Moreno"), bea: await club.athlete("Bea", "Moreno"), carla: await club.athlete("Carla", "Moreno"),
      // The same surnames and another home: she is nobody's sister here.
      diana: await club.athlete("Diana", "Moreno"), nora: await club.athlete("Nora", "Gil"), sol: await club.athlete("Sol", "Rey"), luz: await club.athlete("Luz", "Rey"),
    };
    await pays(girls.ana, up, 7_500, north);
    await pays(girls.bea, up, 6_000, north);
    // The third one trains in the other site, and she counts just the same.
    await pays(girls.carla, down, 5_050, south);
    await pays(girls.diana, up, 6_000, north);
    // Sol pays by the month and her sister Luz, her course in instalments.
    await pays(girls.sol, up, 6_000, north);
    await club.existingMembership(await club.group("Base 2"), girls.sol);
    await club.existingMembership(season, girls.luz);
    await pays(girls.luz, seasonClass, 4_500, north);
    homes = {
      three: await family(club, [girls.ana, girls.bea, girls.carla], { name: "Raquel", email: mail("raquel"), phone: "+34600333021" }),
      alone: await family(club, [girls.diana, girls.nora], { name: "Pilar", email: mail("pilar"), phone: "+34600333022" }),
      two: await family(club, [girls.sol, girls.luz], { name: "Eva", email: mail("eva"), phone: "+34600333023" }),
    };
    soon = addDays(club.today, 40);
    month = soon.slice(0, 7);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled && !before) await db.execute(sql`drop table if exists zaltyko.extra_charges`);
    forgetExtraChargesInstalled();
  });

  const WHOLE = [["Ana", 7_500, null], ["Bea", 6_000, null], ["Diana", 6_000, null], ["Luz", 4_500, null], ["Sol", 6_000, null]];

  it("changes nothing until the club puts it, and only who runs the whole club can", async () => {
    expect(await prices()).toEqual(WHOLE);
    await expect(save(TO_BEGIN, coach)).rejects.toMatchObject({ status: 403 });
    await expect(save(TO_BEGIN, other.owner)).rejects.toMatchObject({ status: 403 });
    await expect(save(TO_BEGIN, manager)).rejects.toMatchObject({ status: 403 });
    vi.stubEnv(FLAGS[0]!, "false");
    await expect(save(TO_BEGIN)).rejects.toMatchObject({ status: 503 });
    vi.stubEnv(FLAGS[0]!, "true");
    expect((await readSisterRule(db, club.organizationId)).rule).toBeNull();
  });

  it("takes it off from the second one on, also when a sister trains in another site", async () => {
    await save(TO_BEGIN);
    // Ana, the dearest, whole; Bea 10 % less; Carla, the third, 20 % less. Diana's sister in the home has no fee.
    expect(await prices()).toEqual([["Ana", 7_500, null], ["Bea", 5_400, 6_000], ["Diana", 6_000, null], ["Luz", 4_050, 4_500], ["Sol", 6_000, null]]);
    expect(await prices(south)).toEqual([["Carla", 4_040, 5_050]]);
    const home = (await quote()).find(({ familyId }) => familyId === homes.three.familyId)!;
    expect(home.totalAmountCents).toBe(12_900);
    vi.stubEnv(FLAGS[0]!, "false");
    expect(await prices()).toEqual(WHOLE);
    vi.stubEnv(FLAGS[0]!, "true");
  });

  it("does not let two people change it at once, nor keep a home of another club", async () => {
    const { seen } = await readSisterRule(db, club.organizationId);
    const both = await Promise.allSettled([11, 12].map((second) => saveSisterDiscount({ organizationId: club.organizationId, seen, rule: { ...TO_BEGIN, second }, actor: club.owner })));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    const theirs = await other.athlete("Otra");
    const foreign = await family(other, [theirs], { name: "Otra", email: mail("otra"), phone: "+34600333024" });
    await save({ ...TO_BEGIN, except: [homes.two.familyId, foreign.familyId] });
    const kept = await readSisterRule(db, club.organizationId);
    expect(kept.rule!.except).toEqual([homes.two.familyId]);
    expect((await prices()).filter(([name]) => name === "Luz" || name === "Sol")).toEqual([["Luz", 4_500, null], ["Sol", 6_000, null]]);
    // Sent twice because the answer got lost: it is one line.
    await saveSisterDiscount({ organizationId: club.organizationId, seen, rule: { ...TO_BEGIN, except: [homes.two.familyId] }, actor: club.owner });
    expect((await readSisterRule(db, club.organizationId)).seen).toBe(kept.seen);
    await save(TO_BEGIN);
  });

  it("shows the family who pays less, and nobody else", async () => {
    const account = async (email: string) => {
      const userId = randomUUID();
      await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${email})`);
      await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid where organization_id = ${club.organizationId}::uuid
        and id = (select guardian_id from zaltyko.guardian_contacts where organization_id = ${club.organizationId}::uuid and normalized_value = ${email} limit 1)`);
      return userId;
    };
    const now = new Date(`${month}-15T12:00:00Z`);
    const [raquel, pilar] = [await account(mail("raquel")), await account(mail("pilar"))];
    expect(await getFamilyDiscounts({ userId: raquel, now })).toEqual({
      [club.organizationId]: expect.arrayContaining([{ name: expect.stringContaining("Bea"), percentOff: 10, from: null }, { name: expect.stringContaining("Carla"), percentOff: 20, from: null }]),
    });
    expect((await getFamilyDiscounts({ userId: raquel, now }))[club.organizationId]).toHaveLength(2);
    // A club that begins in the middle of a month: its first fees, and the discount, are of the next one.
    await db.execute(sql`update zaltyko.enrollments set starts_on = ${`${month}-10`}::date where organization_id = ${club.organizationId}::uuid and athlete_id in (${girls.ana}::uuid, ${girls.bea}::uuid, ${girls.carla}::uuid)`);
    expect((await getFamilyDiscounts({ userId: raquel, now }))[club.organizationId]!.map(({ percentOff, from }) => [percentOff, from]).sort()).toEqual([[10, addDays(`${month}-28`, 7).slice(0, 7)], [20, addDays(`${month}-28`, 7).slice(0, 7)]]);
    await db.execute(sql`update zaltyko.enrollments set starts_on = '2026-09-01' where organization_id = ${club.organizationId}::uuid and athlete_id in (${girls.ana}::uuid, ${girls.bea}::uuid, ${girls.carla}::uuid)`);
    expect(await getFamilyDiscounts({ userId: pilar, now })).toEqual({});
    expect(await getFamilyDiscounts({ userId: randomUUID(), now })).toEqual({});
    // Whoever no longer pays in that home does not see its prices.
    await db.execute(sql`update zaltyko.family_payers set ends_on = ${addDays(club.today, -1)}::date where id = ${homes.three.payerId}::uuid`);
    expect(await getFamilyDiscounts({ userId: raquel, now })).toEqual({});
    await db.execute(sql`update zaltyko.family_payers set ends_on = null where id = ${homes.three.payerId}::uuid`);
  });

  it("writes in the bill what was seen, and what is prepared does not change", async () => {
    const stale = (await quote()).find(({ familyId }) => familyId === homes.three.familyId)!.quoteHash;
    await save({ ...TO_BEGIN, second: 50 });
    await expect(issue(homes.three.familyId, undefined, stale)).rejects.toMatchObject({ status: 409 });
    await save(TO_BEGIN);
    const key = `sisters-${randomUUID()}`;
    // The screen says the month it really begins in: this one until somebody prepares it, or the next.
    expect(await firstMonth(db, club.organizationId, [month, "2099-01"])).toBe(month);
    expect(await firstMonth(db, other.organizationId, [month, "2099-01"])).toBe("2099-01");
    await issue(homes.three.familyId, key);
    expect(await firstMonth(db, club.organizationId, [month, "2099-01"])).toBe("2099-01");
    // Prepared ahead, while nobody pays yet in this month: it is the one after.
    expect(await firstMonth(db, club.organizationId, ["2020-01", month, "2099-01"])).toBe("2099-01");
    const written = async () =>
      (await db.execute(sql`select line.unit_amount_cents::int as unit, line.amount_cents::int as line, charge.amount_cents::int as charge, invoice.total_amount_cents::int as total
        from zaltyko.invoice_lines as line join zaltyko.invoices as invoice on invoice.id = line.invoice_id join zaltyko.charges as charge on charge.invoice_line_id = line.id
        where invoice.family_id = ${homes.three.familyId}::uuid order by line.amount_cents`)).rows;
    const bill = [{ unit: 5_400, line: 5_400, charge: 5_400, total: 12_900 }, { unit: 7_500, line: 7_500, charge: 7_500, total: 12_900 }];
    expect(await written()).toEqual(bill);
    // The club takes the discount away afterwards: the bill stands, and asked again it is the same one.
    await save(null);
    expect(await issue(homes.three.familyId, key, stale)).toMatchObject({ replayed: true });
    expect(await written()).toEqual(bill);
    await save(TO_BEGIN);
  });

  it("counts again when a sister leaves", async () => {
    const after = addDays(`${month}-28`, 7).slice(0, 7);
    expect(await prices(south, after)).toEqual([["Carla", 4_040, 5_050]]);
    await db.execute(sql`update zaltyko.enrollments set status = 'completed', ends_on = ${`${month}-28`}::date where organization_id = ${club.organizationId}::uuid and athlete_id = ${girls.ana}::uuid`);
    // Bea is now the dearest and Carla, the second.
    expect((await prices(north, after)).filter(([name]) => name === "Bea")).toEqual([["Bea", 6_000, null]]);
    expect(await prices(south, after)).toEqual([["Carla", 4_545, 5_050]]);
    // In the month in which she leaves, her class is still paid.
    expect(await prices(south)).toEqual([["Carla", 4_040, 5_050]]);
    // Bea stops: one alone pays whole.
    await db.execute(sql`update zaltyko.enrollments set status = 'paused' where organization_id = ${club.organizationId}::uuid and athlete_id = ${girls.bea}::uuid`);
    expect(await prices(south, after)).toEqual([["Carla", 5_050, null]]);
    await db.execute(sql`update zaltyko.enrollments set status = 'active' where organization_id = ${club.organizationId}::uuid and athlete_id = ${girls.bea}::uuid`);
  });

  it("goes in the instalments of a course, each one with the price of today", async () => {
    const fee: SeasonFee = { season: "2026-27", from: club.today.slice(0, 7), to: addDays(`${month}-01`, 300).slice(0, 7), currency: "EUR", onceCents: 40_000, joining: "left", instalments: [{ dueOn: soon, cents: 21_000 }, { dueOn: addDays(soon, 60), cents: 21_000 }] };
    await saveSeasonFee({ organizationId: club.organizationId, groupId: season, seen: (await readSeasonFees(db, club.organizationId)).get(season)?.seen ?? null, fee, actor: club.owner });
    // Her course is 420 €: a tenth of it, 42 €, is less than the 60 € of Sol, who pays whole.
    expect((await readHomes(db, club.organizationId, month, [homes.two.familyId]))[0]!.sisters.map(({ name, cents }) => [name.split(" ")[0], cents]).sort()).toEqual([["Luz", 4_200], ["Sol", 6_000]]);
    const [group] = await readSeasonMonth(db, club.organizationId, north, month, club.today);
    expect(group).toMatchObject({ onceCents: 40_000, onceOff: { [girls.luz]: 36_000 }, due: [{ at: 0, cents: 18_900, athleteIds: [girls.luz] }] });
    const ask = (cents: number, at: number | null = 0) => prepareSeason({ organizationId: club.organizationId, locationId: north, groupId: season, period: month, at, athleteIds: [girls.luz], cents, dueOn: soon, actor: club.owner, sites: null, idempotencyKey: `sisters-${randomUUID()}` });
    await expect(ask(21_000)).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask(40_000, null)).rejects.toMatchObject({ code: "QUOTE_STALE" });
    expect(await ask(18_900)).toEqual({ gymnasts: 1, families: 1, totalCents: 18_900 });
    const eva = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${eva}::uuid, ${mail("eva")})`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${eva}::uuid where organization_id = ${club.organizationId}::uuid
      and id = (select guardian_id from zaltyko.family_payers where id = ${homes.two.payerId}::uuid)`);
    expect((await getFamilyInstalments({ userId: eva }))[club.organizationId]![0]!.coming.map(({ cents }) => cents)).toEqual([18_900]);
  });

  it("goes in the enrolment only where the club says so", async () => {
    const enrol = (name: string, expectedCents: number) => prepareExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "enrolment", name, cents: 3_000, returningCents: null, federationCents: null, dueDate: soon, athleteIds: [girls.sol, girls.luz], expectedCents, actor: club.owner, idempotencyKey: `sisters-${randomUUID()}` });
    expect(await enrol("Matrícula sin descuento", 6_000)).toMatchObject({ totalCents: 6_000 });
    await save({ ...TO_BEGIN, enrolment: true });
    await expect(enrol("Matrícula 2026-27", 6_000)).rejects.toMatchObject({ status: 409 });
    expect(await enrol("Matrícula 2026-27", 5_700)).toMatchObject({ totalCents: 5_700 });
    // A maillot is not an enrolment.
    expect(await prepareExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "other", name: "Maillot", cents: 3_000, returningCents: null, federationCents: null, dueDate: soon, athleteIds: [girls.sol, girls.luz], expectedCents: 6_000, actor: club.owner, idempotencyKey: `sisters-${randomUUID()}` })).toMatchObject({ totalCents: 6_000 });
  });
});
