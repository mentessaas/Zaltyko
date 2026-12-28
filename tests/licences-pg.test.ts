import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mail = vi.hoisted(() => ({ send: vi.fn(async (_message: { to: string; subject: string; text: string }) => true) }));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: mail.send }));

import { db } from "@/db";
import { recordManualPaymentForCharge } from "@/modules/billing/application/ledger-service";
import { forgetExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { listExtraThings, prepareExtraCharges } from "@/modules/extra-charges/application/extra-charges";
import { EXTRA_CHARGES_FLAG } from "@/modules/extra-charges/config";
import { getOwnerNoticesBundle } from "@/modules/family-access/application/family-notices";
import { areLicencesInstalled, areLicencesOffered, forgetLicencesInstalled } from "@/modules/licences/application/licence-storage";
import { canTellFamilies, changeLicences, dropLicence, getLicenceBook, prepareLicences, tellFamilies } from "@/modules/licences/application/licences";
import { LICENCES_FLAG } from "@/modules/licences/config";
import { isReady, licenceTotals, licenceYear } from "@/modules/licences/domain/licence";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

const candidate = (name: string) => readFileSync(join(process.cwd(), `docs/deployment/candidates/${name}_candidate.sql`), "utf8");
const LICENCES = candidate("20261229100000_federation_licences");
type Academy = Awaited<ReturnType<typeof seedAcademy>>;
type Command = Parameters<typeof prepareLicences>[0];
const there = async (table: string) => (await db.execute(sql`select to_regclass(${`zaltyko.${table}`}) is not null as there`)).rows[0]!.there === true;

describe.skipIf(!disposablePgEnabled)("the register of federation licences, on disposable PostgreSQL", () => {
  let club: Academy;
  let other: Academy;
  let base: string;
  let year: number;
  let coach: string;
  const girls: Record<string, string> = {};
  const homes: Record<string, { familyId: string; payerId: string }> = {};
  const lent: string[] = [];
  const scope = (actor: Actor = club.owner) => resolveOwnerScope({ userId: actor.userId, organizationId: club.organizationId });
  const book = async (actor?: Actor) => (await getLicenceBook(await scope(actor)))!;
  const line = async (name: string) => (await book()).licences.find(({ givenName }) => givenName === name)!;
  const kinds = [{ name: "Promoción", familyCents: 3500, federationCents: 3000 }, { name: "Autonómica", familyCents: 6500, federationCents: 6000 }];
  const ask = (who: Array<[string, string]>, extra: Partial<Command> = {}): Command => ({
    organizationId: club.organizationId, year, chargeName: `Licencia ${year}`, dueDate: addDays(club.today, 15), kinds, athletes: who.map(([athleteId, kind]) => ({ athleteId, kind })),
    clubCents: null, coaches: null, actor: club.owner, idempotencyKey: `licences-${randomUUID()}`, ...extra,
  });
  const change = async (ids: string[], what: Parameters<typeof changeLicences>[0]["change"], actor = club.owner) => changeLicences({ organizationId: club.organizationId, ids, change: what, actor });
  /** Written down in «Cobrar otra cosa», as the club calls it there. */
  const charge = (athleteIds: string[], name: string, cents: number) =>
    prepareExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "licence", name, cents, returningCents: null, federationCents: null, dueDate: addDays(club.today, 10), athleteIds, expectedCents: cents * athleteIds.length, actor: club.owner, idempotencyKey: `extra-${randomUUID()}` });
  const pay = async (chargeId: string, amountCents: number) =>
    recordManualPaymentForCharge({ organizationId: club.organizationId, chargeId, amountCents, method: "cash", receivedAt: new Date().toISOString(), idempotencyKey: `pay-${randomUUID()}`, actor: club.owner });
  const enters = async (athleteIds: string[], email: string) => {
    const userId = randomUUID();
    await db.execute(sql`insert into auth.users (id, email, email_confirmed_at) values (${userId}::uuid, ${email}, now())`);
    await db.execute(sql`update zaltyko.guardians set auth_user_id = ${userId}::uuid where id in (select link.guardian_id from zaltyko.family_members as member
      join zaltyko.family_guardians as link on link.family_id = member.family_id where member.athlete_id = ${athleteIds[0]!}::uuid)`);
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of [EXTRA_CHARGES_FLAG, LICENCES_FLAG, "ZALTYKO_NEW_UI_ENABLED", "ZALTYKO_FAMILY_ACCESS_ENABLED", "ZALTYKO_FAMILY_ANSWERS_ENABLED"]) vi.stubEnv(flag, "true");
    for (const [table, name] of [["extra_charges", "20261228180000_extra_charges"], ["family_notices", "20261114121500_family_access_notices"], ["family_notice_athletes", "20261224130000_family_answers"]] as const)
      if (!(await there(table))) {
        await db.execute(sql.raw(candidate(name)));
        lent.push(table);
      }
    forgetExtraChargesInstalled();
    await db.execute(sql`alter table auth.users add column if not exists email_confirmed_at timestamptz`);
    [club, other] = [await seedAcademy("LICENCES", 2), await seedAcademy("LICENCES OTHER")];
    year = licenceYear(club.today);
    base = await club.group("Base 4");
    for (const [given, tutor] of [["Laura", "Silvia"], ["Marta", "Carmen"], ["Ines", "Luis"], ["Blanca", "Patricia"]] as const) {
      girls[given] = await club.athlete(given, "Prueba");
      await club.existingMembership(base, girls[given]!);
      homes[given] = await family(club, [girls[given]!], { name: tutor, email: `${tutor.toLowerCase()}-l@example.invalid`, phone: `+3460055510${Object.keys(girls).length}` });
    }
    // A sister of Laura, and one with nobody who pays.
    girls.Lucia = await club.athlete("Lucia", "Prueba");
    await club.existingMembership(base, girls.Lucia);
    await db.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on) values (${club.organizationId}::uuid, ${homes.Laura!.familyId}::uuid, ${girls.Lucia}::uuid, 'parent', '2026-09-01')`);
    girls.Sola = await club.athlete("Sola", "Prueba");
    await club.existingMembership(base, girls.Sola);
    coach = String((await db.execute(sql`with one as (insert into zaltyko.people (id, organization_id, given_name, family_name) values (gen_random_uuid(), ${club.organizationId}::uuid, 'Noelia', 'Prueba') returning id)
      insert into zaltyko.staff_profiles (organization_id, person_id) select ${club.organizationId}::uuid, id from one returning id::text as id`)).rows[0]!.id);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!disposablePgEnabled) return;
    await db.execute(sql`drop table if exists zaltyko.federation_licences`);
    if (lent.includes("family_notice_athletes")) await db.execute(sql`drop table if exists zaltyko.family_notice_athletes, zaltyko.family_notice_questions`);
    if (lent.includes("family_notices")) await db.execute(sql`drop table if exists zaltyko.family_notice_recipients, zaltyko.family_notices, zaltyko.guardian_notification_preferences, zaltyko.guardian_access_invitations`);
    if (lent.includes("extra_charges")) await db.execute(sql`drop table if exists zaltyko.extra_charges`);
    forgetLicencesInstalled();
    forgetExtraChargesInstalled();
  });

  it("without its table nothing is offered, and with it only while its switch is on", async () => {
    forgetLicencesInstalled();
    expect([await areLicencesInstalled(), await areLicencesOffered(), await getLicenceBook(await scope())]).toEqual([false, false, null]);
    await expect(prepareLicences(ask([[girls.Laura!, "Autonómica"]]))).rejects.toMatchObject({ status: 503 });
    await db.execute(sql.raw(LICENCES));
    await expect(db.execute(sql.raw(LICENCES))).rejects.toThrow(/federation_licences absent/);
    await db.execute(sql`rollback`).catch(() => undefined);
    forgetLicencesInstalled();
    expect(await areLicencesOffered()).toBe(true);
    vi.stubEnv(LICENCES_FLAG, "false");
    expect(await getLicenceBook(await scope())).toBeNull();
    vi.stubEnv(LICENCES_FLAG, "true");
  });

  it("begins empty, with the names of its country and no price of ours", async () => {
    const first = await book();
    expect([first.year, first.years, first.licences, first.chargeName]).toEqual([year, [], [], `Licencia ${year}`]);
    expect(first.start).toEqual({ kinds: [{ name: "Autonómica", familyCents: null, federationCents: null }, { name: "Nacional", familyCents: null, federationCents: null }], who: {}, from: null, clubCents: null, coachCents: null, club: false, coaches: [] });
    expect(first.gymnasts.map(({ name, payer }) => [name.split(" ")[0], payer])).toEqual([["Blanca", true], ["Ines", true], ["Laura", true], ["Lucia", true], ["Marta", true], ["Sola", false]]);
    expect(first.coaches.map(({ name }) => name)).toContain("Noelia Prueba");
  });

  it("writes down who needs one and what each family owes, with whoever was already charged as she was", async () => {
    // Marta was charged through «Cobrar otra cosa» before there was a register.
    await prepareExtraCharges({ organizationId: club.organizationId, locationId: null, sites: null, kind: "licence", name: `Licencia ${year}`, cents: 7000, returningCents: null, federationCents: 6000, dueDate: addDays(club.today, 10), athleteIds: [girls.Marta!], expectedCents: 7000, actor: club.owner, idempotencyKey: `extra-${randomUUID()}` });
    const before = await book();
    expect([before.charged, before.start.who, before.start.kinds[0]]).toEqual([[girls.Marta], { [girls.Marta!]: "Autonómica" }, { name: "Autonómica", familyCents: 7000, federationCents: 6000 }]);
    const command = ask([[girls.Laura!, "Autonómica"], [girls.Lucia!, "autonómica "], [girls.Marta!, "Autonómica"], [girls.Ines!, "Promoción"], [girls.Sola!, "Promoción"]], { clubCents: 15000, coaches: { federationCents: 8000, staffProfileIds: [coach] } });
    const [one, again] = [await prepareLicences(command), await prepareLicences(command)];
    expect([one, again]).toEqual([{ licences: 7, charged: 3 }, one]);
    const { licences } = await book();
    expect(licences.map((it) => [it.givenName, it.holder, it.kind, it.chargedCents ?? it.familyCents, it.federationCents, it.owedCents, it.state])).toEqual([
      ["El club", "club", null, 0, 15000, 0, "missing"], ["Noelia", "coach", null, 0, 8000, 0, "missing"], ["Ines", "athlete", "Promoción", 3500, 3000, 3500, "missing"],
      ["Laura", "athlete", "Autonómica", 6500, 6000, 6500, "missing"], ["Lucia", "athlete", "Autonómica", 6500, 6000, 6500, "missing"], ["Marta", "athlete", "Autonómica", 7000, 6000, 7000, "missing"],
      ["Sola", "athlete", "Promoción", 3500, 3000, null, "missing"],
    ]);
    expect(licenceTotals(licences)).toEqual({ familyCents: 27000, collectedCents: 0, federationCents: 15000 + 8000 + 3000 * 2 + 6000 * 3, requestedCents: 0 });
    // In Cobros it is one thing, whatever the kind.
    expect((await listExtraThings(await scope())).map(({ name, billedCents }) => [name, billedCents])).toEqual([[`Licencia ${year}`, 23500]]);
    await expect(prepareLicences({ ...command, clubCents: 1 })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    await expect(prepareLicences(ask([[girls.Laura!, "Promoción"]]))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(prepareLicences(ask([], { clubCents: 1 }))).rejects.toMatchObject({ code: "QUOTE_STALE" });
  });

  it("goes one step at a time, back when it was a mistake, and a repeated request changes nothing", async () => {
    const [ines, club_] = [await line("Ines"), await line("El club")];
    expect([isReady(ines), isReady(club_)]).toEqual([false, true]);
    await pay(ines.chargeId!, 3500);
    expect(isReady(await line("Ines"))).toBe(true);
    const both = [ines.id, club_.id];
    expect(await change(both, { from: "missing", to: "requested" })).toEqual({ changed: 2 });
    expect(await change(both, { from: "missing", to: "requested" })).toEqual({ changed: 0 });
    expect(licenceTotals((await book()).licences)).toMatchObject({ requestedCents: 18000, collectedCents: 3500 });
    await change([club_.id], { from: "requested", to: "held" });
    await expect(change(both, { from: "requested", to: "missing" })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await change([club_.id], { from: "held", to: "requested" });
    await change([club_.id], { from: "requested", to: "missing" });
    expect((await line("El club")).state).toBe("missing");
    await expect(change([club_.id], { from: "missing", to: "held" })).rejects.toThrow();
  });

  it("says what is missing, only of what is asked for each, and asking for it clears it", async () => {
    const [laura, noelia, ines] = [await line("Laura"), await line("Noelia"), await line("Ines")];
    await change([laura.id], { lacks: ["consent", "photo"] });
    expect((await line("Laura")).lacks).toEqual(["photo", "consent"]);
    await change([noelia.id], { lacks: ["certificate"] });
    await expect(change([laura.id], { lacks: ["certificate"] })).rejects.toMatchObject({ status: 422 });
    await expect(change([ines.id], { lacks: ["photo"] })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await change([noelia.id], { from: "missing", to: "requested" });
    expect((await line("Noelia")).lacks).toEqual([]);
  });

  it("tells each family only of its own, once a day, and says who has to be told by hand", async () => {
    const [laura, lucia, blanca] = [await line("Laura"), await line("Lucia"), girls.Blanca!];
    await prepareLicences(ask([[blanca, "Autonómica"]]));
    await change([lucia.id], { lacks: ["identity"] });
    await change([(await line("Blanca")).id], { lacks: ["photo"] });
    await enters([girls.Laura!], `${randomUUID()}@example.invalid`);
    expect(await canTellFamilies()).toBe(true);
    expect((await book()).reach).toEqual({ [girls.Laura!]: { portal: true, phone: "+34600555101" }, [girls.Lucia!]: { portal: true, phone: "+34600555101" }, [girls.Marta!]: { portal: false, phone: "+34600555102" }, [blanca]: { portal: false, phone: "+34600555104" } });
    mail.send.mockClear();
    const tell = () => tellFamilies({ organizationId: club.organizationId, year, actor: club.owner });
    const [told, twice] = [await tell(), await tell()];
    expect([told.told, [...told.ids].sort(), twice]).toEqual([1, [laura.id, lucia.id].sort(), { told: 0, ids: told.ids }]);
    const { rows } = await db.execute(sql`select title, body from zaltyko.family_notices where organization_id = ${club.organizationId}::uuid`);
    expect(rows).toEqual([{ title: `Licencia ${year}: falta algo`, body: `Para pedir la licencia ${year} de Laura falta una foto de carnet y que aceptes el correo que te ha mandado la federación. Para pedir la licencia ${year} de Lucia falta su DNI en vigor. Sin la licencia no puede competir.` }]);
    expect([(await line("Laura")).toldOn, (await line("Lucia")).toldOn, (await line("Blanca")).toldOn]).toEqual([club.today, club.today, null]);
    await change([(await line("Blanca")).id], { told: true });
    expect((await line("Blanca")).toldOn).toBe(club.today);
    // The club sees to whom it went, not «the whole club».
    const { notices } = await getOwnerNoticesBundle({ organizationId: club.organizationId, locationId: club.locationIds[0]!, actor: club.owner });
    expect(notices.map(({ targetName }) => targetName)).toEqual(["La familia de Laura y Lucia"]);
    // Something new is missing: what she was told is no longer all of it.
    await change([laura.id], { lacks: ["photo"] });
    expect((await line("Laura")).toldOn).toBe(club.today);
    await change([laura.id], { lacks: ["photo", "identity"] });
    expect((await line("Laura")).toldOn).toBeNull();
  });

  it("one that is not needed goes with what her family owed, never with what is paid nor with her sister's", async () => {
    const lucia = await line("Lucia");
    expect(await dropLicence({ organizationId: club.organizationId, id: lucia.id, actor: club.owner })).toEqual({ debt: "voided" });
    expect([(await line("Lucia")) ?? null, (await line("Laura")).owedCents]).toEqual([null, 6500]);
    await pay((await line("Marta")).chargeId!, 1000);
    expect(await dropLicence({ organizationId: club.organizationId, id: (await line("Marta")).id, actor: club.owner })).toEqual({ debt: "kept" });
    expect(await dropLicence({ organizationId: club.organizationId, id: (await line("Sola")).id, actor: club.owner })).toEqual({ debt: "none" });
    await expect(dropLicence({ organizationId: club.organizationId, id: (await line("Ines")).id, actor: club.owner })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    // Marta can be written down again, without being charged again.
    expect(await prepareLicences(ask([[girls.Marta!, "Autonómica"]]))).toEqual({ licences: 1, charged: 0 });
    expect(await line("Marta")).toMatchObject({ familyCents: 7000, chargedCents: 7000, owedCents: 6000 });
  });

  it("knows the charges of this year by any of its names, and never takes last year's for them", async () => {
    const some = ["Ona", "Pia", "Rut", "Gema"];
    for (const given of some) {
      girls[given] = await club.athlete(given, "Extra");
      await club.existingMembership(base, girls[given]!);
    }
    await family(club, [girls.Ona!, girls.Pia!], { name: "Olga", email: "olga-l@example.invalid", phone: "+34600555201" });
    await family(club, [girls.Rut!], { name: "Rosa", email: "rosa-l@example.invalid", phone: "+34600555202" });
    // In two homes at once: nobody is chosen for them.
    for (const [index, tutor] of ["Gloria", "Guillermo"].entries()) await family(club, [girls.Gema!], { name: tutor, email: `${tutor}-l@example.invalid`, phone: `+3460055521${index}` });
    const cobros = charge;
    await cobros([girls.Rut!], `Licencia ${year - 1}`, 5000);
    await pay((await db.execute(sql`select charge.id::text as id from zaltyko.charges as charge join zaltyko.extra_charges as extra on extra.invoice_line_id = charge.invoice_line_id where extra.athlete_id = ${girls.Rut!}::uuid`)).rows[0]!.id as string, 5000);
    await cobros([girls.Ona!, girls.Pia!], `Federativa ${year} escuela`, 3000);
    const before = await book();
    expect([girls.Ona, girls.Pia, girls.Rut].map((one) => before.charged.includes(one!))).toEqual([true, true, false]);
    expect(await prepareLicences(ask(some.map((given) => [girls[given]!, "Autonómica"])))).toEqual({ licences: 4, charged: 1 });
    const seen = async (given: string) => (({ chargedCents, owedCents, shared, twoHomes }) => ({ chargedCents, owedCents, shared, twoHomes }))(await line(given));
    expect(await seen("Ona")).toEqual({ chargedCents: 3000, owedCents: 3000, shared: true, twoHomes: false });
    expect(await seen("Rut")).toEqual({ chargedCents: 6500, owedCents: 6500, shared: false, twoHomes: false });
    expect(await seen("Gema")).toEqual({ chargedCents: null, owedCents: null, shared: false, twoHomes: true });
    // In one invoice with her sister's: it stays, and it is said.
    expect(await dropLicence({ organizationId: club.organizationId, id: (await line("Ona")).id, actor: club.owner })).toEqual({ debt: "kept" });
    expect((await seen("Pia")).owedCents).toBe(3000);
    // One that the club was going to pay, charged later in Cobros: it is owed.
    await dropLicence({ organizationId: club.organizationId, id: (await line("Rut")).id, actor: club.owner });
    await prepareLicences(ask([[girls.Rut!, "Autonómica"]], { kinds: [{ name: "Autonómica", familyCents: 0, federationCents: 6000 }] }));
    expect(await seen("Rut")).toMatchObject({ chargedCents: null, owedCents: 0 });
    await cobros([girls.Rut!], `Licencia ${year}`, 2500);
    expect(await seen("Rut")).toMatchObject({ chargedCents: 2500, owedCents: 2500 });
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = any(${sql`array[${sql.join(some.map((given) => sql`${girls[given]!}::uuid`), sql`, `)}]`})`);
    expect((await book()).licences.map(({ givenName }) => givenName)).not.toContain("Pia");
  });

  it("reads the year of a season as its second one, of a name without a year when it was written, and says paid only when all is", async () => {
    const short = (one: number) => String(one).slice(2);
    const some = ["Sara", "Tina", "Uma", "Vera"];
    for (const [index, given] of some.entries()) {
      girls[given] = await club.athlete(given, "Temporada");
      await club.existingMembership(base, girls[given]!);
      await family(club, [girls[given]!], { name: `Madre ${given}`, email: `${given}-t@example.invalid`, phone: `+3460055530${index}` });
    }
    await charge([girls.Sara!], `Licencia ${year - 1}-${short(year)}`, 4000);
    await charge([girls.Tina!], `Licencia ${year}/${year + 1}`, 4100);
    await charge([girls.Uma!], "Federativa", 4200);
    await db.execute(sql`update zaltyko.extra_charges set created_at = created_at - interval '14 months' where athlete_id = ${girls.Uma!}::uuid`);
    await charge([girls.Vera!], `Licencia ${year}`, 4300);
    await pay((await db.execute(sql`select charge.id::text as id from zaltyko.charges as charge join zaltyko.extra_charges as extra on extra.invoice_line_id = charge.invoice_line_id where extra.athlete_id = ${girls.Vera!}::uuid`)).rows[0]!.id as string, 4300);
    await charge([girls.Vera!], `Licencia ${year} nacional`, 1500);
    const { charged, chargeName } = await book();
    expect(some.map((given) => charged.includes(girls[given]!))).toEqual([true, false, false, true]);
    // What it is called from now on always says its year.
    expect(chargeName).toContain(String(year));
    expect(await prepareLicences(ask(some.map((given) => [girls[given]!, "Autonómica"])))).toEqual({ licences: 4, charged: 2 });
    expect(await Promise.all(some.map(async (given) => (await line(given)).owedCents))).toEqual([4000, 6500, 6500, 1500]);
    await expect(prepareLicences(ask([], { chargeName: "Federativa", clubCents: 100 }))).rejects.toThrow();
    await db.execute(sql`update zaltyko.athletes set is_active = false where id = any(${sql`array[${sql.join(some.map((given) => sql`${girls[given]!}::uuid`), sql`, `)}]`})`);
  });

  it("changes nothing of a year that is over, also from a page left open", async () => {
    const [{ id }] = (await db.execute(sql`insert into zaltyko.federation_licences (organization_id, year, holder, athlete_id, kind, family_cents, federation_cents)
      values (${club.organizationId}::uuid, ${Number(club.today.slice(0, 4)) - 1}, 'athlete', ${girls.Laura!}::uuid, 'Autonómica', 0, 0) returning id::text as id`)).rows as [{ id: string }];
    const organizationId = club.organizationId;
    await expect(changeLicences({ organizationId, ids: [id], change: { from: "missing", to: "requested" }, actor: club.owner })).rejects.toThrow("Ese año ya ha terminado.");
    await expect(dropLicence({ organizationId, id, actor: club.owner })).rejects.toThrow("Ese año ya ha terminado.");
    await db.execute(sql`delete from zaltyko.federation_licences where id = ${id}::uuid`);
  });

  it("the next year begins with whoever had one, with her kind and the last prices", async () => {
    await db.execute(sql`update zaltyko.federation_licences set year = year - 1, charge_name = case when charge_name is null then null else 'Licencia vieja' end where organization_id = ${club.organizationId}::uuid`);
    await db.execute(sql`update zaltyko.extra_charges set name = 'Licencia vieja ' || left(invoice_line_id::text, 8), created_at = created_at - interval '14 months' where organization_id = ${club.organizationId}::uuid`);
    const next = await book();
    expect([next.licences, next.years, next.chargeName, next.charged, next.start.from]).toEqual([[], [year - 1], `Licencia ${year}`, [], year - 1]);
    expect(next.start.who).toEqual({ [girls.Laura!]: "Autonómica", [girls.Blanca!]: "Autonómica", [girls.Marta!]: "Autonómica", [girls.Ines!]: "Promoción" });
    expect([next.start.club, next.start.clubCents, next.start.coaches, next.start.coachCents]).toEqual([true, 15000, [coach], 8000]);
    expect((await getLicenceBook(await scope(), year - 1))!.licences.length).toBeGreaterThan(3);
    // A price of zero: the club pays it, and nobody is asked for anything.
    expect(await prepareLicences(ask([[girls.Laura!, "Autonómica"]], { kinds: [{ name: "Autonómica", familyCents: 0, federationCents: 6000 }] }))).toEqual({ licences: 1, charged: 0 });
    expect(isReady(await line("Laura"))).toBe(true);
  });

  it("is only for who runs the whole club, and never with somebody of another", async () => {
    const [trainer, manager, south] = [await club.member("coach"), await club.member("manager"), await club.member("admin", [club.locationIds[1]!])];
    const laura = await line("Laura");
    for (const actor of [manager, south]) expect(await getLicenceBook(await scope(actor))).toBeNull();
    for (const actor of [trainer, manager, south, other.owner]) {
      await expect(prepareLicences(ask([[girls.Marta!, "Autonómica"]], { actor }))).rejects.toMatchObject({ status: 403 });
      await expect(change([laura.id], { lacks: ["photo"] }, actor)).rejects.toMatchObject({ status: 403 });
      await expect(dropLicence({ organizationId: club.organizationId, id: laura.id, actor })).rejects.toMatchObject({ status: 403 });
      await expect(tellFamilies({ organizationId: club.organizationId, year, actor })).rejects.toMatchObject({ status: 403 });
    }
    const stranger = await other.athlete("Ajena");
    await expect(prepareLicences(ask([[stranger, "Autonómica"]]))).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(changeLicences({ organizationId: other.organizationId, ids: [laura.id], change: { lacks: [] }, actor: other.owner })).rejects.toMatchObject({ code: "QUOTE_STALE" });
    await expect(dropLicence({ organizationId: other.organizationId, id: laura.id, actor: other.owner })).rejects.toMatchObject({ code: "QUOTE_STALE" });
  });

  it("never writes a name, a kind or a telephone in the log nor in the events", async () => {
    const log = JSON.stringify((await db.execute(sql`select action, after, before, metadata from zaltyko.audit_log where organization_id = ${club.organizationId}::uuid
      union all select event_name, payload, null, null from zaltyko.outbox_events where organization_id = ${club.organizationId}::uuid`)).rows);
    expect(log).toContain("licences.prepared");
    expect(log).toContain("licence.moved");
    expect(log).not.toMatch(/Prueba|Laura|Autonómica|Licencia \d|600555|foto/);
  });

  it("goes with the gymnast when she is erased, and stays when only whoever wrote it leaves", async () => {
    const actions = (await db.execute(sql`select confrelid::regclass::text as target, confdeltype as action from pg_constraint where conrelid = 'zaltyko.federation_licences'::regclass and contype = 'f' order by 1`)).rows;
    expect(actions).toEqual([{ target: "zaltyko.athletes", action: "c" }, { target: "zaltyko.organization_members", action: "n" }, { target: "zaltyko.organizations", action: "c" }, { target: "zaltyko.staff_profiles", action: "c" }]);
  });
});
