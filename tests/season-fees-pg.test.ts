import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";
import { forgetExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { undoExtraCharges } from "@/modules/extra-charges/application/extra-charges";
import { readSeasonFees } from "@/modules/season-fees/application/agreed";
import { getFamilyInstalments } from "@/modules/season-fees/application/family-instalments";
import { prepareSeason, readSeasonMonth, saveSeasonFee } from "@/modules/season-fees/application/season-fees";
import type { SeasonFee } from "@/modules/season-fees/domain/season-fee";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

const FLAGS = ["ZALTYKO_SEASON_FEES_ENABLED", "ZALTYKO_EXTRA_CHARGES_ENABLED", "ZALTYKO_NEW_UI_ENABLED"];

describe.skipIf(!disposablePgEnabled)("the course of a group in instalments, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  let other: typeof club;
  let coach: Actor;
  let [bySeason, byMonth, site, first, second] = ["", "", "", "", ""];
  let girls: Record<"vega" | "martina" | "nora" | "lola", string>;
  let fee: SeasonFee;
  let before = false;
  const month = (period: string) => readSeasonMonth(db, club.organizationId, site, period, club.today);
  const save = async (next: SeasonFee | null, actor = club.owner) =>
    saveSeasonFee({ organizationId: club.organizationId, groupId: bySeason, seen: (await readSeasonFees(db, club.organizationId)).get(bySeason)?.seen ?? null, fee: next, actor });
  const ask = (athleteIds: string[], extra: Partial<Parameters<typeof prepareSeason>[0]> = {}) => prepareSeason({
    organizationId: club.organizationId, locationId: site, groupId: bySeason, period: first.slice(0, 7), at: 0, athleteIds, cents: 24_300, dueOn: first,
    actor: club.owner, sites: null, idempotencyKey: `season-${randomUUID()}`, ...extra,
  });
  const owed = async () =>
    (await db.execute(sql`select person.given_name as girl, extra.name, charge.amount_cents::int as cents from zaltyko.extra_charges as extra
      join zaltyko.athletes as athlete on athlete.id = extra.athlete_id join zaltyko.people as person on person.id = athlete.person_id
      join zaltyko.charges as charge on charge.invoice_line_id = extra.invoice_line_id
      where extra.organization_id = ${club.organizationId}::uuid order by extra.name, person.given_name`)).rows;

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of FLAGS) vi.stubEnv(flag, "true");
    before = (await db.execute(sql`select to_regclass('zaltyko.extra_charges') is not null as there`)).rows[0]!.there === true;
    if (!before) await db.execute(sql.raw(readFileSync(join(process.cwd(), "docs/deployment/candidates/20261228180000_extra_charges_candidate.sql"), "utf8")));
    forgetExtraChargesInstalled();
    [club, other] = [await seedAcademy("PLAZOS"), await seedAcademy("PLAZOS OTHER")];
    site = club.locationIds[0]!;
    coach = await club.member("coach", site);
    [bySeason, byMonth] = [await club.group("Base 4"), await club.group("Base 2")];
    const [hard, soft] = [await club.classTemplate("Clase Base 4"), await club.classTemplate("Clase Base 2")];
    await club.link(bySeason, hard);
    await club.link(byMonth, soft);
    girls = { vega: await club.athlete("Vega", "Moreno"), martina: await club.athlete("Martina", "Moreno"), nora: await club.athlete("Nora", "Gil"), lola: await club.athlete("Lola", "Rey") };
    for (const one of [girls.vega, girls.nora, girls.lola]) {
      await club.existingMembership(bySeason, one);
      await club.pricedEnrollment(one, hard);
    }
    await club.existingMembership(byMonth, girls.martina);
    await club.pricedEnrollment(girls.martina, soft);
    // Two sisters: one pays her course in instalments and the other by the month.
    await family(club, [girls.vega, girls.martina], { name: "Raquel", email: "raquel-p@example.invalid", phone: "+34600333011" });
    await family(club, [girls.nora], { name: "Beatriz", email: "bea-p@example.invalid", phone: "+34600333012" });
    [first, second] = [addDays(club.today, 10), addDays(club.today, 75)];
    const from = club.today.slice(0, 7);
    fee = { season: "2026-27", from, to: addDays(`${from}-01`, 330).slice(0, 7), currency: "EUR", onceCents: 45_000, joining: "left", instalments: [{ dueOn: first, cents: 24_300 }, { dueOn: second, cents: 24_100 }] };
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled && !before) await db.execute(sql`drop table if exists zaltyko.extra_charges`);
    forgetExtraChargesInstalled();
  });

  const quoted = async (period = first.slice(0, 7)) =>
    (await getMonthlyInvoiceOptions({ organizationId: club.organizationId, locationId: site, servicePeriod: period, actor: club.owner })).families
      .flatMap(({ enrollments }) => enrollments.map(({ athleteName }) => athleteName)).sort();

  it("is not offered to a coach, to another club nor with the switch off, and leaves the month as it was", async () => {
    expect(await quoted()).toEqual(["Martina Moreno", "Nora Gil", "Vega Moreno"]);
    await expect(save(fee, coach)).rejects.toMatchObject({ status: 403 });
    await expect(saveSeasonFee({ organizationId: other.organizationId, groupId: bySeason, seen: null, fee, actor: other.owner })).rejects.toMatchObject({ code: "NOT_FOUND" });
    vi.stubEnv(FLAGS[0]!, "false");
    await expect(save(fee)).rejects.toMatchObject({ status: 503 });
    vi.stubEnv(FLAGS[0]!, "true");
    expect(await month(first.slice(0, 7))).toEqual([]);
  });

  it("keeps what the group agreed, and two people do not change it at once", async () => {
    await save(fee);
    await save(fee);
    const kept = (await readSeasonFees(db, club.organizationId)).get(bySeason)!;
    expect(kept.fee).toEqual(fee);
    await expect(saveSeasonFee({ organizationId: club.organizationId, groupId: bySeason, seen: null, fee: { ...fee, onceCents: null }, actor: club.owner })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(save({ ...fee, currency: "MXN" })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(save({ ...fee, onceCents: 500_001 })).rejects.toMatchObject({ code: "AMOUNT_TOO_HIGH" });
  });

  it("takes the group out of the fees of the month, and not the sister who pays by the month", async () => {
    expect(await quoted()).toEqual(["Martina Moreno"]);
    vi.stubEnv(FLAGS[0]!, "false");
    expect(await quoted()).toEqual(["Martina Moreno", "Nora Gil", "Vega Moreno"]);
    vi.stubEnv(FLAGS[0]!, "true");
  });

  it("says what falls in the month, for whom, and who has nobody to pay", async () => {
    const [group] = await month(first.slice(0, 7));
    expect(group).toMatchObject({ name: "Base 4", onceCents: 45_000, held: [{ name: "Lola Rey", familyId: null }], due: [{ at: 0, cents: 24_300, dueOn: first }] });
    expect(group!.due[0]!.athleteIds.map((id) => group!.names[id])).toEqual(["Nora Gil", "Vega Moreno"]);
    expect(group!.once).toHaveLength(2);
  });

  it("does not take the price, the day nor the gymnasts from the browser", async () => {
    await expect(ask([girls.vega], { cents: 100 })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.vega], { dueOn: second })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.martina])).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.lola])).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.vega], { at: 1, cents: 24_100, dueOn: second })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.vega], { at: null, cents: 24_300 })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(ask([girls.vega], { actor: coach })).rejects.toMatchObject({ status: 403 });
    expect(await owed()).toEqual([]);
  });

  it("writes an instalment once, also when it is asked twice or by two people at the same time", async () => {
    const key = `season-${randomUUID()}`;
    const [one, again] = [await ask([girls.vega], { idempotencyKey: key }), await ask([girls.vega], { idempotencyKey: key })];
    expect([one, again]).toEqual([{ gymnasts: 1, families: 1, totalCents: 24_300 }, one]);
    // Nora: one says an instalment and the other the whole course. Only one of them stays.
    const both = await Promise.allSettled([ask([girls.nora]), ask([girls.nora], { at: null, cents: 45_000 })]);
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await owed()).toHaveLength(2);
  });

  it("asks for the next one only to who has not paid at once, and a mistake can be taken back", async () => {
    for (const name of ["Curso 2026-27, plazo 1 de 2", "Curso 2026-27, de una vez"])
      await undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "other", name, actor: club.owner }).catch(() => undefined);
    expect(await owed()).toEqual([]);
    expect((await month(first.slice(0, 7)))[0]!.due[0]!.athleteIds).toHaveLength(2);
    await ask([girls.vega]);
    await ask([girls.nora], { at: null, cents: 45_000 });
    expect(await owed()).toEqual([
      { girl: "Nora", name: "Curso 2026-27, de una vez", cents: 45_000 },
      { girl: "Vega", name: "Curso 2026-27, plazo 1 de 2", cents: 24_300 },
    ]);
    const [group] = await month(second.slice(0, 7));
    expect(group!.due).toMatchObject([{ at: 1, cents: 24_100, dueOn: second, athleteIds: [girls.vega] }]);
  });

  it("shows what is to come only to the account that pays for her", async () => {
    const account = async (email: string) => {
      const userId = randomUUID();
      await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${email})`);
      await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid where organization_id = ${club.organizationId}::uuid
        and id = (select guardian_id from zaltyko.guardian_contacts where organization_id = ${club.organizationId}::uuid and normalized_value = ${email} limit 1)`);
      return userId;
    };
    const [raquel, beatriz, nobody] = [await account("raquel-p@example.invalid"), await account("bea-p@example.invalid"), randomUUID()];
    // Vega has the first one written down already: only the second is to come. Her sister pays by the month.
    expect(await getFamilyInstalments({ userId: raquel })).toEqual({
      [club.organizationId]: [{ athleteId: girls.vega, name: expect.stringContaining("Vega"), season: "2026-27", currency: "EUR", coming: [{ at: 1, of: 2, dueOn: second, cents: 24_100 }] }],
    });
    // Nora has paid at once, and a stranger sees nothing.
    expect(await getFamilyInstalments({ userId: beatriz })).toEqual({});
    expect(await getFamilyInstalments({ userId: nobody })).toEqual({});
    // Whoever no longer pays in that home does not see it, although she still sees her daughter.
    await db.execute(sql`update zaltyko.family_payers set ends_on = ${addDays(club.today, -1)}::date where organization_id = ${club.organizationId}::uuid
      and guardian_id = (select id from zaltyko.guardians where auth_user_id = ${raquel}::uuid)`);
    expect(await getFamilyInstalments({ userId: raquel })).toEqual({});
    vi.stubEnv(FLAGS[0]!, "false");
    expect(await getFamilyInstalments({ userId: raquel })).toEqual({});
    vi.stubEnv(FLAGS[0]!, "true");
  });

  it("goes back to the month, and what is written down stays", async () => {
    await save(null);
    expect(await month(second.slice(0, 7))).toEqual([]);
    expect(await quoted(second.slice(0, 7))).toEqual(["Martina Moreno", "Nora Gil", "Vega Moreno"]);
    expect(await owed()).toHaveLength(2);
  });
});
