import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { recordManualPaymentForCharge } from "@/modules/billing/application/ledger-service";
import { forgetExtraChargesInstalled, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { getExtraOptions, listExtraThings, prepareExtraCharges, sitesOf, undoExtraCharges } from "@/modules/extra-charges/application/extra-charges";
import { EXTRA_CHARGES_FLAG } from "@/modules/extra-charges/config";
import { linesOf } from "@/modules/extra-charges/domain/extra-charge";
import { getFeeOwners } from "@/modules/family-portal/application/family-home";
import { getFamilyFees } from "@/modules/family-portal/application/family-portal-reads";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getMonthFees, listPaidFees } from "@/modules/owner-directory/application/club-fees";
import { listPendingFees } from "@/modules/owner-directory/application/pending-fees";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { charge, family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

const CANDIDATE = readFileSync(join(process.cwd(), "docs/deployment/candidates/20261228180000_extra_charges_candidate.sql"), "utf8");
type Academy = Awaited<ReturnType<typeof seedAcademy>>;
type Command = Parameters<typeof prepareExtraCharges>[0];

describe.skipIf(!disposablePgEnabled)("what a club charges besides the month, on disposable PostgreSQL", () => {
  let club: Academy;
  let other: Academy;
  let base: string;
  let girls: Record<"vega" | "martina" | "nora" | "alone" | "south", string>;
  let before = false;
  const scope = (actor: Actor = club.owner, locationId?: string) => resolveOwnerScope({ userId: actor.userId, organizationId: club.organizationId, locationId });
  const ask = (athleteIds: string[], extra: Partial<Command> = {}): Command => ({
    organizationId: club.organizationId, locationId: null, sites: null, kind: "enrolment", name: "Matrícula 2026-27", cents: 3000, returningCents: null, federationCents: null,
    dueDate: addDays(club.today, 10), athleteIds, expectedCents: 3000 * athleteIds.length, actor: club.owner, idempotencyKey: `extra-${randomUUID()}`, ...extra,
  });
  const lines = async (name: string) =>
    (await db.execute(sql`
      select person.given_name as girl, extra.kind, charge.amount_cents::int as cents, charge.status::text as status, invoice.status::text as invoice, invoice.id::text as id, extra.federation_cents as fed
      from zaltyko.extra_charges as extra
      join zaltyko.athletes as athlete on athlete.id = extra.athlete_id join zaltyko.people as person on person.id = athlete.person_id
      join zaltyko.charges as charge on charge.invoice_line_id = extra.invoice_line_id join zaltyko.invoices as invoice on invoice.id = charge.invoice_id
      where extra.organization_id = ${club.organizationId}::uuid and extra.name = ${name} order by person.given_name`)).rows as Array<Record<string, string | number | null>>;
  const pay = async (athleteId: string, name: string, amountCents: number) => {
    const { rows } = await db.execute(sql`select charge.id::text as id from zaltyko.charges as charge join zaltyko.extra_charges as extra on extra.invoice_line_id = charge.invoice_line_id
      where extra.athlete_id = ${athleteId}::uuid and extra.name = ${name}`);
    return recordManualPaymentForCharge({ organizationId: club.organizationId, chargeId: String(rows[0]!.id), amountCents, method: "other", receivedAt: new Date().toISOString(), idempotencyKey: `pay-${randomUUID()}`, actor: club.owner });
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv(EXTRA_CHARGES_FLAG, "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    before = (await db.execute(sql`select to_regclass('zaltyko.extra_charges') is not null as there`)).rows[0]!.there === true;
    [club, other] = [await seedAcademy("EXTRA", 2), await seedAcademy("EXTRA OTHER")];
    base = await club.group("Base");
    const far = await club.group("Sur", { locationId: club.locationIds[1]! });
    girls = { vega: await club.athlete("Vega", "Moreno"), martina: await club.athlete("Martina", "Moreno"), nora: await club.athlete("Nora", "Gil"), alone: await club.athlete("Lola", "Rey"), south: await club.athlete("Sara", "Sur") };
    for (const one of [girls.vega, girls.martina, girls.nora, girls.alone]) await club.existingMembership(base, one);
    await club.existingMembership(far, girls.south);
    const moreno = await family(club, [girls.vega, girls.martina], { name: "Raquel", email: "raquel-x@example.invalid", phone: "+34600333001" });
    await family(club, [girls.nora], { name: "Beatriz", email: "bea-x@example.invalid", phone: "+34600333002" });
    await family(club, [girls.south], { name: "Sol", email: "sol-x@example.invalid", phone: "+34600333003" });
    await charge(club, { family: moreno, athleteId: girls.vega, reference: "M-1", cents: 4500, dueOn: addDays(club.today, -3), period: `${club.today.slice(0, 7)}-01` });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (disposablePgEnabled && !before) await db.execute(sql`drop table if exists zaltyko.extra_charges`);
    forgetExtraChargesInstalled();
  });

  it("without its table nothing is offered and what a family owes is read as always", async () => {
    if (!before) {
      forgetExtraChargesInstalled();
      expect(await isExtraChargesInstalled()).toBe(false);
      expect(await getExtraOptions(await scope())).toBeNull();
      expect(await listExtraThings(await scope())).toEqual([]);
      await expect(prepareExtraCharges(ask([girls.vega]))).rejects.toMatchObject({ status: 503 });
      expect((await listPendingFees(await scope(), { page: 1, pageSize: 50 })).totals).toMatchObject([{ outstandingCents: 4500 }]);
      await db.execute(sql.raw(CANDIDATE));
    }
    await expect(db.execute(sql.raw(CANDIDATE))).rejects.toThrow(/extra_charges absent/);
    await db.execute(sql`rollback`).catch(() => undefined);
    forgetExtraChargesInstalled();
    expect(await isExtraChargesInstalled()).toBe(true);
    vi.stubEnv(EXTRA_CHARGES_FLAG, "false");
    expect(await getExtraOptions(await scope())).toBeNull();
    await expect(prepareExtraCharges(ask([girls.vega]))).rejects.toMatchObject({ status: 503 });
    vi.stubEnv(EXTRA_CHARGES_FLAG, "true");
  });

  it("offers whoever is in a group, with who pays; without anybody who pays it says so", async () => {
    const options = (await getExtraOptions(await scope()))!;
    expect(options.gymnasts.map(({ name, payerName, groupIds }) => [name, payerName, groupIds.length])).toEqual([
      ["Lola Rey", null, 1], ["Martina Moreno", "Raquel Tutora", 1], ["Nora Gil", "Beatriz Tutora", 1], ["Sara Sur", "Sol Tutora", 1], ["Vega Moreno", "Raquel Tutora", 1],
    ]);
    expect([options.has, options.last, options.currency]).toEqual([[], {}, "EUR"]);
    expect((await getExtraOptions(await scope(club.owner, club.locationIds[1]!)))!.gymnasts.map(({ name }) => name)).toEqual(["Sara Sur"]);
  });

  it("has a limit in the currency of the club", async () => {
    const much = (cents: number) => ask([girls.nora], { name: "Campus", cents, expectedCents: cents });
    await expect(prepareExtraCharges(much(500_001))).rejects.toMatchObject({ code: "AMOUNT_TOO_HIGH" });
    expect(await lines("Campus")).toEqual([]);
    // The same club, if it kept its accounts in Colombian pesos: 250.000 is what a month costs there.
    const inPesos = (code: string) => db.execute(sql`update zaltyko.organizations set default_currency = ${code} where id = ${other.organizationId}::uuid`);
    await inPesos("COP");
    const rosa = await other.athlete("Rosa", "Rey");
    await other.existingMembership(await other.group("Bogotá"), rosa);
    await family(other, [rosa], { name: "Paz", email: "paz-x@example.invalid", phone: "+573001234567" });
    expect(await prepareExtraCharges({ ...ask([rosa], { name: "Campus", cents: 25_000_000, expectedCents: 25_000_000 }), organizationId: other.organizationId, actor: other.owner })).toMatchObject({ totalCents: 25_000_000 });
    await inPesos("EUR");
  });

  it("writes down what each family owes, its sisters together, and asking twice is the same request", async () => {
    const command = ask([girls.vega, girls.martina, girls.nora]);
    const [one, again] = [await prepareExtraCharges(command), await prepareExtraCharges(command)];
    expect([one, again]).toEqual([{ gymnasts: 3, families: 2, totalCents: 9000 }, one]);
    const written = await lines("Matrícula 2026-27");
    expect(written.map(({ girl, cents, status, invoice }) => [girl, cents, status, invoice])).toEqual([["Martina", 3000, "due", "issued"], ["Nora", 3000, "due", "issued"], ["Vega", 3000, "due", "issued"]]);
    expect(new Set(written.map(({ id }) => id)).size).toBe(2);
    await expect(prepareExtraCharges({ ...command, cents: 100, expectedCents: 300 })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    // The log says how many and how much, never who nor what it is called (ADR 0006).
    const log = JSON.stringify((await db.execute(sql`select after from zaltyko.audit_log where organization_id = ${club.organizationId}::uuid union all select payload from zaltyko.outbox_events where organization_id = ${club.organizationId}::uuid`)).rows);
    expect(log).toContain('"kind":"enrolment"');
    expect(log).not.toMatch(/Matrícula|Moreno|Raquel/);
  });

  it("never the same thing twice, however it is written or whoever asks at the same time", async () => {
    await expect(prepareExtraCharges(ask([girls.vega]))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(prepareExtraCharges(ask([girls.nora], { name: "  matrícula   2026-27 " }))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    const both = await Promise.allSettled([1, 2].map(() => prepareExtraCharges(ask([girls.south], { name: "Trofeo", kind: "competition" }))));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await lines("Trofeo")).toHaveLength(1);
  });

  it("whoever was already here can pay less, and a total that is not the one she saw is refused", async () => {
    await db.execute(sql`update zaltyko.group_memberships set starts_on = '2020-09-01' where athlete_id = ${girls.nora}::uuid`);
    const gymnasts = (await getExtraOptions(await scope()))!.gymnasts.filter(({ athleteId }) => [girls.nora, girls.vega].includes(athleteId));
    const seen = linesOf(gymnasts, { cents: 3000, returningCents: 2000 }, club.today).reduce((sum, { cents }) => sum + cents, 0);
    expect(seen).toBe(5000);
    const command = ask([girls.nora, girls.vega], { name: "Matrícula 2027-28", returningCents: 2000, expectedCents: seen });
    await expect(prepareExtraCharges({ ...command, expectedCents: 6000, idempotencyKey: `extra-${randomUUID()}` })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await prepareExtraCharges(command);
    expect((await lines("Matrícula 2027-28")).map(({ girl, cents }) => [girl, cents])).toEqual([["Nora", 2000], ["Vega", 3000]]);
  });

  it("a licence says what the club has to pay the federation, and its price is remembered", async () => {
    await prepareExtraCharges(ask([girls.vega, girls.nora], { kind: "licence", name: "Licencia 2027", cents: 6000, federationCents: 5000, expectedCents: 12000 }));
    expect((await listExtraThings(await scope())).find(({ kind }) => kind === "licence")).toEqual({
      kind: "licence", name: "Licencia 2027", currency: "EUR", families: 2, paidFamilies: 0, billedCents: 12000, outstandingCents: 12000, federationCents: 10000,
    });
    expect((await getExtraOptions(await scope()))!.last).toMatchObject({ licence: { cents: 6000, federationCents: 5000 }, enrolment: { cents: 3000, federationCents: null } });
    await expect(prepareExtraCharges(ask([girls.martina], { federationCents: 100 }))).rejects.toThrow();
  });

  it("is owed in Cobros with its name, apart from the fees of the month", async () => {
    const pending = await listPendingFees(await scope(), { page: 1, pageSize: 50 });
    const raquel = pending.items.find(({ payerName }) => payerName === "Raquel Tutora")!;
    expect(raquel.charges.map(({ athleteName, name, totalCents }) => [athleteName, name ?? "cuota", Number(totalCents)]).sort()).toEqual([
      ["Martina Moreno", "Matrícula 2026-27", 3000], ["Vega Moreno", "Licencia 2027", 6000], ["Vega Moreno", "Matrícula 2026-27", 3000], ["Vega Moreno", "Matrícula 2027-28", 3000], ["Vega Moreno", "cuota", 4500],
    ]);
    const month = await getMonthFees(await scope());
    expect(month).toMatchObject({ totals: [{ billedCents: 4500 }], ahead: null });
    expect(month.groups.find(({ groupId }) => groupId === base)).toMatchObject({ charges: 1, paid: 0 });
    // Only one thing: its money, and the total stays of everything.
    const only = await listPendingFees(await scope(), { page: 1, pageSize: 50, extra: { kind: "licence", name: "licencia 2027" } });
    expect([only.total, only.items.map(({ outstandingCents }) => Number(outstandingCents)), only.totals]).toEqual([2, [6000, 6000], pending.totals]);
    expect((await listPendingFees(await scope(), { page: 1, pageSize: 50, monthOnly: true })).items.map(({ outstandingCents }) => Number(outstandingCents))).toEqual([4500]);
    expect((await listPendingFees(await scope(), { page: 1, pageSize: 50, groupId: base })).total).toBe(2);
  });

  it("is paid like the rest, and then that family has paid that thing", async () => {
    await pay(girls.nora, "Licencia 2027", 6000);
    expect((await listExtraThings(await scope())).find(({ kind }) => kind === "licence")).toMatchObject({ paidFamilies: 1, outstandingCents: 6000 });
    const paid = await listPaidFees(await scope(), { page: 1, pageSize: 50, extra: { kind: "licence", name: "Licencia 2027" } });
    expect(paid.items.map(({ payerName, paidCents }) => [payerName, Number(paidCents)])).toEqual([["Beatriz Tutora", 6000]]);
    // She still owes the enrolment: among everything, she has not finished.
    expect((await listPaidFees(await scope(), { page: 1, pageSize: 50 })).items.map(({ payerName }) => payerName)).not.toContain("Beatriz Tutora");
  });

  it("the family sees it by its name and whose it is", async () => {
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${userId}::uuid, ${`${userId}@example.invalid`})`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid where organization_id = ${club.organizationId}::uuid
      and person_id in (select id from zaltyko.people where organization_id = ${club.organizationId}::uuid and given_name = 'Raquel')`);
    const fees = await getFamilyFees({ userId });
    expect(fees[0]!.fees.map(({ label, totalCents }) => [label ?? "cuota", totalCents]).sort()).toEqual([["Licencia 2027", 6000], ["Matrícula 2026-27", 6000], ["Matrícula 2027-28", 3000], ["cuota", 4500]]);
    const owners = await getFeeOwners({ userId, access: await resolveFamilyPortalAccess({ userId }), fees });
    const enrolment = fees[0]!.fees.find(({ label }) => label === "Matrícula 2026-27")!;
    expect((owners[enrolment.invoiceId] ?? []).sort()).toEqual(["Martina Moreno", "Vega Moreno"]);
  });

  it("a mistake can be taken back while nobody has paid, and those gymnasts can be charged again", async () => {
    await prepareExtraCharges(ask([girls.vega, girls.martina, girls.nora], { kind: "kit", name: "Maillot", cents: 300_000, expectedCents: 900_000 }));
    const wrong = await lines("Maillot");
    await pay(girls.nora, "Maillot", 1000);
    expect(await undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "kit", name: "maillot", actor: club.owner })).toEqual({ undone: 2, kept: 1 });
    expect((await lines("Maillot")).map(({ girl }) => girl)).toEqual(["Nora"]);
    const { rows } = await db.execute(sql`select status::text as status, voided_at is not null as voided from zaltyko.invoices where id = ${String(wrong[0]!.id)}::uuid`);
    expect(rows).toEqual([{ status: "void", voided: true }]);
    await prepareExtraCharges(ask([girls.vega, girls.martina], { kind: "kit", name: "Maillot", cents: 30_00, expectedCents: 60_00 }));
    expect((await lines("Maillot")).map(({ girl, cents }) => [girl, cents])).toEqual([["Martina", 3000], ["Nora", 300_000], ["Vega", 3000]]);
    await expect(undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "other", name: "Nada", actor: club.owner })).rejects.toMatchObject({ status: 404 });
  });

  it("is only for who sees the money, at her sites, and never with a gymnast of another club", async () => {
    const coach = await club.member("coach");
    const manager = await club.member("manager");
    const south = await club.member("admin", [club.locationIds[1]!]);
    for (const actor of [coach, manager]) await expect(prepareExtraCharges(ask([girls.vega], { name: "No", actor }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(prepareExtraCharges(ask([girls.vega], { name: "No", actor: south }))).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
    await expect(undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "enrolment", name: "Matrícula 2026-27", actor: south })).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
    expect(await prepareExtraCharges(ask([girls.south], { name: "Sí", actor: south }))).toMatchObject({ gymnasts: 1 });
    const stranger = await other.athlete("Ajena");
    await expect(prepareExtraCharges(ask([stranger], { name: "No" }))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(prepareExtraCharges(ask([girls.vega], { name: "No", actor: other.owner }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(scope(coach)).rejects.toMatchObject({ status: 403 });
    expect(await getExtraOptions(await scope(manager))).toBeNull();
    expect(await lines("No")).toEqual([]);
  });

  it("with two sites, each one charges and takes back only what it has on the screen", async () => {
    const [north, south] = club.locationIds as [string, string];
    // In a group of each site; by its name, the one of the north would come first.
    const both = await club.athlete("Dora", "Dos");
    await club.existingMembership(await club.group("Alevín"), both);
    await club.existingMembership(await club.group("Zeta", { locationId: south }), both);
    await family(club, [both], { name: "Dolores", email: "dolores-x@example.invalid", phone: "+34600333004" });
    const admin = await club.member("admin", [south]);
    const hers = sitesOf(await scope(admin));
    expect(hers).toEqual([south]);
    expect(sitesOf(await scope())).toBeNull();
    expect((await getExtraOptions(await scope(admin)))!.gymnasts.find(({ athleteId }) => athleteId === both)).toMatchObject({ locationId: south });
    await prepareExtraCharges(ask([both, girls.south], { name: "Campus", kind: "other", actor: admin, sites: hers }));
    await prepareExtraCharges(ask([girls.vega], { name: "Campus", kind: "other" }));
    const sites = async () => (await db.execute(sql`select invoice.location_id::text as site, count(*)::int as n from zaltyko.extra_charges extra join zaltyko.charges charge on charge.invoice_line_id = extra.invoice_line_id
      join zaltyko.invoices invoice on invoice.id = charge.invoice_id where extra.organization_id = ${club.organizationId}::uuid and extra.name = 'Campus' group by 1`)).rows;
    expect(await sites()).toEqual(expect.arrayContaining([{ site: south, n: 2 }, { site: north, n: 1 }]));
    // She takes back hers, without a word about the other site; and what is not hers is not found.
    await expect(undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: hers, kind: "enrolment", name: "Matrícula 2026-27", actor: admin })).rejects.toMatchObject({ status: 404 });
    expect(await undoExtraCharges({ organizationId: club.organizationId, locationId: null, sites: hers, kind: "other", name: "Campus", actor: admin })).toEqual({ undone: 2, kept: 0 });
    expect(await sites()).toEqual([{ site: north, n: 1 }]);
  });

  it("does not choose between two homes", async () => {
    const shared = await club.athlete("Iris", "Compartida");
    await club.existingMembership(base, shared);
    await family(club, [shared], { name: "Marta", email: "marta-x@example.invalid", phone: "+34600333005" });
    await family(club, [shared], { name: "Pablo", email: "pablo-x@example.invalid", phone: "+34600333006" });
    expect((await getExtraOptions(await scope()))!.gymnasts.find(({ athleteId }) => athleteId === shared)).toMatchObject({ familyId: null, familyPayerId: null, payerName: null, twoFamilies: true });
    expect((await getExtraOptions(await scope()))!.gymnasts.find(({ athleteId }) => athleteId === girls.vega)).toMatchObject({ twoFamilies: false });
    await expect(prepareExtraCharges(ask([shared], { name: "No" }))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    expect(await lines("No")).toEqual([]);
  });

  it("without who pays, with a day gone by or too far, nothing is written", async () => {
    await expect(prepareExtraCharges(ask([girls.alone, girls.vega], { name: "No" }))).rejects.toMatchObject({ code: "FAMILY_PAYER_REQUIRED" });
    await expect(prepareExtraCharges(ask([girls.vega], { name: "No", dueDate: addDays(club.today, -1) }))).rejects.toThrow("Esa fecha ya ha pasado.");
    await expect(prepareExtraCharges(ask([girls.vega], { name: "No", dueDate: addDays(club.today, 700) }))).rejects.toThrow("Mira el año");
    expect(await lines("No")).toEqual([]);
  });
});
