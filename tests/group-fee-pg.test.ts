import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { confirmAthleteImport, previewAthleteImport } from "@/modules/athlete-import/application/athlete-import-service";
import { exportCanonicalAcademyData } from "@/modules/data-rights/application/canonical-academy-return";
import { validateCanonicalAcademyArchive } from "@/modules/data-rights/application/verify-canonical-academy-archive";
import { transferEnrollment } from "@/modules/enrollments/application/enrollment-service";
import {
  addGroupMembershipWithClasses,
  assignOwnerAthleteToFirstGroupWithClasses,
  confirmGroupClassEnrollments,
  createAthleteForGroupWithClasses,
  previewGroupClassEnrollments,
  setGroupClasses,
} from "@/modules/groups/application/group-class-enrollment-service";
import { getGroupFee, setGroupFee } from "@/modules/groups/application/group-fee-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** Runs a candidate file as it is, with its own begin and commit. */
async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
const candidate = () =>
  readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql"), "utf8");

/** The joining day and the months around it are fixed: the tests do not depend on today. */
const JOINED = "2026-11-12";
const NEXT = "2026-12";

describe.skipIf(!disposablePgEnabled)("fee of a gymnast who joins a group, on disposable PostgreSQL", { timeout: 20_000 }, () => {
  let applied = false;
  beforeAll(assertDisposablePostgres);
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    if (applied) await run("alter table zaltyko.groups drop column monthly_price_plan_id");
  });

  const join = (academy: Academy, groupId: string, athleteId: string, overrides: Record<string, unknown> = {}) =>
    addGroupMembershipWithClasses({
      organizationId: academy.organizationId,
      groupId,
      athleteId,
      startsOn: JOINED,
      status: "active",
      idempotencyKey: commandKey(),
      actor: academy.owner,
      ...overrides,
    });
  const choose = (academy: Academy, groupId: string, pricePlanId: string | null, overrides: Record<string, unknown> = {}) =>
    setGroupFee({
      organizationId: academy.organizationId,
      groupId,
      pricePlanId,
      idempotencyKey: commandKey(),
      actor: academy.owner,
      ...overrides,
    });

  /** A gymnast of the site who is in no class and pays nothing. */
  async function newcomer(academy: Academy, name: string) {
    const athleteId = await academy.athlete(name);
    await academy.existingMembership(await academy.group(`Espera ${athleteId}`), athleteId);
    return athleteId;
  }

  /** Lucía and her sister Nora pay plan A (45) in group A. Plan B (60) covers only the class of group B. */
  async function twoGroups(label: string) {
    const academy = await seedAcademy(label);
    const money = fees(academy);
    const [classA, classB] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Martes")];
    const [groupA, groupB] = [await academy.group("Base"), await academy.group("Refuerzo")];
    await academy.link(groupA, classA);
    await academy.link(groupB, classB);
    const [lucia, nora] = [await academy.athlete("Lucía"), await academy.athlete("Nora")];
    const [planA, planB] = [await money.plan("A", 4500, [classA]), await money.plan("B", 6000, [classB])];
    for (const id of [lucia, nora]) {
      await academy.existingMembership(groupA, id);
      await money.pay(await money.enroll(id, classA), planA);
    }
    const payer = await money.family([lucia, nora]);
    return { academy, money, classA, classB, groupA, groupB, lucia, nora, planA, planB, payer };
  }

  it("before the column exists: nobody has a group fee, choosing one answers 503 and who pays keeps hers", async () => {
    const { academy, money, groupB, classB, lucia, planA, planB } = await twoGroups("no column");
    await expect(choose(academy, groupB, planB)).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE", status: 503 });
    expect(await getGroupFee({ organizationId: academy.organizationId, groupId: groupB, actor: academy.owner })).toEqual({
      available: false,
      fee: null,
    });

    const fresh = await join(academy, groupB, await newcomer(academy, "Nueva"));
    expect(fresh.enrollments).toHaveLength(1);
    expect(fresh.fee).toMatchObject({ source: null, reason: "group_without_fee" });
    expect((await join(academy, groupB, lucia)).fee).toMatchObject({ source: "hers", amountCents: 4500 });
    expect(await money.assignments(lucia)).toContainEqual({ classTemplateId: classB, pricePlanId: planA, amountCents: 4500, startsOn: JOINED });
  });

  it("applies the candidate once and refuses to apply it twice", async () => {
    await run(candidate());
    applied = true;
    await expect(run(candidate())).rejects.toThrow(/monthly_price_plan_id absent/);
    const { rows } = await db.execute(sql`select count(*)::int as chosen from zaltyko.groups where monthly_price_plan_id is not null`);
    expect(rows[0]).toEqual({ chosen: 0 });
  });

  describe("importing a list", () => {
    async function importList(academy: Academy, lines: string[]) {
      const input = {
        organizationId: academy.organizationId,
        userId: academy.owner.userId,
        actor: academy.owner,
        fileBytes: new Uint8Array(new TextEncoder().encode(["Nombre;Apellidos;Grupo", ...lines].join("\n"))),
      };
      const { mapping, previewToken } = await previewAthleteImport(input);
      const command = { ...input, mapping, previewToken, idempotencyKey: commandKey(), legalBasisConfirmed: true as const };
      return { command, result: await confirmAthleteImport(command) };
    }

    it("gives the group's fee and leaves the same rows as joining by hand", async () => {
      const academy = await seedAcademy("import fee");
      const money = fees(academy);
      const groupId = await academy.group("Alevín");
      const [now, later] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Enero", { from: addDays(academy.today, 15) })];
      for (const id of [now, later]) await academy.link(groupId, id);
      const planId = await money.plan("Alevín", 4500, [now, later]);
      await choose(academy, groupId, planId);

      const { command, result } = await importList(academy, ["Ana;Importada;Alevín"]);
      const imported = result.created[0]!.athleteId;
      const fee = { source: "group", pricePlanId: planId, amountCents: 4500, currency: "EUR", classesWithoutFee: 0 };
      expect(result.fees).toEqual([{ athleteId: imported, ...fee }]);
      await expect(confirmAthleteImport(command)).resolves.toEqual({ ...result, replayed: true });

      const byHand = await createAthleteForGroupWithClasses({
        organizationId: academy.organizationId,
        groupId,
        givenName: "Ana",
        familyName: "Manual",
        idempotencyKey: commandKey(),
        actor: academy.owner,
      });
      expect(byHand.fee).toMatchObject(fee);
      const manual = byHand.enrollments[0]!.athleteId;

      // Every table an assignment writes, without the ids and keys that differ by nature.
      const trace = async (athleteId: string) =>
        (
          await db.execute(sql`
            select enrollment.class_template_id::text as class, enrollment.price_plan_id::text as current_plan,
              (select jsonb_agg(to_jsonb(a) - array['id', 'enrollment_id', 'created_at', 'updated_at'])
                 from zaltyko.enrollment_price_assignments a where a.enrollment_id = enrollment.id) as assignments,
              (select jsonb_agg((to_jsonb(o) - array['id', 'aggregate_id', 'idempotency_key', 'payload', 'occurred_at', 'available_at', 'created_at', 'updated_at'])
                        || jsonb_build_object('payload', o.payload - array['enrollmentId', 'assignmentId'],
                             'own', o.payload->>'enrollmentId' = enrollment.id::text and o.payload->>'assignmentId' = a.id::text))
                 from zaltyko.outbox_events o join zaltyko.enrollment_price_assignments a on a.enrollment_id = enrollment.id
                 where o.aggregate_id = enrollment.id and o.event_name = 'enrollment.price_assigned') as events,
              (select jsonb_agg((to_jsonb(l) - array['id', 'target_id', 'idempotency_key', 'created_at', 'after'])
                        || jsonb_build_object('after', l.after - 'assignmentId', 'key_length', length(l.idempotency_key),
                             'own', l.after->>'assignmentId' = a.id::text))
                 from zaltyko.audit_log l join zaltyko.enrollment_price_assignments a on a.enrollment_id = enrollment.id
                 where l.target_id = enrollment.id and l.action = 'enrollment.price_assigned') as audit
            from zaltyko.enrollments enrollment where enrollment.athlete_id = ${athleteId}::uuid
            order by enrollment.starts_on
          `)
        ).rows;
      const rows = await trace(imported);
      expect(rows).toEqual(await trace(manual));
      expect(rows).toMatchObject([
        { class: now, current_plan: planId, assignments: [{ unit_amount_cents: 4500, starts_on: academy.today }], events: [{ own: true }], audit: [{ own: true }] },
        // Enrolled from the first day of the class: no plan is in force today.
        { class: later, current_plan: null, assignments: [{ starts_on: addDays(academy.today, 15) }], events: [{ own: true }], audit: [{ own: true }] },
      ]);
    });

    it("takes each group's own fee, only in the classes she got into, and says why there is none", async () => {
      const academy = await seedAcademy("import several");
      const money = fees(academy);
      const [small, monday, tuesday, extra, bare] = [
        await academy.classTemplate("Pequeña", { capacity: 1 }),
        await academy.classTemplate("Lunes"),
        await academy.classTemplate("Martes"),
        await academy.classTemplate("Extra"),
        await academy.classTemplate("Suelta"),
      ];
      const groups: Record<string, string> = {};
      for (const name of ["Alevín", "Infantil", "Incompleto", "Gratis"]) groups[name] = await academy.group(name);
      for (const id of [small, monday]) await academy.link(groups.Alevín!, id);
      await academy.link(groups.Infantil!, tuesday);
      await academy.link(groups.Incompleto!, tuesday);
      await academy.link(groups.Gratis!, bare);
      const [planA, planB, planC] = [
        await money.plan("A", 4500, [small, monday]),
        await money.plan("B", 6000, [tuesday]),
        await money.plan("C", 7000, [tuesday]),
      ];
      await choose(academy, groups.Alevín!, planA);
      await choose(academy, groups.Infantil!, planB);
      await choose(academy, groups.Incompleto!, planC);
      // Linked after the fee was chosen, so the plan no longer covers the whole group.
      await academy.link(groups.Incompleto!, extra);

      const { result } = await importList(academy, [
        "Ana;Uno;Alevín",
        "Bea;Dos;Alevín",
        "Eva;Tres;Infantil",
        "Iris;Cuatro;Incompleto",
        "Olga;Cinco;Gratis",
        "Vera;Seis;",
      ]);

      const [ana, bea, eva, iris, olga, vera] = result.created.map((item) => item.athleteId) as [string, string, string, string, string, string];
      const byAthlete = new Map(result.fees!.map((fee) => [fee.athleteId, fee]));
      expect(byAthlete.size).toBe(5);
      expect(byAthlete.get(iris)).toEqual({ athleteId: iris, source: null, reason: "group_fee_incomplete" });
      expect(byAthlete.get(olga)).toEqual({ athleteId: olga, source: null, reason: "group_without_fee" });
      expect(byAthlete.has(vera)).toBe(false);
      const given = async (athleteId: string) =>
        (await money.assignments(athleteId)).map((item) => [item.classTemplateId, item.pricePlanId, item.amountCents]).sort();
      expect(await given(ana)).toEqual([[small, planA, 4500], [monday, planA, 4500]].sort());
      expect(await given(bea)).toEqual([[monday, planA, 4500]]);
      expect(await given(eva)).toEqual([[tuesday, planB, 6000]]);
      expect(await given(iris)).toEqual([]);
      expect(await given(olga)).toEqual([]);
    });
  });

  it("two groups with different plans: one line, with the amount she already pays", async () => {
    const { academy, money, classA, classB, groupB, lucia, nora, planA, planB, payer } = await twoGroups("two groups");
    await choose(academy, groupB, planB);
    const before = await money.quote(payer.familyId, NEXT);
    expect([before.canIssue, before.totalAmountCents]).toEqual([true, 9000]);

    const joined = await join(academy, groupB, lucia);
    expect(joined.fee).toEqual({ athleteId: lucia, source: "hers", pricePlanId: planA, amountCents: 4500, currency: "EUR", classesWithoutFee: 0 });

    const after = await money.quote(payer.familyId, NEXT);
    expect(after).toMatchObject({ canIssue: true, totalAmountCents: 9000, blockingReasons: [], conflicts: [] });
    const line = after.lines.find((item) => item.athleteId === lucia)!;
    expect(line).toMatchObject({ pricePlanId: planA, amountCents: 4500 });
    expect(line.coveredEnrollments.map((item) => item.classTemplateId).sort()).toEqual([classA, classB].sort());
    // Her sister's line does not change.
    expect(after.lines.find((item) => item.athleteId === nora)).toEqual(before.lines.find((item) => item.athleteId === nora));

    // The invoice keeps both classes, and the retry finds the same quote in it.
    const idempotencyKey = commandKey();
    const command = { quoteHash: after.quoteHash!, idempotencyKey };
    const issued = await money.issue(payer, NEXT, command);
    expect(issued.invoice.totalAmountCents).toBe(9000);
    expect(issued.lines.find((item) => item.athleteId === lucia)!.coveredEnrollments).toHaveLength(2);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    expect(await money.issue(payer, NEXT, command)).toMatchObject({ replayed: true, invoice: { id: issued.invoice.id } });
  });

  it("with the flag off the same family is blocked as before, and one covered in full has the same quote", async () => {
    const { academy, money, groupB, lucia, nora, payer } = await twoGroups("flag off");
    const full = await money.quote(payer.familyId, NEXT);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    expect(await money.quote(payer.familyId, NEXT)).toEqual(full);

    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
    await join(academy, groupB, lucia);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    const blocked = await money.quote(payer.familyId, NEXT);
    expect(blocked.blockingReasons).toEqual(["TARIFF_COVERAGE_INCOMPLETE"]);
    expect(blocked.lines.map((item) => item.athleteId)).toEqual([nora]);
  });

  it("a plan that went up after she joined: her new class takes her old amount", async () => {
    const { academy, money, groupB, lucia, planA, payer } = await twoGroups("price rise");
    await db.execute(sql`update zaltyko.price_plans set amount_cents = 5000 where id = ${planA}::uuid`);
    expect((await join(academy, groupB, lucia)).fee).toMatchObject({ source: "hers", amountCents: 4500 });
    expect((await money.assignments(lucia)).map((item) => item.amountCents)).toEqual([4500, 4500]);
    expect(await money.quote(payer.familyId, NEXT)).toMatchObject({ canIssue: true, totalAmountCents: 9000 });
  });

  it("a plan archived after she joined: she keeps it, and the invoice waits only for the reason it already had", async () => {
    const { academy, money, groupB, lucia, planA, payer } = await twoGroups("archived");
    await db.execute(sql`update zaltyko.price_plans set is_active = false where id = ${planA}::uuid`);
    const before = await money.quote(payer.familyId, NEXT);
    expect(before.blockingReasons).toContain("PRICE_PLAN_NOT_AVAILABLE");

    expect((await join(academy, groupB, lucia)).fee).toMatchObject({ source: "hers", pricePlanId: planA, amountCents: 4500 });
    expect((await money.quote(payer.familyId, NEXT)).blockingReasons).toEqual(before.blockingReasons);
    await db.execute(sql`update zaltyko.price_plans set is_active = true where id = ${planA}::uuid`);
    expect(await money.quote(payer.familyId, NEXT)).toMatchObject({ canIssue: true, totalAmountCents: 9000 });
  });

  it("who pays nothing yet takes the group's fee through every way of joining, and the first month is invoiced", async () => {
    const { academy, money, groupB, classB, planB, payer } = await twoGroups("new girl");
    const chosen = await choose(academy, groupB, planB);
    expect(chosen.fee).toEqual({ pricePlanId: planB, name: "B", amountCents: 6000, currency: "EUR", ready: true, uncoveredClassTemplateIds: [] });
    const group = { source: "group", pricePlanId: planB, amountCents: 6000, currency: "EUR", classesWithoutFee: 0 };

    const small = await newcomer(academy, "Pequeña");
    await money.addToFamily(payer.familyId, small);
    expect((await join(academy, groupB, small)).fee).toEqual({ athleteId: small, ...group });
    expect(await money.quote(payer.familyId, NEXT)).toMatchObject({ canIssue: true, totalAmountCents: 15000 });

    const first = await academy.athlete("Primera"); // no group yet, so her first one starts today
    const assigned = await assignOwnerAthleteToFirstGroupWithClasses({
      organizationId: academy.organizationId,
      userId: academy.owner.userId,
      actor: academy.owner,
      athleteId: first,
      groupId: groupB,
      startsOn: academy.today,
      idempotencyKey: commandKey(),
    });
    expect(assigned.fee).toEqual({ athleteId: first, ...group });

    const created = await createAthleteForGroupWithClasses({
      organizationId: academy.organizationId,
      groupId: groupB,
      givenName: "Irene",
      familyName: "Nueva",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
    expect(created.fee).toEqual({ athleteId: created.result.athleteId, ...group });
    expect(await money.assignments(created.result.athleteId)).toEqual([
      { classTemplateId: classB, pricePlanId: planB, amountCents: 6000, startsOn: academy.today },
    ]);

    // A pending member is not enrolled, so there is no fee to talk about.
    const waiting = await join(academy, groupB, await newcomer(academy, "Pendiente"), { status: "pending" });
    expect([waiting.enrollments, waiting.fee]).toEqual([[], null]);
  });

  it("in doubt it joins her, gives no fee, touches none she has and says why", async () => {
    const academy = await seedAcademy("doubts", 2);
    const [here, there] = [fees(academy), fees(academy, academy.locationIds[1]!)];
    const [one, two, extra] = [await academy.classTemplate("Uno"), await academy.classTemplate("Dos"), await academy.classTemplate("Extra")];
    const away = await academy.classTemplate("Otra sede", { locationId: academy.locationIds[1] });
    const groupId = await academy.group("Refuerzo");
    await academy.link(groupId, extra);
    const [cheap, dear, elsewhere] = [
      await here.plan("Barata", 3000, [one, two]),
      await here.plan("Cara", 5000, [one, two, extra]),
      await there.plan("Fuera", 4000, [away]),
    ];

    const different = await newcomer(academy, "Dos cuotas");
    await here.pay(await here.enroll(different, one), cheap);
    await here.pay(await here.enroll(different, two), dear);
    const changing = await newcomer(academy, "Cambia");
    const enrollment = await here.enroll(changing, one);
    await here.pay(enrollment, cheap);
    await here.pay(enrollment, dear, "2027-01-01");
    const paused = await newcomer(academy, "Pausada");
    await here.pay(await here.enroll(paused, one, { status: "paused" }), cheap);
    const visitor = await newcomer(academy, "Otra sede");
    await there.pay(await there.enroll(visitor, away), elsewhere);
    const nothing = await newcomer(academy, "Sin cuota");

    for (const [athleteId, reason] of [
      [different, "different_fees"],
      [changing, "fee_unclear"],
      [paused, "fee_not_active_here"],
      [visitor, "fee_not_active_here"],
      [nothing, "group_without_fee"],
    ] as const) {
      const before = await here.assignments(athleteId);
      const joined = await join(academy, groupId, athleteId);
      expect(joined.enrollments).toHaveLength(1);
      expect(joined.fee).toEqual({ athleteId, source: null, reason });
      expect(await here.assignments(athleteId)).toEqual(before);
    }

    // A fee that ended before she joins is not a fee: she takes the group's.
    const back = await newcomer(academy, "Vuelve");
    await here.pay(await here.enroll(back, one, { to: "2026-10-31", status: "completed" }), cheap);
    await choose(academy, groupId, dear);
    expect((await join(academy, groupId, back)).fee).toMatchObject({ source: "group", amountCents: 5000 });

    // The group's plan stops being good after it was chosen.
    await academy.link(groupId, two);
    const uncovered = await academy.classTemplate("Sin tarifa");
    await academy.link(groupId, uncovered);
    expect((await join(academy, groupId, await newcomer(academy, "Falta una"))).fee).toMatchObject({ source: null, reason: "group_fee_incomplete" });
    await db.execute(sql`delete from zaltyko.class_template_groups where class_template_id = ${uncovered}::uuid`);
    await db.execute(sql`update zaltyko.price_plans set is_active = false where id = ${dear}::uuid`);
    expect((await join(academy, groupId, await newcomer(academy, "Archivada"))).fee).toMatchObject({ source: null, reason: "group_fee_unavailable" });
  });

  it("a transferred class has a plan and no amount: it is a doubt, never the group's fee", async () => {
    const { academy, money, groupB, lucia, planB } = await twoGroups("transferred");
    await choose(academy, groupB, planB);
    const [{ id: enrollmentId }] = (await academy.enrollments()).filter((item) => item.athleteId === lucia) as [{ id: string }];
    await transferEnrollment({
      organizationId: academy.organizationId,
      enrollmentId,
      expectedVersion: 1,
      targetLocationId: academy.locationIds[0]!,
      targetClassTemplateId: await academy.classTemplate("Miércoles"),
      startsOn: "2026-11-05",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
    // Neither does it depend on the plan having been copied.
    await db.execute(sql`update zaltyko.enrollments set price_plan_id = null where organization_id = ${academy.organizationId}::uuid and source = 'transfer'`);
    const before = await money.assignments(lucia);
    expect((await join(academy, groupB, lucia)).fee).toEqual({ athleteId: lucia, source: null, reason: "fee_unclear" });
    expect(await money.assignments(lucia)).toEqual(before);
  });

  it("says how many of her classes still have no fee, because they hold back the invoice", async () => {
    const { academy, money, classA, groupB, planB } = await twoGroups("still without fee");
    await choose(academy, groupB, planB);
    const athleteId = await newcomer(academy, "A medias");
    await money.enroll(athleteId, classA);
    const payer = await money.family([athleteId]);
    expect((await join(academy, groupB, athleteId)).fee).toMatchObject({ source: "group", classesWithoutFee: 1 });
    expect((await money.quote(payer.familyId, NEXT)).blockingReasons).toContain("PRICE_ASSIGNMENT_REQUIRED");
  });

  it("a fee that starts later than the class starts on its own day", async () => {
    const { academy, money, classA, classB, groupB, planA } = await twoGroups("future fee");
    const athleteId = await newcomer(academy, "Paga en diciembre");
    await money.pay(await money.enroll(athleteId, classA, { from: "2026-11-02" }), planA, "2026-12-01");
    const payer = await money.family([athleteId]);
    expect((await join(academy, groupB, athleteId)).fee).toMatchObject({ source: "hers" });
    expect(await money.assignments(athleteId)).toContainEqual({ classTemplateId: classB, pricePlanId: planA, amountCents: 4500, startsOn: "2026-12-01" });
    expect(await money.quote(payer.familyId, NEXT)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
  });

  it("when the class her plan covers ends, the invoice waits for the director", async () => {
    const { academy, money, classA, groupB, lucia, payer } = await twoGroups("leaves the first");
    await join(academy, groupB, lucia);
    await db.execute(sql`
      update zaltyko.enrollments set status = 'completed', ends_on = '2026-11-30'
      where organization_id = ${academy.organizationId}::uuid and athlete_id = ${lucia}::uuid and class_template_id = ${classA}::uuid
    `);
    expect((await money.quote(payer.familyId, NEXT)).blockingReasons).toEqual(["TARIFF_COVERAGE_INCOMPLETE"]);
  });

  it("never counts a class as covered when the amounts are not the same", async () => {
    const { money, classB, lucia, planA, payer } = await twoGroups("other amount");
    const enrollment = await money.enroll(lucia, classB);
    await db.execute(sql`update zaltyko.price_plans set amount_cents = 5000 where id = ${planA}::uuid`);
    await money.pay(enrollment, planA);
    const quoted = await money.quote(payer.familyId, NEXT);
    expect(quoted.canIssue).toBe(false);
    expect(quoted.lines.map((item) => item.athleteId)).not.toContain(lucia);
  });

  it("repeats the first fee for the same key, also at once and after the prices change", async () => {
    const { academy, money, groupB, planB } = await twoGroups("replay");
    await choose(academy, groupB, planB);
    const athleteId = await newcomer(academy, "Vera");
    const idempotencyKey = commandKey();
    const [one, two] = await Promise.all([
      join(academy, groupB, athleteId, { idempotencyKey }),
      join(academy, groupB, athleteId, { idempotencyKey }),
    ]);
    expect(two.fee).toEqual(one.fee);
    expect(two.enrollments).toEqual(one.enrollments);

    await db.execute(sql`update zaltyko.price_plans set amount_cents = 9900 where id = ${planB}::uuid`);
    await choose(academy, groupB, null);
    const before = await academy.counts();
    expect((await join(academy, groupB, athleteId, { idempotencyKey })).fee).toEqual(one.fee);
    expect(await academy.counts()).toEqual(before);
    expect(await money.assignments(athleteId)).toHaveLength(1);
  });

  it("two simultaneous joins to two groups give her one fee, never two", async () => {
    const { academy, money, groupA, groupB, planA, planB } = await twoGroups("race");
    await choose(academy, groupA, planA);
    await choose(academy, groupB, planB);
    for (let round = 0; round < 5; round += 1) {
      const athleteId = await newcomer(academy, `Carrera ${round}`);
      const results = await Promise.all([join(academy, groupA, athleteId), join(academy, groupB, athleteId)]);
      expect(results.map((item) => item.fee?.source).sort()).toEqual(["group", "hers"]);
      const given = await money.assignments(athleteId);
      expect(given).toHaveLength(2);
      expect(new Set(given.map((item) => `${item.pricePlanId}:${item.amountCents}`)).size).toBe(1);
    }
  });

  it("leaves the audit and outbox records of any other assignment", async () => {
    const { academy, groupB, lucia, planA } = await twoGroups("records");
    const { enrollments } = await join(academy, groupB, lucia);
    const { rows } = await db.execute(sql`
      select 'audit' as kind, after as detail, actor_user_id::text as actor from zaltyko.audit_log
      where organization_id = ${academy.organizationId}::uuid and action = 'enrollment.price_assigned' and target_id = ${enrollments[0]!.enrollmentId}::uuid
      union all
      select 'outbox', payload, null from zaltyko.outbox_events
      where organization_id = ${academy.organizationId}::uuid and event_name = 'enrollment.price_assigned' and aggregate_id = ${enrollments[0]!.enrollmentId}::uuid
      order by 1
    `);
    expect(rows).toEqual([
      { kind: "audit", actor: academy.owner.userId, detail: expect.objectContaining({ pricePlanId: planA, unitAmountCents: 4500, startsOn: JOINED, copiedFromAssignmentId: expect.any(String) }) },
      { kind: "outbox", actor: null, detail: expect.objectContaining({ pricePlanId: planA, unitAmountCents: 4500 }) },
    ]);
  });

  it("the proposal says the fee before saving and the confirmation gives exactly that one", async () => {
    const { academy, money, classB, groupB, lucia, planA, planB, payer } = await twoGroups("proposal");
    const small = await newcomer(academy, "Pequeña");
    await money.addToFamily(payer.familyId, small);
    for (const id of [lucia, small]) await academy.existingMembership(groupB, id);
    const base = { organizationId: academy.organizationId, groupId: groupB, actor: academy.owner };
    const byAthlete = <T extends { athleteId: string }>(items: T[], id: string) => items.find((item) => item.athleteId === id);

    // The sisters' fees were dated for later once, so their enrollments never got the pointer to the plan.
    await db.execute(sql`update zaltyko.enrollments set price_plan_id = null where organization_id = ${academy.organizationId}::uuid`);
    // Without a group fee, only the one who would be left without a fee needs the director.
    const asking = await previewGroupClassEnrollments(base);
    expect(byAthlete(asking.fees, small)).toEqual({ athleteId: small, source: null, reason: "group_without_fee" });
    expect(asking.enrollments.map((item) => [item.athleteId, item.needsFee]).sort()).toEqual([[lucia, false], [small, true]].sort());

    await choose(academy, groupB, planB);
    const before = await academy.counts();
    const preview = await previewGroupClassEnrollments(base);
    expect(await academy.counts()).toEqual(before);
    expect(byAthlete(preview.fees, lucia)).toMatchObject({ source: "hers", pricePlanId: planA, amountCents: 4500 });
    expect(byAthlete(preview.fees, small)).toMatchObject({ source: "group", pricePlanId: planB, amountCents: 6000 });
    expect(preview.enrollments.every((item) => !item.needsFee)).toBe(true);

    const confirmation = {
      ...base,
      enrollments: [lucia, small].map((athleteId) => ({ athleteId, classTemplateId: classB })),
      idempotencyKey: commandKey(),
    };
    const confirmed = await confirmGroupClassEnrollments(confirmation);
    const sorted = (items: typeof preview.fees) => [...items].sort((left, right) => left.athleteId.localeCompare(right.athleteId));
    expect(sorted(confirmed.fees)).toEqual(sorted(preview.fees));
    expect(await confirmGroupClassEnrollments(confirmation)).toEqual({ ...confirmed, replayed: true });
    expect((await money.assignments(small)).map((item) => item.amountCents)).toEqual([6000]);
  });

  it("accepts for a group only an active monthly plan of the academy that covers its classes", async () => {
    const { academy, money, classA, classB, groupB, planA, planB } = await twoGroups("choose");
    const weekly = randomUUID();
    await db.execute(sql`
      insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence)
      values (${weekly}::uuid, ${academy.organizationId}::uuid, 'Suelta', 900, 'EUR', 'one_time')
    `);
    const archived = await money.plan("Vieja", 4000, [classA]);
    await db.execute(sql`update zaltyko.price_plans set is_active = false where id = ${archived}::uuid`);
    const before = await academy.counts();
    for (const id of [weekly, archived, randomUUID()]) {
      await expect(choose(academy, groupB, id)).rejects.toMatchObject({ code: "PRICE_PLAN_NOT_AVAILABLE", status: 422 });
    }
    await expect(choose(academy, groupB, planA)).rejects.toMatchObject({ code: "INVALID_RELATION", status: 422 });
    expect(await academy.counts()).toEqual(before);
    const read = () => getGroupFee({ organizationId: academy.organizationId, groupId: groupB, actor: academy.owner });
    expect(await read()).toEqual({ available: true, fee: null });

    const idempotencyKey = commandKey();
    await choose(academy, groupB, planB, { idempotencyKey });
    await choose(academy, groupB, planB, { idempotencyKey });
    await expect(choose(academy, groupB, null, { idempotencyKey })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(await academy.counts()).toEqual({ ...before, events: before.events! + 1, audit: before.audit! + 1 });
    // The same key in another command of the academy is not a clash.
    const shared = commandKey();
    await setGroupClasses({ organizationId: academy.organizationId, groupId: groupB, actor: academy.owner, classTemplateIds: [classB], idempotencyKey: shared });
    await choose(academy, groupB, planB, { idempotencyKey: shared });
    await academy.link(groupB, classA);
    expect((await read()).fee).toMatchObject({ pricePlanId: planB, ready: false, uncoveredClassTemplateIds: [classA] });
  });

  it("never crosses academies, sites or roles", async () => {
    const [mine, other] = [await twoGroups("mine"), await twoGroups("other")];
    const { academy, groupB, planB } = mine;
    const before = [await academy.counts(), await other.academy.counts()];
    await expect(choose(academy, groupB, other.planB)).rejects.toMatchObject({ code: "PRICE_PLAN_NOT_AVAILABLE" });
    await expect(choose(academy, other.groupB, planB)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(choose(academy, groupB, planB, { actor: other.academy.owner })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const [coach, manager] = [await academy.member("coach"), await academy.member("manager", academy.locationIds[0])];
    const read = { organizationId: academy.organizationId, groupId: groupB };
    for (const actor of [coach, other.academy.owner]) {
      await expect(getGroupFee({ ...read, actor })).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(previewGroupClassEnrollments({ ...read, actor })).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(join(academy, groupB, mine.lucia, { actor })).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    // A manager already sees and assigns plans, but does not decide what a group costs.
    await expect(choose(academy, groupB, planB, { actor: manager })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await getGroupFee({ ...read, actor: manager })).available).toBe(true);
    expect([await academy.counts(), await other.academy.counts()]).toEqual(before);

    const failure = (await db
      .execute(sql`update zaltyko.groups set monthly_price_plan_id = ${other.planB}::uuid where id = ${groupB}::uuid`)
      .catch((error: unknown) => error)) as { code?: string; cause?: { code?: string } };
    expect(failure.cause?.code ?? failure.code).toBe("23503");
  });

  it("the export takes the column, and the archive with it verifies", async () => {
    const { academy, groupA, groupB, planB } = await twoGroups("export");
    await choose(academy, groupB, planB);
    const { body } = await exportCanonicalAcademyData({ userId: academy.owner.userId, organizationId: academy.organizationId });
    const groups = JSON.parse(body).data.groups as Array<{ id: string; monthly_price_plan_id: string | null }>;
    expect(new Map(groups.map((item) => [item.id, item.monthly_price_plan_id]))).toEqual(new Map([[groupA, null], [groupB, planB]]));
    expect(() => validateCanonicalAcademyArchive({ body, organizationId: academy.organizationId })).not.toThrow();
  });
});
