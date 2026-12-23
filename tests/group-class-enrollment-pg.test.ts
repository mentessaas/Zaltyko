import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";
import { assignEnrollmentPrice } from "@/modules/enrollments/application/enrollment-price-service";
import { loadOwnerSessionAttendanceRoster } from "@/modules/attendance/application/owner-session-attendance";
import {
  addGroupMembershipWithClasses,
  assignOwnerAthleteToFirstGroupWithClasses,
  confirmGroupClassEnrollments,
  createAthleteForGroupWithClasses,
  getGroupClasses,
  previewGroupClassEnrollments,
  setGroupClasses,
} from "@/modules/groups/application/group-class-enrollment-service";
import { recoverCreatedAthleteForGroup } from "@/modules/groups/application/group-membership-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

/**
 * Group and class united, on a disposable PostgreSQL: capacity, replay,
 * concurrency, plan limit, sites and isolation between academies.
 */
describe.skipIf(!disposablePgEnabled)("group and class united on disposable PostgreSQL", { timeout: 20_000 }, () => {
  beforeAll(assertDisposablePostgres);
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());

  async function firstGroup(academy: Awaited<ReturnType<typeof seedAcademy>>, athleteId: string, groupId: string, key = commandKey()) {
    return assignOwnerAthleteToFirstGroupWithClasses({
      organizationId: academy.organizationId,
      userId: academy.owner.userId,
      actor: academy.owner,
      athleteId,
      groupId,
      startsOn: academy.today,
      idempotencyKey: key,
    });
  }

  it("puts a gymnast with no group in the attendance list in one step", async () => {
    const academy = await seedAcademy("first group");
    const groupId = await academy.group("Alevín");
    const monday = await academy.classTemplate("Lunes");
    const future = await academy.classTemplate("Enero", { from: addDays(academy.today, 20) });
    await academy.link(groupId, monday);
    await academy.link(groupId, future);
    await academy.link(groupId, await academy.classTemplate("Terminada", { to: addDays(academy.today, -1) }));
    await academy.link(groupId, await academy.classTemplate("Borrador", { status: "draft" }));
    await academy.classTemplate("Sin unir");
    const athleteId = await academy.athlete("Lucía");

    const joined = await firstGroup(academy, athleteId, groupId);

    expect(joined.enrollments).toHaveLength(2);
    expect(await academy.enrollments()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ athleteId, classTemplateId: monday, status: "active", startsOn: academy.today, source: "owner", pricePlanId: null }),
        expect.objectContaining({ athleteId, classTemplateId: future, startsOn: addDays(academy.today, 20) }),
      ])
    );

    const session = (
      await db.execute(sql`
        insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${monday}::uuid, 'scheduled', now(), now() + interval '1 hour')
        returning id::text, starts_at
      `)
    ).rows[0] as { id: string; starts_at: string | Date };
    const scope = { organizationId: academy.organizationId, locationId: academy.locationIds[0]!, sessionId: session.id };
    const roster = await loadOwnerSessionAttendanceRoster(scope, {
      ...scope,
      session: {
        locationId: scope.locationId,
        classTemplateId: monday,
        startsAt: new Date(session.starts_at),
        timezone: "Europe/Madrid",
      },
    });
    expect(roster.map((item) => item.athleteName)).toEqual(["Lucía Prueba"]);
  });

  it("writes nothing at all when one of the classes is full, and names it", async () => {
    const academy = await seedAcademy("full class");
    const groupId = await academy.group("Infantil");
    await academy.link(groupId, await academy.classTemplate("A con sitio"));
    await academy.link(groupId, await academy.classTemplate("B completa", { capacity: 1 }));
    await firstGroup(academy, await academy.athlete("Primera"), groupId);
    const second = await academy.athlete("Segunda");
    const before = await academy.counts();

    await expect(firstGroup(academy, second, groupId)).rejects.toMatchObject({
      code: "CAPACITY_FULL",
      status: 409,
      message: expect.stringContaining("B completa"),
    });
    expect(await academy.counts()).toEqual(before);
  });

  it("gives the last place to exactly one of several simultaneous joins", async () => {
    const academy = await seedAcademy("race");
    const groupId = await academy.group("Carrera");
    await academy.link(groupId, await academy.classTemplate("Dos plazas", { capacity: 2 }));
    const athletes = await Promise.all(["Uno", "Dos", "Tres", "Cuatro", "Cinco"].map((name) => academy.athlete(name)));

    const results = await Promise.allSettled(athletes.map((athleteId) => firstGroup(academy, athleteId, groupId)));

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(2);
    for (const item of results) {
      if (item.status === "rejected") expect(item.reason).toMatchObject({ code: "CAPACITY_FULL" });
    }
    expect(await academy.counts()).toMatchObject({ memberships: 2, enrollments: 2 });
  });

  it("repeats the first result for the same key, even at once and after the links change", async () => {
    const academy = await seedAcademy("replay");
    const groupId = await academy.group("Repetición");
    await academy.link(groupId, await academy.classTemplate("Original"));
    const athleteId = await academy.athlete("Vera");
    const key = commandKey();

    const [first, second] = await Promise.all([
      firstGroup(academy, athleteId, groupId, key),
      firstGroup(academy, athleteId, groupId, key),
    ]);
    expect(second.enrollments).toEqual(first.enrollments);
    expect(second.result.membershipId).toBe(first.result.membershipId);

    await academy.link(groupId, await academy.classTemplate("Añadida después"));
    const before = await academy.counts();
    const third = await firstGroup(academy, athleteId, groupId, key);
    expect(third.enrollments).toEqual(first.enrollments);
    expect(await academy.counts()).toEqual(before);

    const other = await academy.athlete("Otra");
    await expect(firstGroup(academy, other, groupId, key)).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(await academy.counts()).toEqual({ ...before, athletes: before.athletes! + 1 });
  });

  it("does not enroll on a retry of a join made with the flag off", async () => {
    const academy = await seedAcademy("flag");
    const groupId = await academy.group("Interruptor");
    await academy.link(groupId, await academy.classTemplate("Clase"));
    const athleteId = await academy.athlete("Alba");
    const key = commandKey();
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    await expect(firstGroup(academy, athleteId, groupId, key)).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE", status: 503 });
    expect(await academy.counts()).toMatchObject({ memberships: 0, enrollments: 0 });

    const { assignOwnerAthleteToFirstGroup } = await import("@/modules/athletes/application/owner-athlete-intake");
    await assignOwnerAthleteToFirstGroup({
      organizationId: academy.organizationId,
      userId: academy.owner.userId,
      actor: academy.owner,
      athleteId,
      groupId,
      startsOn: academy.today,
      idempotencyKey: key,
    });
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
    expect((await firstGroup(academy, athleteId, groupId, key)).enrollments).toEqual([]);
    expect(await academy.counts()).toMatchObject({ memberships: 1, enrollments: 0 });
  });

  it("joins a second group without repeating a class she is already in, and skips pending members", async () => {
    const academy = await seedAcademy("second group");
    const [first, second] = [await academy.group("Base"), await academy.group("Refuerzo")];
    const shared = await academy.classTemplate("Compartida");
    const extra = await academy.classTemplate("Extra");
    await academy.link(first, shared);
    await academy.link(second, shared);
    await academy.link(second, extra);
    const athleteId = await academy.athlete("Nora");
    await firstGroup(academy, athleteId, first);

    const base = { organizationId: academy.organizationId, groupId: second, startsOn: academy.today, actor: academy.owner };
    const joined = await addGroupMembershipWithClasses({ ...base, athleteId, status: "active", idempotencyKey: commandKey() });
    expect(joined.enrollments.map((item) => item.classTemplateId)).toEqual([extra]);

    const waiting = await academy.athlete("Pendiente");
    await firstGroup(academy, waiting, first);
    const pending = await addGroupMembershipWithClasses({ ...base, athleteId: waiting, status: "pending", idempotencyKey: commandKey() });
    expect(pending.result.status).toBe("pending");
    expect(pending.enrollments).toEqual([]);
  });

  it("creates a new gymnast already enrolled and keeps her receipt readable", async () => {
    const academy = await seedAcademy("new athlete");
    const groupId = await academy.group("Altas");
    const full = await academy.group("Altas sin sitio");
    await academy.link(groupId, await academy.classTemplate("Clase"));
    await academy.link(full, await academy.classTemplate("Una plaza", { capacity: 1 }));
    const command = {
      organizationId: academy.organizationId,
      groupId,
      givenName: "Irene",
      familyName: "Nueva",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    };

    const created = await createAthleteForGroupWithClasses(command);
    expect(created.enrollments).toHaveLength(1);
    await expect(
      recoverCreatedAthleteForGroup({
        organizationId: academy.organizationId,
        groupId,
        idempotencyKey: command.idempotencyKey,
        actor: academy.owner,
      })
    ).resolves.toMatchObject({ id: created.result.id });

    await createAthleteForGroupWithClasses({ ...command, groupId: full, givenName: "Cabe", idempotencyKey: commandKey() });
    const before = await academy.counts();
    await expect(
      createAthleteForGroupWithClasses({ ...command, groupId: full, givenName: "No cabe", idempotencyKey: commandKey() })
    ).rejects.toMatchObject({ code: "CAPACITY_FULL" });
    expect(await academy.counts()).toEqual(before);
  });

  it("links only active classes of the group's own site and enrolls nobody by linking", async () => {
    const academy = await seedAcademy("links", 2);
    const groupId = await academy.group("Unir");
    const here = await academy.classTemplate("Aquí");
    const there = await academy.classTemplate("Otra sede", { locationId: academy.locationIds[1] });
    const draft = await academy.classTemplate("Borrador", { status: "draft" });
    await academy.existingMembership(groupId, await academy.athlete("Antigua"));
    const base = { organizationId: academy.organizationId, groupId, actor: academy.owner };

    for (const id of [there, draft]) {
      await expect(
        setGroupClasses({ ...base, classTemplateIds: [here, id], idempotencyKey: commandKey() })
      ).rejects.toMatchObject({ code: "INVALID_RELATION" });
    }
    expect(await academy.counts()).toMatchObject({ links: 0, events: 0 });

    const key = commandKey();
    const linked = await setGroupClasses({ ...base, classTemplateIds: [here, here], idempotencyKey: key });
    expect(linked).toEqual([expect.objectContaining({ classTemplateId: here, linked: true, capacity: 12, occupied: 0 })]);
    await setGroupClasses({ ...base, classTemplateIds: [here], idempotencyKey: key });
    await expect(setGroupClasses({ ...base, classTemplateIds: [], idempotencyKey: key })).rejects.toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
    });
    expect(await academy.counts()).toMatchObject({ links: 1, events: 1, audit: 1, enrollments: 0 });

    await academy.link(groupId, draft);
    await setGroupClasses({ ...base, classTemplateIds: [], idempotencyKey: commandKey() });
    expect(await getGroupClasses(base)).toEqual([expect.objectContaining({ classTemplateId: here, linked: false })]);
    expect((await academy.counts()).links).toBe(1); // the draft link is not visible here, so it stays
  });

  it("proposes the gymnasts already in the group and enrolls only the confirmed ones, from today", async () => {
    const academy = await seedAcademy("proposal");
    const groupId = await academy.group("Histórico");
    const classId = await academy.classTemplate("Martes", { capacity: 2 });
    await academy.link(groupId, classId);
    const [ana, bea, eva] = [await academy.athlete("Ana"), await academy.athlete("Bea"), await academy.athlete("Eva")];
    for (const id of [ana, bea, eva]) await academy.existingMembership(groupId, id);
    await academy.existingMembership(groupId, await academy.athlete("Pausada"), "2026-09-01", "paused");
    const base = { organizationId: academy.organizationId, groupId, actor: academy.owner };
    await academy.pricedEnrollment(bea, await academy.classTemplate("Con cuota"));
    const before = await academy.counts();

    const preview = await previewGroupClassEnrollments(base);
    expect(preview.enrollments.map((item) => [item.athleteId, item.startsOn, item.needsFee])).toEqual([
      [ana, academy.today, false],
      [bea, academy.today, true],
      [eva, academy.today, false],
    ]);
    expect(preview.classes).toEqual([
      { classTemplateId: classId, name: "Martes", capacity: 2, occupied: 0, proposed: 3, fits: false },
    ]);
    expect(await academy.counts()).toEqual(before);

    const pair = (athleteId: string) => ({ athleteId, classTemplateId: classId });
    await expect(
      confirmGroupClassEnrollments({ ...base, enrollments: [ana, bea, eva].map(pair), idempotencyKey: commandKey() })
    ).rejects.toMatchObject({ code: "CAPACITY_FULL" });
    expect(await academy.counts()).toEqual(before);

    const key = commandKey();
    const [one, two] = await Promise.all([
      confirmGroupClassEnrollments({ ...base, enrollments: [ana, bea].map(pair), idempotencyKey: key }),
      confirmGroupClassEnrollments({ ...base, enrollments: [bea, ana].map(pair), idempotencyKey: key }),
    ]);
    expect([one.replayed, two.replayed].sort()).toEqual([false, true]);
    expect(one.enrollments).toEqual(two.enrollments);
    const created = (await academy.enrollments()).filter((item) => item.classTemplateId === classId);
    expect(created.map((item) => [item.athleteId, item.startsOn]).sort()).toEqual(
      [[ana, academy.today], [bea, academy.today]].sort()
    );
    expect((await previewGroupClassEnrollments(base)).enrollments.map((item) => item.athleteId)).toEqual([eva]);

    // Already enrolled: the proposal the director saw is no longer true.
    await expect(
      confirmGroupClassEnrollments({ ...base, enrollments: [pair(ana)], idempotencyKey: commandKey() })
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("what a new class does to the family's monthly invoice, with and without a fee", async () => {
    const academy = await seedAcademy("fees");
    const org = sql`${academy.organizationId}::uuid`;
    const site = academy.locationIds[0]!;
    const [first, second] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Martes")];
    const groupId = await academy.group("Refuerzo");
    await academy.link(groupId, second);
    const base = await academy.group("Base");
    const [lucia, nora] = [await academy.athlete("Lucía"), await academy.athlete("Nora")];
    await academy.existingMembership(base, lucia);

    // A family with a payer and both sisters paying the same plan since September.
    const [familyId, personId, guardianId] = [randomUUID(), randomUUID(), randomUUID()];
    await db.execute(sql`insert into zaltyko.families (id, organization_id) values (${familyId}::uuid, ${org})`);
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${personId}::uuid, ${org}, 'Marta', 'Paga')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardianId}::uuid, ${org}, ${personId}::uuid)`);
    await db.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship) values (${org}, ${familyId}::uuid, ${guardianId}::uuid, 'parent')`);
    await db.execute(sql`insert into zaltyko.family_payers (organization_id, family_id, guardian_id, is_primary, starts_on) values (${org}, ${familyId}::uuid, ${guardianId}::uuid, true, '2026-09-01')`);
    const plan = async (name: string, cents: number, classes: string[]) => {
      const id = randomUUID();
      await db.execute(sql`insert into zaltyko.price_plans (id, organization_id, name, amount_cents, currency, cadence) values (${id}::uuid, ${org}, ${name}, ${cents}, 'EUR', 'monthly')`);
      for (const classId of classes) {
        await db.execute(sql`insert into zaltyko.price_plan_class_template_coverage (organization_id, location_id, price_plan_id, class_template_id, starts_on) values (${org}, ${site}::uuid, ${id}::uuid, ${classId}::uuid, '2026-09-01')`);
      }
      return id;
    };
    const both = await plan("Mensual", 4500, [first, second]);
    const dearer = await plan("Refuerzo", 6000, [second]);
    const pay = (enrollmentId: string, pricePlanId: string, startsOn: string) =>
      assignEnrollmentPrice({ organizationId: academy.organizationId, locationId: site, enrollmentId, pricePlanId, startsOn, actor: academy.owner, idempotencyKey: commandKey() });
    for (const athleteId of [lucia, nora]) {
      await db.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on) values (${org}, ${familyId}::uuid, ${athleteId}::uuid, 'parent', '2026-09-01')`);
      const enrollment = await db.execute(sql`
        insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
        values (${org}, ${site}::uuid, ${athleteId}::uuid, ${first}::uuid, 'active', '2026-09-01', 'owner') returning id::text as id`);
      await pay(String(enrollment.rows[0]!.id), both, "2026-09-01");
      // A fee already set for later is a doubt, so joining gives none and the director sets it by hand (ADR-0033).
      if (athleteId === lucia) await pay(String(enrollment.rows[0]!.id), both, "2099-01-01");
    }

    const month = academy.today.slice(0, 7);
    const next = addDays(`${month}-28`, 7).slice(0, 7);
    const quote = async (servicePeriod: string) => {
      const options = await getMonthlyInvoiceOptions({ actor: academy.owner, organizationId: academy.organizationId, locationId: site, servicePeriod });
      const family = options.families.find((item) => item.familyId === familyId)!;
      return { canIssue: family.canIssue, total: family.totalAmountCents, reasons: [...family.blockingReasons].sort() };
    };
    const clean = { canIssue: true, total: 9000, reasons: [] };
    expect([await quote(month), await quote(next)]).toEqual([clean, clean]);

    // The proposal warns also when it is a sister who pays.
    const unpaid = await academy.athlete("Pequeña");
    await db.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on) values (${org}, ${familyId}::uuid, ${unpaid}::uuid, 'parent', '2026-09-01')`);
    await academy.existingMembership(groupId, unpaid);
    const proposal = await previewGroupClassEnrollments({ organizationId: academy.organizationId, groupId, actor: academy.owner });
    expect(proposal.enrollments).toEqual([expect.objectContaining({ athleteId: unpaid, needsFee: true })]);

    const { enrollments } = await addGroupMembershipWithClasses({
      organizationId: academy.organizationId,
      groupId,
      athleteId: lucia,
      startsOn: academy.today,
      status: "active",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
    const blocked = await quote(next);
    expect(blocked.canIssue).toBe(false);
    expect(blocked.reasons).toContain("PRICE_ASSIGNMENT_REQUIRED");
    // Never a wrong amount: only the sister with no change keeps her line.
    expect(blocked.total).toBe(4500);

    // With the plan she already has, next month costs the same as before.
    await pay(enrollments[0]!.enrollmentId, both, academy.today);
    expect(await quote(next)).toEqual(clean);
    // The month she joins stays blocked: there is no part-month invoice.
    if (!academy.today.endsWith("-01")) expect((await quote(month)).reasons).toContain("ENROLLMENT_PERIOD_INCOMPLETE");

    // With the group's own dearer plan, the two plans collide.
    await pay(enrollments[0]!.enrollmentId, dearer, `${next}-01`);
    expect((await quote(next)).reasons).toContain("ATHLETE_TARIFF_CONFLICT");
  });

  it("refuses to enroll in a read-only academy over its plan limit", async () => {
    const academy = await seedAcademy("plan limit");
    const groupId = await academy.group("Límite");
    const classId = await academy.classTemplate("Clase", { capacity: 100 });
    const athletes: string[] = [];
    for (let index = 0; index < 31; index += 1) athletes.push(await academy.athlete(`N${index}`));
    await academy.existingMembership(groupId, athletes[0]!);
    await academy.link(groupId, classId);
    const before = await academy.counts();

    await expect(firstGroup(academy, athletes[1]!, groupId)).rejects.toMatchObject({ code: "PLAN_OVER_CAPACITY" });
    await expect(
      confirmGroupClassEnrollments({
        organizationId: academy.organizationId,
        groupId,
        actor: academy.owner,
        enrollments: [{ athleteId: athletes[0]!, classTemplateId: classId }],
        idempotencyKey: commandKey(),
      })
    ).rejects.toMatchObject({ code: "PLAN_OVER_CAPACITY" });
    expect(await academy.counts()).toEqual(before);
  });

  it("never crosses academies, sites or roles", async () => {
    const [mine, other] = [await seedAcademy("mine", 2), await seedAcademy("other")];
    const groupId = await mine.group("Mío");
    const classId = await mine.classTemplate("Mía");
    await mine.link(groupId, classId);
    const athleteId = await mine.athlete("Mía");
    await mine.existingMembership(groupId, athleteId);
    const foreignClass = await other.classTemplate("Ajena");
    const foreignAthlete = await other.athlete("Ajena");
    const base = { organizationId: mine.organizationId, groupId };
    const before = [await mine.counts(), await other.counts()];

    await expect(
      setGroupClasses({ ...base, actor: mine.owner, classTemplateIds: [foreignClass], idempotencyKey: commandKey() })
    ).rejects.toMatchObject({ code: "INVALID_RELATION" });
    await expect(
      confirmGroupClassEnrollments({
        ...base,
        actor: mine.owner,
        enrollments: [{ athleteId: foreignAthlete, classTemplateId: classId }],
        idempotencyKey: commandKey(),
      })
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(firstGroup(mine, foreignAthlete, groupId)).rejects.toMatchObject({ code: "NOT_FOUND" });

    const elsewhere = await mine.member("manager", mine.locationIds[1]);
    const coach = await mine.member("coach");
    for (const [actor, code] of [
      [other.owner, "FORBIDDEN"],
      [coach, "FORBIDDEN"],
      [elsewhere, "LOCATION_SCOPE_DENIED"],
    ] as const) {
      await expect(getGroupClasses({ ...base, actor })).rejects.toMatchObject({ code });
      await expect(previewGroupClassEnrollments({ ...base, actor })).rejects.toMatchObject({ code });
      await expect(
        setGroupClasses({ ...base, actor, classTemplateIds: [], idempotencyKey: commandKey() })
      ).rejects.toMatchObject({ code });
      await expect(
        confirmGroupClassEnrollments({
          ...base,
          actor,
          enrollments: [{ athleteId, classTemplateId: classId }],
          idempotencyKey: commandKey(),
        })
      ).rejects.toMatchObject({ code });
    }
    expect([await mine.counts(), await other.counts()]).toEqual(before);

    // The foreign keys carry the academy: the database refuses a mixed link too.
    const failure = (await db
      .execute(sql`
        insert into zaltyko.class_template_groups (organization_id, group_id, class_template_id)
        values (${mine.organizationId}::uuid, ${groupId}::uuid, ${foreignClass}::uuid)
      `)
      .catch((error: unknown) => error)) as { code?: string; cause?: { code?: string } };
    expect(failure.cause?.code ?? failure.code).toBe("23503");
  });
});
