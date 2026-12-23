import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Identity comes from a header of this test; services and database are real.
vi.mock("@/lib/auth/current-user", () => ({
  getCurrentUser: async (request: Request) => {
    const id = request.headers.get("x-ci-user");
    return id ? { id } : null;
  },
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));
vi.mock("server-only", () => ({}));

import { GET as record } from "@/app/api/v1/owner/athletes/[athleteId]/record/route";
import { GET as list } from "@/app/api/v1/owner/athletes/route";
import { GET as pendingFees } from "@/app/api/v1/owner/billing/pending-fees/route";
import { GET as search } from "@/app/api/v1/owner/search/route";
import { db } from "@/db";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, addDays, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

function get(actor: Actor, params: Record<string, string>) {
  return new Request(`https://zaltyko.test/api/v1/owner/directory?${new URLSearchParams(params)}`, {
    headers: { "x-ci-user": actor.userId },
  });
}
async function data(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  return (await response.json()).data;
}
const names = (body: { items: Array<{ name: string }> }) => body.items.map((item) => item.name);

async function family(academy: Academy, athleteIds: string[], tutor: { name: string; email: string; phone: string }) {
  const org = academy.organizationId;
  const [familyId, personId, guardianId, payerId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${familyId}::uuid, ${org}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.people (id, organization_id, given_name, family_name)
    values (${personId}::uuid, ${org}::uuid, ${tutor.name}, 'Tutora')`);
  await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardianId}::uuid, ${org}::uuid, ${personId}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship)
    values (${org}::uuid, ${familyId}::uuid, ${guardianId}::uuid, 'parent')`);
  await db.execute(sql`
    insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
    values (${org}::uuid, ${guardianId}::uuid, 'email', ${tutor.email}, ${tutor.email}, true),
           (${org}::uuid, ${guardianId}::uuid, 'phone', ${tutor.phone}, ${tutor.phone}, true)`);
  await db.execute(sql`
    insert into zaltyko.family_payers (id, organization_id, family_id, guardian_id, is_primary, starts_on)
    values (${payerId}::uuid, ${org}::uuid, ${familyId}::uuid, ${guardianId}::uuid, true, '2026-09-01')`);
  for (const athleteId of athleteIds) {
    await db.execute(sql`
      insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on)
      values (${org}::uuid, ${familyId}::uuid, ${athleteId}::uuid, 'parent', '2026-09-01')`);
  }
  return { familyId, payerId };
}

/** One invoice with one charge, partly paid when `paidCents` is given. */
async function charge(
  academy: Academy,
  input: {
    family: { familyId: string; payerId: string };
    athleteId: string;
    reference: string;
    cents: number;
    dueOn: string;
    paidCents?: number;
    currency?: string;
    locationId?: string;
    invoiceStatus?: string;
  }
) {
  const org = academy.organizationId;
  const [invoiceId, lineId, chargeId, planId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const site = input.locationId ?? academy.locationIds[0]!;
  const currency = input.currency ?? "EUR";
  const due = `${input.dueOn}T10:00:00Z`;
  await db.execute(sql`
    insert into zaltyko.invoices (id, organization_id, location_id, family_id, family_payer_id, reference, status, currency,
      total_amount_cents, issued_at, due_at, idempotency_key)
    values (${invoiceId}::uuid, ${org}::uuid, ${site}::uuid, ${input.family.familyId}::uuid, ${input.family.payerId}::uuid,
      ${input.reference}, ${input.invoiceStatus ?? "issued"}, ${currency}, ${input.cents}, now(), ${due}::timestamptz, ${`ci-${invoiceId}`})`);
  await db.execute(sql`
    insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence)
    values (${planId}::uuid, ${org}::uuid, 'Mensual', ${input.cents}, ${currency}, 'monthly')`);
  await db.execute(sql`
    insert into zaltyko.invoice_lines (id, organization_id, invoice_id, price_plan_id, line_type, quantity, unit_amount_cents, amount_cents,
      currency, service_period_start, service_period_end, location_id, athlete_id)
    values (${lineId}::uuid, ${org}::uuid, ${invoiceId}::uuid, ${planId}::uuid, 'monthly_fee', 1, ${input.cents}, ${input.cents},
      ${currency}, '2026-12-01', '2026-12-31', ${site}::uuid, ${input.athleteId}::uuid)`);
  await db.execute(sql`
    insert into zaltyko.charges (id, organization_id, location_id, invoice_id, invoice_line_id, family_id, family_payer_id,
      status, amount_cents, currency, due_at, service_period_start, service_period_end, idempotency_key)
    values (${chargeId}::uuid, ${org}::uuid, ${site}::uuid, ${invoiceId}::uuid, ${lineId}::uuid, ${input.family.familyId}::uuid,
      ${input.family.payerId}::uuid, ${input.paidCents ? "partially_paid" : "due"}, ${input.cents}, ${currency},
      ${due}::timestamptz, '2026-12-01', '2026-12-31', ${`ci-${chargeId}`})`);
  if (input.paidCents) {
    const paymentId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.payments (id, organization_id, location_id, family_id, status, amount_cents, currency, received_at,
        idempotency_key, source, manual_method, recorded_by_user_id)
      values (${paymentId}::uuid, ${org}::uuid, ${site}::uuid, ${input.family.familyId}::uuid, 'succeeded', ${input.paidCents},
        ${currency}, now(), ${`ci-${paymentId}`}, 'manual', 'cash', ${academy.owner.userId}::uuid)`);
    await db.execute(sql`
      insert into zaltyko.payment_allocations (organization_id, payment_id, charge_id, amount_cents, currency, allocated_at, idempotency_key)
      values (${org}::uuid, ${paymentId}::uuid, ${chargeId}::uuid, ${input.paidCents}, ${currency}, now(), ${`ci-alloc-${paymentId}`})`);
  }
  return chargeId;
}

/** Two sites; Lucía and Nora at the first, Olga at the second, Vera with no group, Ada archived. */
async function club(label: string) {
  const academy = await seedAcademy(label, 2);
  const [north, south] = academy.locationIds as [string, string];
  const alevin = await academy.group("Alevín");
  const sur = await academy.group("Sur", { locationId: south });
  const monday = await academy.classTemplate("Lunes tarde");
  const lucia = await academy.athlete("Lucía", "Pérez Núñez");
  const nora = await academy.athlete("Nora", "Álvarez");
  const olga = await academy.athlete("Olga", "Sur");
  const vera = await academy.athlete("Vera", "Sin Grupo");
  const ada = await academy.athlete("Ada", "Archivada");
  await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${ada}::uuid`);
  await db.execute(sql`
    update zaltyko.people set date_of_birth = '2016-03-15'
    where id = (select person_id from zaltyko.athletes where id = ${lucia}::uuid)`);
  await academy.existingMembership(alevin, lucia);
  await academy.existingMembership(alevin, nora);
  await academy.existingMembership(sur, olga);
  // Olga trained at the first site before.
  await academy.existingMembership(alevin, olga, "2026-09-01", "ended");
  await academy.pricedEnrollment(lucia, monday);
  await db.execute(sql`
    insert into zaltyko.class_template_weekdays (organization_id, class_template_id, iso_weekday, starts_at_local, ends_at_local)
    values (${academy.organizationId}::uuid, ${monday}::uuid, 3, '17:00', '18:30'), (${academy.organizationId}::uuid, ${monday}::uuid, 1, '17:00', '18:30')`);
  const enrollmentId = (await academy.enrollments())[0]!.id;
  for (const [index, status] of ["present", "late", "absent", "present"].entries()) {
    const sessionId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${sessionId}::uuid, ${academy.organizationId}::uuid, ${north}::uuid, ${monday}::uuid, 'completed',
        now() - make_interval(days => ${index === 3 ? 120 : index + 1}), now() - make_interval(days => ${index === 3 ? 120 : index + 1}) + interval '1 hour')`);
    await db.execute(sql`
      insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status)
      values (${academy.organizationId}::uuid, ${north}::uuid, ${sessionId}::uuid, ${enrollmentId}::uuid, ${lucia}::uuid, ${status})`);
  }
  const perez = await family(academy, [lucia, nora], { name: "Marta", email: `marta-${label}@example.invalid`, phone: "+34600112233" });
  const surFamily = await family(academy, [olga], { name: "Sonia", email: `sonia-${label}@example.invalid`, phone: "+34600445566" });
  await charge(academy, { family: perez, athleteId: lucia, reference: `${label}-001`, cents: 4500, dueOn: addDays(academy.today, -20), paidCents: 1500 });
  await charge(academy, { family: perez, athleteId: nora, reference: `${label}-002`, cents: 4000, dueOn: addDays(academy.today, 10) });
  await charge(academy, { family: surFamily, athleteId: olga, reference: `${label}-003`, cents: 3000, dueOn: addDays(academy.today, -5), locationId: south });
  await charge(academy, { family: surFamily, athleteId: olga, reference: `${label}-004`, cents: 9900, dueOn: addDays(academy.today, -5), invoiceStatus: "draft", locationId: south });
  return { academy, north, south, alevin, sur, monday, lucia, nora, olga, vera, ada, perez, surFamily };
}

describe.skipIf(!disposablePgEnabled)("gymnast list, record, fees and search on disposable PostgreSQL", () => {
  let mine: Awaited<ReturnType<typeof club>>;
  let other: Awaited<ReturnType<typeof club>>;
  let coach: Actor;
  let manager: Actor;
  let adminSouth: Actor;

  beforeAll(async () => {
    assertDisposablePostgres();
    mine = await club("MIA");
    other = await club("OTRA");
    coach = await mine.academy.member("coach", mine.north);
    manager = await mine.academy.member("manager", mine.north);
    adminSouth = await mine.academy.member("admin", mine.south);
  });
  const at = (extra: Record<string, string> = {}) => ({ organizationId: mine.academy.organizationId, ...extra });
  const open = (actor: Actor, athleteId: string, extra: Record<string, string> = {}) =>
    record(get(actor, at(extra)), { params: Promise.resolve({ athleteId }) });

  it("lists every gymnast of the academy, also with no group, and none of another", async () => {
    const body = await data(await list(get(mine.academy.owner, at())));
    // By the name shown, accents apart.
    expect(names(body)).toEqual(["Lucía Pérez Núñez", "Nora Álvarez", "Olga Sur", "Vera Sin Grupo"]);
    expect([body.total, body.withoutGroup]).toEqual([4, 1]);
    expect(body.items[0]).toEqual({
      athleteId: mine.lucia,
      name: "Lucía Pérez Núñez",
      givenName: "Lucía",
      familyName: "Pérez Núñez",
      isActive: true,
      dateOfBirth: "2016-03-15",
      classCount: 1,
      groups: [
        { groupId: mine.alevin, name: "Alevín", locationId: mine.north, status: "active", leotard: { color: null, cut: null } },
      ],
      recentAttendance: ["present", "late", "absent", "present"].map((status) => ({ status, startsAt: expect.any(String) })),
      adults: "Marta Tutora",
      // Hers past its date: 45 less the 15 already paid.
      overdue: [{ currency: "EUR", cents: 3000 }],
    });
    // Nobody has taken Vera's attendance: an empty history, never a full one.
    expect(body.items[3]).toMatchObject({ name: "Vera Sin Grupo", groups: [], classCount: 0, recentAttendance: [], adults: null, overdue: null });
    // Two groups, two leotards, and the same ones in the record.
    const looks = body.groups.map((item: { look: { color: { id: string }; cut: { id: string } } }) => `${item.look.color.id}/${item.look.cut.id}`);
    expect(new Set(looks).size).toBe(2);
    expect((await data(await open(mine.academy.owner, mine.lucia))).groups[0].look).toEqual(body.groups[0].look);
    expect(body.groups.map((item: { name: string; memberCount: number }) => [item.name, item.memberCount])).toEqual([["Alevín", 2], ["Sur", 1]]);
  });

  it("filters by name without accents, by group, with no group, archived, by site and by page", async () => {
    const owner = mine.academy.owner;
    const listed = async (extra: Record<string, string>) => names(await data(await list(get(owner, at(extra)))));
    expect(await listed({ q: "NUNEZ luc" })).toEqual(["Lucía Pérez Núñez"]);
    expect(await listed({ q: "alvarez" })).toEqual(["Nora Álvarez"]);
    expect(await listed({ q: "%" })).toEqual([]);
    // By her family contact: both sisters of Marta.
    expect(await listed({ q: "marta" })).toEqual(["Lucía Pérez Núñez", "Nora Álvarez"]);
    expect(await listed({ q: "marta", groupId: mine.sur })).toEqual([]);
    expect(await listed({ groupId: mine.sur })).toEqual(["Olga Sur"]);
    expect(await listed({ groupId: "none" })).toEqual(["Vera Sin Grupo"]);
    expect(await listed({ groupId: other.alevin })).toEqual([]);
    expect(await listed({ status: "archived" })).toEqual(["Ada Archivada"]);
    expect(await listed({ locationId: mine.south })).toEqual(["Olga Sur"]);
    const second = await data(await list(get(owner, at({ page: "2", pageSize: "3" }))));
    expect([second.items.length, second.total]).toEqual([1, 4]);
  });

  it("opens the whole record for the owner", async () => {
    const body = await data(await open(mine.academy.owner, mine.lucia));
    expect(body.athlete).toMatchObject({ name: "Lucía Pérez Núñez", dateOfBirth: "2016-03-15" });
    expect(body.groups).toHaveLength(1);
    expect(body.classes).toEqual([
      expect.objectContaining({
        name: "Lunes tarde",
        status: "active",
        schedule: [
          { weekday: 1, startsAt: "17:00", endsAt: "18:30" },
          { weekday: 3, startsAt: "17:00", endsAt: "18:30" },
        ],
        fee: { name: "Cuota", amountCents: 4500, currency: "EUR" },
      }),
    ]);
    expect(body.attendance.counts).toEqual({ present: 1, late: 1, absent: 1, excused: 0 });
    expect(body.attendance.recent.map((item: { status: string }) => item.status)).toEqual(["present", "late", "absent"]);
    expect(body.family).toEqual([
      {
        familyId: mine.perez.familyId,
        guardians: [expect.objectContaining({ name: "Marta Tutora", isPayer: true, email: "marta-MIA@example.invalid", phone: "+34600112233" })],
      },
    ]);
    expect(body.fees.totals).toEqual([
      { currency: "EUR", families: 1, overdueFamilies: 1, outstandingCents: 7000, overdueCents: 3000 },
    ]);
    expect(body.levels).toBeNull();
    expect((await data(await open(mine.academy.owner, mine.ada))).athlete.isActive).toBe(false);
  });

  it("groups what is owed by family, overdue first, and ignores drafts", async () => {
    const body = await data(await pendingFees(get(mine.academy.owner, at())));
    expect(body.totals).toEqual([
      { currency: "EUR", families: 2, overdueFamilies: 2, outstandingCents: 10000, overdueCents: 6000 },
    ]);
    expect(body.items.map((item: { payerName: string }) => item.payerName)).toEqual(["Marta Tutora", "Sonia Tutora"]);
    expect(body.items[0]).toMatchObject({
      familyId: mine.perez.familyId,
      athleteNames: ["Lucía Pérez Núñez", "Nora Álvarez"],
      outstandingCents: 7000,
      overdueCents: 3000,
      paidCents: 1500,
      oldestDueAt: expect.stringContaining(addDays(mine.academy.today, -20)),
      charges: [
        { invoiceReference: "MIA-001", athleteName: "Lucía Pérez Núñez", overdue: true, totalCents: 4500, paidCents: 1500, outstandingCents: 3000 },
        { invoiceReference: "MIA-002", athleteName: "Nora Álvarez", overdue: false, totalCents: 4000, paidCents: 0, outstandingCents: 4000 },
      ],
    });
    const south = await data(await pendingFees(get(adminSouth, at())));
    expect(south.items.map((item: { familyId: string }) => item.familyId)).toEqual([mine.surFamily.familyId]);
    const paged = await data(await pendingFees(get(mine.academy.owner, at({ page: "2", pageSize: "1" }))));
    expect([paged.items[0].payerName, paged.total, paged.totals[0].outstandingCents]).toEqual(["Sonia Tutora", 2, 10000]);
  });

  it("never adds two currencies together", async () => {
    const academy = await seedAcademy("MXN");
    const athleteId = await academy.athlete("Ana", "Divisas");
    const one = await family(academy, [athleteId], { name: "Lía", email: "lia@example.invalid", phone: "+34600999888" });
    await charge(academy, { family: one, athleteId, reference: "D-1", cents: 1000, dueOn: addDays(academy.today, -1) });
    await charge(academy, { family: one, athleteId, reference: "D-2", cents: 50000, currency: "MXN", dueOn: addDays(academy.today, -1) });
    const body = await data(await pendingFees(get(academy.owner, { organizationId: academy.organizationId })));
    expect(body.totals.map((item: { currency: string; outstandingCents: number }) => [item.currency, item.outstandingCents])).toEqual([
      ["EUR", 1000],
      ["MXN", 50000],
    ]);
    expect(body.items).toHaveLength(2);
  });

  it("finds gymnasts, tutors, groups, classes and invoices from one box", async () => {
    const found = async (q: string, actor = mine.academy.owner) =>
      (await data(await search(get(actor, at({ q }))))).items.map((item: { type: string; title: string }) => `${item.type}:${item.title}`);
    expect(await found("perez")).toEqual(["athlete:Lucía Pérez Núñez"]);
    expect(await found("alevin")).toEqual(["group:Alevín"]);
    expect(await found("lunes")).toEqual(["class:Lunes tarde"]);
    expect(await found("marta")).toEqual(["guardian:Marta Tutora"]);
    expect(await found("600 11 22")).toEqual(["guardian:Marta Tutora"]);
    expect(await found("mia-00")).toEqual(expect.arrayContaining(["invoice:MIA-001", "invoice:MIA-003"]));
    expect(await found("mia-004")).toEqual([]);
    expect(await found("otra-00")).toEqual([]);
  });

  it("leads from an adult to her only gymnast, and to the list when there are two", async () => {
    const academy = await seedAcademy("UNICA");
    const [ana, bea, eva] = [await academy.athlete("Ana", "Uno"), await academy.athlete("Bea", "Dos"), await academy.athlete("Eva", "Dos")];
    await family(academy, [ana], { name: "Lola", email: "lola-u@example.invalid", phone: "+34600111000" });
    await family(academy, [bea, eva], { name: "Luz", email: "luz-u@example.invalid", phone: "+34600111001" });
    const { items } = await data(await search(get(academy.owner, { organizationId: academy.organizationId, q: "tutora" })));
    expect(items.map((item: { title: string; athleteId?: string }) => [item.title, item.athleteId])).toEqual([
      ["Lola Tutora", ana],
      ["Luz Tutora", undefined],
    ]);
  });

  it("puts first who begins with what was typed, before the six that fit", async () => {
    const academy = await seedAcademy("ORDEN");
    for (const name of ["Valeria", "Natalia", "Italia", "Rosalia", "Coral", "Vidal", "Opal"]) await academy.athlete(name, "Abad");
    await academy.athlete("Álma", "Zafra");
    const { items } = await data(await search(get(academy.owner, { organizationId: academy.organizationId, q: "al" })));
    expect(items).toHaveLength(6);
    expect(items[0].title).toBe("Álma Zafra");
  });

  it("never gives a coach money, families or birth dates, in any answer", async () => {
    const responses = [
      await list(get(coach, at())),
      await open(coach, mine.lucia),
      ...(await Promise.all(["perez", "marta", "600112233", "MIA-001", "lunes"].map((q) => search(get(coach, at({ q })))))),
    ];
    const bodies = await Promise.all(responses.map(data));
    const fields = new Set<string>();
    JSON.stringify(bodies, (key, value) => (fields.add(key), value));
    expect([...fields].filter((field) => /cents|amount|currency|fee|price|invoice|payer|guardian|adults|overdue|family$|birth|email|phone/iu.test(field))).toEqual([]);
    expect(JSON.stringify(bodies)).not.toMatch(/marta|example\.invalid|\+34|2016-03-15|MIA-00/iu);
    // The same reading does find them in what the owner receives.
    const owner = await data(await open(mine.academy.owner, mine.lucia));
    expect(JSON.stringify(owner)).toMatch(/outstandingCents.*|marta/iu);
    expect(names(bodies[0])).toEqual(["Lucía Pérez Núñez", "Nora Álvarez"]);
    expect(bodies[1].attendance.counts.present).toBe(1);
    expect(Object.keys(bodies[1]).sort()).toEqual(["athlete", "attendance", "classes", "groups", "levels"]);
    // Looking for a parent does not reveal whose daughter she is.
    expect(names(await data(await list(get(coach, at({ q: "marta" })))))).toEqual([]);
    expect((await pendingFees(get(coach, at()))).status).toBe(403);
  });

  it("keeps a coach and a manager inside their site", async () => {
    const titles = async (actor: Actor) => (await data(await search(get(actor, at({ q: "olga" }))))).items.map((item: { title: string }) => item.title);
    // Direction keeps the record of who trained at the site, without what she does at the other one.
    expect((await open(coach, mine.olga)).status).toBe(404);
    expect(await data(await open(manager, mine.olga))).toMatchObject({ groups: [], classes: [] });
    expect(names(await data(await list(get(manager, at({ q: "marta" })))))).toEqual([]);
    expect([await titles(coach), await titles(manager)]).toEqual([[], ["Olga Sur"]]);
    expect((await open(manager, mine.vera)).status).toBe(404);
    for (const actor of [coach, manager]) {
      expect((await list(get(actor, at({ locationId: mine.south })))).status).toBe(403);
      expect(names(await data(await list(get(actor, at({ groupId: mine.sur })))))).toEqual([]);
    }
    expect((await open(coach, mine.ada)).status).toBe(404);
    const seen = await data(await open(manager, mine.lucia));
    expect(["family" in seen, "fees" in seen, "fee" in seen.classes[0]]).toEqual([false, false, false]);
    expect((await pendingFees(get(manager, at()))).status).toBe(403);
  });

  it("tells who works at one site what is owed there, and never who the family is", async () => {
    const seen = await data(await list(get(adminSouth, at())));
    expect(names(seen)).toEqual(["Olga Sur"]);
    expect(seen.items[0].overdue).toEqual([{ currency: "EUR", cents: 3000 }]);
    expect("adults" in seen.items[0]).toBe(false);
    // How many have no group is not hers to know: she could not open them.
    expect(seen.withoutGroup).toBe(0);
    const [managed] = (await data(await list(get(manager, at())))).items;
    expect(["adults" in managed, "overdue" in managed]).toEqual([false, false]);
  });

  it("counts the debt of each girl once, in each currency, and names each adult once", async () => {
    const academy = await seedAcademy("DEUDA");
    const [ana, bea] = [await academy.athlete("Ana", "Dos"), await academy.athlete("Bea", "Dos")];
    const home = await family(academy, [ana, bea], { name: "Lía", email: "lia-d@example.invalid", phone: "+34600999777" });
    const late = addDays(academy.today, -3);
    await charge(academy, { family: home, athleteId: ana, reference: "X-1", cents: 1000, dueOn: late });
    await charge(academy, { family: home, athleteId: ana, reference: "X-2", cents: 50000, currency: "MXN", dueOn: late });
    await charge(academy, { family: home, athleteId: bea, reference: "X-3", cents: 2000, dueOn: late });
    const { items } = await data(await list(get(academy.owner, { organizationId: academy.organizationId })));
    expect(items.map((item: { overdue: unknown }) => item.overdue)).toEqual([
      expect.arrayContaining([{ currency: "EUR", cents: 1000 }, { currency: "MXN", cents: 50000 }]),
      [{ currency: "EUR", cents: 2000 }],
    ]);
    expect(items.map((item: { adults: string }) => item.adults)).toEqual(["Lía Tutora", "Lía Tutora"]);
  });

  it("paints what it finds with the leotard of its group", async () => {
    const items = async (q: string) => (await data(await search(get(mine.academy.owner, at({ q }))))).items;
    const [group] = await items("alevin");
    expect(group.look.color.id).toBeTruthy();
    expect((await items("perez"))[0].look).toEqual(group.look);
    expect("look" in (await items("vera"))[0]).toBe(false);
    expect("look" in (await items("marta"))[0]).toBe(false);
  });

  it("answers another academy's gymnast, academy and site as missing or forbidden", async () => {
    expect((await open(mine.academy.owner, other.lucia)).status).toBe(404);
    expect((await open(mine.academy.owner, "not-an-id")).status).toBe(404);
    const foreign = { organizationId: other.academy.organizationId };
    const context = { params: Promise.resolve({ athleteId: other.lucia }) };
    for (const response of [
      await list(get(mine.academy.owner, foreign)),
      await record(get(mine.academy.owner, foreign), context),
      await pendingFees(get(mine.academy.owner, foreign)),
      await search(get(mine.academy.owner, { ...foreign, q: "perez" })),
      await list(get(mine.academy.owner, at({ locationId: other.north }))),
    ]) {
      expect(response.status).toBe(403);
    }
    const anonymous = new Request(`https://zaltyko.test/api/v1/owner/athletes?organizationId=${mine.academy.organizationId}`);
    expect((await list(anonymous)).status).toBe(401);
    expect((await list(get(mine.academy.owner, at({ role: "owner" })))).status).toBe(400);
  });
});
