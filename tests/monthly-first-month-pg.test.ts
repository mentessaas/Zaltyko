import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { issueInvoice } from "@/modules/billing/application/ledger-service";
import { transferEnrollment, transitionEnrollment } from "@/modules/enrollments/application/enrollment-service";
import { addGroupMembershipWithClasses } from "@/modules/groups/application/group-class-enrollment-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { commandKey, seedAcademy } from "./helpers/group-class-fixture";

/** Fixed months: the tests do not depend on today. */
const MONTH = "2026-11";
const JOINED = "2026-11-12";
const NEXT = "2026-12";

/** The month a gymnast joins a class (ADR-0034), on a disposable PostgreSQL. */
describe.skipIf(!disposablePgEnabled)("monthly invoice in the month she joins, on disposable PostgreSQL", { timeout: 30_000 }, () => {
  beforeAll(assertDisposablePostgres);
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());

  /** Lucía and Nora are sisters and each pays 45 for the Monday class. The plan also covers Tuesday. */
  async function sisters(label: string) {
    const academy = await seedAcademy(label, 2);
    const money = fees(academy);
    const [monday, tuesday] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Martes")];
    const plan = await money.plan("Mensual", 4500, [monday, tuesday]);
    const [lucia, nora] = [await academy.athlete("Lucía"), await academy.athlete("Nora")];
    const enrollment = await money.enroll(lucia, monday);
    await money.pay(enrollment, plan);
    await money.pay(await money.enroll(nora, monday), plan);
    return { academy, money, monday, tuesday, plan, lucia, nora, enrollment, payer: await money.family([lucia, nora]) };
  }
  const clean = { canIssue: true, totalAmountCents: 9000, blockingReasons: [], conflicts: [] };
  const listed = (quote: { countingFromNextMonth?: Array<{ enrollmentId: string }> }) =>
    (quote.countingFromNextMonth ?? []).map((item) => item.enrollmentId);

  it("the family gets its usual invoice, and the new class is listed and counts from the next month", async () => {
    const { academy, money, tuesday, plan, lucia, payer } = await sisters("usual");
    const usual = await money.quote(payer.familyId, MONTH);
    const groupId = await academy.group("Refuerzo");
    await academy.link(groupId, tuesday);
    const { enrollments } = await addGroupMembershipWithClasses({
      organizationId: academy.organizationId,
      groupId,
      athleteId: lucia,
      startsOn: JOINED,
      status: "active",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
    const enrollmentId = enrollments[0]!.enrollmentId;

    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject(clean);
    expect(quoted.lines).toEqual(usual.lines);
    expect(quoted.countingFromNextMonth).toEqual([
      { enrollmentId, athleteId: lucia, athleteName: "Lucía Prueba", className: "Martes", startsOn: JOINED, countsFrom: `${NEXT}-01` },
    ]);
    expect(quoted.enrollments.find((item) => item.enrollmentId === enrollmentId)).toMatchObject({ billable: false, blockingReasons: [] });
    // The class is part of what the director accepts: the quote from before no longer issues.
    expect(quoted.quoteHash).not.toBe(usual.quoteHash);
    await expect(money.issue(payer, MONTH, { quoteHash: usual.quoteHash! })).rejects.toMatchObject({ code: "QUOTE_STALE" });

    const command = { quoteHash: quoted.quoteHash!, idempotencyKey: commandKey() };
    const issued = await money.issue(payer, MONTH, command);
    expect(issued).toMatchObject({ replayed: false, invoice: { totalAmountCents: 9000 } });
    expect(issued.lines.flatMap((line) => line.coveredEnrollments.map((item) => item.enrollmentId))).not.toContain(enrollmentId);
    const { rows } = await db.execute(sql`
      select payload->'countingFromNextMonth' as listed from zaltyko.outbox_events
      where organization_id = ${academy.organizationId}::uuid and event_name = 'invoice.monthly_issued'
      union all
      select after->'countingFromNextMonth' from zaltyko.audit_log
      where organization_id = ${academy.organizationId}::uuid and action = 'invoice.monthly_issued'
    `);
    expect(rows).toEqual([{ listed: [{ enrollmentId, startsOn: JOINED }] }, { listed: [{ enrollmentId, startsOn: JOINED }] }]);

    // The retry answers the same invoice, also after switching the feature off.
    const same = { replayed: true, invoice: { id: issued.invoice.id } };
    expect(await money.issue(payer, MONTH, command)).toMatchObject(same);
    expect(await money.issue(payer, MONTH, { ...command, idempotencyKey: commandKey() })).toMatchObject(same);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    expect(await money.issue(payer, MONTH, command)).toMatchObject(same);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");

    // From the first full month it counts like any other class.
    // Joining gives no fee without ADR-0033; with it, she already has hers.
    if ((await money.assignments(lucia)).length === 1) {
      expect((await money.quote(payer.familyId, NEXT)).blockingReasons).toContain("PRICE_ASSIGNMENT_REQUIRED");
      await money.pay(enrollmentId, plan, JOINED);
    }
    const december = await money.quote(payer.familyId, NEXT);
    expect(december).toMatchObject(clean);
    expect(december).not.toHaveProperty("countingFromNextMonth");
    expect(december.lines.find((line) => line.athleteId === lucia)!.coveredEnrollments).toHaveLength(2);
  });

  it("with the flag off nothing changes: the family waits, and a family with nobody new has the same quote", async () => {
    const { money, tuesday, lucia, payer } = await sisters("flag off");
    const on = await money.quote(payer.familyId, MONTH);
    expect(on).not.toHaveProperty("countingFromNextMonth");
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    expect(await money.quote(payer.familyId, MONTH)).toEqual(on);

    await money.enroll(lucia, tuesday, { from: JOINED });
    const off = await money.quote(payer.familyId, MONTH);
    expect(off.blockingReasons).toContain("ENROLLMENT_PERIOD_INCOMPLETE");
    expect([off.canIssue, "countingFromNextMonth" in off]).toEqual([false, false]);
  });

  it("a family with only new classes gets no invoice, with a clear reason, and never one of zero", async () => {
    const { academy, money, monday, plan } = await sisters("only new");
    const athleteId = await academy.athlete("Nueva");
    const enrollmentId = await money.enroll(athleteId, monday, { from: JOINED });
    await money.pay(enrollmentId, plan, JOINED);
    const payer = await money.family([athleteId]);

    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject({ canIssue: false, totalAmountCents: 0, lines: [], blockingReasons: ["COUNTING_FROM_NEXT_MONTH"] });
    expect(listed(quoted)).toEqual([enrollmentId]);
    await expect(money.issue(payer, MONTH)).rejects.toMatchObject({ code: "MONTHLY_INVOICE_BLOCKED", status: 422 });
    const { rows } = await db.execute(sql`select count(*)::int as n from zaltyko.invoices where organization_id = ${academy.organizationId}::uuid`);
    expect(rows[0]).toEqual({ n: 0 });

    expect((await money.issue(payer, NEXT)).invoice.totalAmountCents).toBe(4500);
  });

  it("a little sister who arrives with the month started does not stop the others, even if the class is new too", async () => {
    const { academy, money, payer } = await sisters("little sister");
    const small = await academy.athlete("Pequeña");
    await money.addToFamily(payer.familyId, small, "2026-11-10");
    const enrollmentId = await money.enroll(small, await academy.classTemplate("Recién abierta", { from: JOINED }), { from: JOINED });
    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject(clean);
    expect(listed(quoted)).toEqual([enrollmentId]);
    // She still needs a fee for December, as any other gymnast.
    expect((await money.quote(payer.familyId, NEXT)).blockingReasons).toEqual(expect.arrayContaining(["PRICE_ASSIGNMENT_REQUIRED"]));
  });

  it("day 1 counts this month, the last day does not, and December gives way to January", async () => {
    const { money, tuesday, plan, lucia, nora, payer } = await sisters("edges");
    await money.pay(await money.enroll(lucia, tuesday, { from: "2026-11-01" }), plan, "2026-11-01");
    const last = await money.enroll(nora, tuesday, { from: "2026-11-30" });
    const november = await money.quote(payer.familyId, MONTH);
    expect(november).toMatchObject(clean);
    expect(november.lines.find((line) => line.athleteId === lucia)!.coveredEnrollments).toHaveLength(2);
    expect(listed(november)).toEqual([last]);

    await db.execute(sql`update zaltyko.enrollments set starts_on = '2026-12-31' where id = ${last}::uuid`);
    expect((await money.quote(payer.familyId, NEXT)).countingFromNextMonth).toEqual([expect.objectContaining({ countsFrom: "2027-01-01" })]);
  });

  it("keeps today's blocks: classes or enrollments that end, two families, inactive family, no payer", async () => {
    const cases: Array<[string, (family: Awaited<ReturnType<typeof sisters>>) => Promise<unknown>]> = [
      ["ENROLLMENT_PERIOD_INCOMPLETE", ({ money, lucia, tuesday }) => money.enroll(lucia, tuesday, { from: JOINED, to: "2026-11-25" })],
      // It never has a full month, so it cannot promise one.
      ["ENROLLMENT_PERIOD_INCOMPLETE", ({ money, lucia, tuesday }) => money.enroll(lucia, tuesday, { from: JOINED, to: "2026-12-20" })],
      ["ENROLLMENT_PERIOD_INCOMPLETE", ({ money, enrollment }) =>
        db.execute(sql`update zaltyko.enrollments set ends_on = '2026-11-20' where id = ${enrollment}::uuid`).then(() => money)],
      ["CLASS_PERIOD_INCOMPLETE", async ({ academy, money, lucia }) =>
        money.enroll(lucia, await academy.classTemplate("Taller", { to: "2026-11-28" }), { from: JOINED })],
      ["FAMILY_MEMBERSHIP_AMBIGUOUS", async ({ money, lucia, tuesday }) => {
        await money.enroll(lucia, tuesday, { from: JOINED });
        await money.family([lucia]);
      }],
      ["FAMILY_INACTIVE", async ({ money, lucia, tuesday, payer }) => {
        await money.enroll(lucia, tuesday, { from: JOINED });
        await db.execute(sql`update zaltyko.families set is_active = false where id = ${payer.familyId}::uuid`);
      }],
      ["FAMILY_PAYER_REQUIRED", async ({ money, lucia, tuesday, payer }) => {
        await money.enroll(lucia, tuesday, { from: JOINED });
        await db.execute(sql`update zaltyko.family_payers set ends_on = '2026-11-15' where id = ${payer.familyPayerId}::uuid`);
      }],
    ];
    for (const [reason, change] of cases) {
      const family = await sisters(reason);
      await change(family);
      const quoted = await family.money.quote(family.payer.familyId, MONTH);
      expect(quoted.blockingReasons).toContain(reason);
      expect(quoted.canIssue).toBe(false);
    }

    // A pending class neither blocks nor appears as counting, as today.
    const { money, lucia, tuesday, payer } = await sisters("pending");
    await money.enroll(lucia, tuesday, { from: JOINED, status: "pending" });
    const pending = await money.quote(payer.familyId, MONTH);
    expect(pending).toMatchObject(clean);
    expect(listed(pending)).toEqual([]);
  });

  type Sisters = Awaited<ReturnType<typeof sisters>>;
  /** The same sisters, already paying: October went out with 45 for each. */
  const paying = async (label: string) => {
    const family = await sisters(label);
    expect((await family.money.issue(family.payer, "2026-10")).invoice.totalAmountCents).toBe(9000);
    return family;
  };
  /** The academy ends her Monday class with the real command. */
  const leave = ({ academy, enrollment }: Pick<Sisters, "academy" | "enrollment">, day: string) =>
    transitionEnrollment({
      organizationId: academy.organizationId,
      enrollmentId: enrollment,
      expectedVersion: 1,
      toStatus: "completed",
      effectiveOn: day,
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });

  it("she changes class on the 10th: one line with her usual fee, and the new class from the next month", async () => {
    for (const [kind, cents] of [["the new class costs the same", 4500], ["the new class costs more", 6000]] as const) {
      const family = await paying(kind);
      const { academy, money, monday, lucia, nora, enrollment, payer, plan } = family;
      const usual = await money.quote(payer.familyId, MONTH);
      const wednesday = await academy.classTemplate("Miércoles");
      const nextPlan = await money.plan("Otra", cents, [wednesday]);
      await leave(family, "2026-11-10");
      const enrollmentId = await money.enroll(lucia, wednesday, { from: JOINED });
      await money.pay(enrollmentId, nextPlan, JOINED);
      // Prices of today do not count: she pays what she paid.
      await db.execute(sql`update zaltyko.price_plans set amount_cents = 9900 where id = ${plan}::uuid`);

      const quoted = await money.quote(payer.familyId, MONTH);
      expect(quoted).toMatchObject(clean);
      // The line is the one she would have had, backed by the class she left.
      expect(quoted.lines).toEqual(usual.lines);
      expect(quoted.lines.find((line) => line.athleteId === lucia)!.coveredEnrollments).toEqual([
        expect.objectContaining({ enrollmentId: enrollment, classTemplateId: monday, className: "Lunes" }),
      ]);
      expect(quoted.changedClass).toEqual([
        {
          athleteId: lucia,
          athleteName: "Lucía Prueba",
          leftClasses: [{ enrollmentId: enrollment, className: "Lunes", leftOn: "2026-11-10" }],
          newClassNames: ["Miércoles"],
          amountCents: 4500,
          currency: "EUR",
        },
      ]);
      expect(listed(quoted)).toEqual([enrollmentId]);
      expect(quoted.enrollments.find((item) => item.enrollmentId === enrollment)).toMatchObject({ status: "completed", leftOn: "2026-11-10" });
      expect(quoted.quoteHash).not.toBe(usual.quoteHash);
      await expect(money.issue(payer, MONTH, { quoteHash: usual.quoteHash! })).rejects.toMatchObject({ code: "QUOTE_STALE" });

      const command = { quoteHash: quoted.quoteHash!, idempotencyKey: commandKey() };
      const [one, two] = await Promise.all([money.issue(payer, MONTH, command), money.issue(payer, MONTH, command)]);
      expect([one.replayed, two.replayed].sort()).toEqual([false, true]);
      expect(one.invoice).toMatchObject({ id: two.invoice.id, totalAmountCents: 9000 });
      expect(one.lines.map((line) => line.amountCents)).toEqual([4500, 4500]);
      vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
      expect(await money.issue(payer, MONTH, command)).toMatchObject({ replayed: true, invoice: { id: one.invoice.id } });
      vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
      // Another key with the quote she was issued by finds the same invoice; a new quote does not issue again.
      expect(await money.issue(payer, MONTH, { ...command, idempotencyKey: commandKey() })).toMatchObject({ replayed: true, invoice: { id: one.invoice.id } });
      const after = await money.quote(payer.familyId, MONTH);
      expect(after).toMatchObject({ canIssue: false, totalAmountCents: 9000, blockingReasons: ["PERIOD_ALREADY_INVOICED"] });
      await expect(money.issue(payer, MONTH)).rejects.toMatchObject({ code: "PERIOD_ALREADY_INVOICED" });

      const { rows } = await db.execute(sql`
        select payload->'changedClass' as changed from zaltyko.outbox_events
        where organization_id = ${academy.organizationId}::uuid and event_name = 'invoice.monthly_issued' and aggregate_id = ${one.invoice.id}::uuid
        union all
        select after->'changedClass' from zaltyko.audit_log
        where organization_id = ${academy.organizationId}::uuid and action = 'invoice.monthly_issued' and target_id = ${one.invoice.id}::uuid
      `);
      const changed = [{ enrollmentId: enrollment, leftOn: "2026-11-10" }];
      expect(rows).toEqual([{ changed }, { changed }]);

      // The month after has one line of the new class, and no trace of the old one.
      const december = await money.quote(payer.familyId, NEXT);
      expect(december).toMatchObject({ canIssue: true, totalAmountCents: 4500 + cents });
      expect(december).not.toHaveProperty("changedClass");
      expect(december.lines.find((line) => line.athleteId === lucia)).toMatchObject({
        amountCents: cents,
        coveredEnrollments: [expect.objectContaining({ enrollmentId })],
      });
      expect(december.lines.map((line) => line.athleteId).sort()).toEqual([lucia, nora].sort());
    }
  });

  it("a transfer is a change of class too, and with another class all the month nothing changes", async () => {
    const { academy, money, tuesday, lucia, enrollment, payer } = await paying("transfer");
    const { target } = await transferEnrollment({
      organizationId: academy.organizationId,
      enrollmentId: enrollment,
      expectedVersion: 1,
      targetLocationId: academy.locationIds[0]!,
      targetClassTemplateId: tuesday,
      startsOn: JOINED,
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
    const moved = await money.quote(payer.familyId, MONTH);
    expect(moved).toMatchObject(clean);
    expect(listed(moved)).toEqual([target.id]);
    expect(moved.changedClass).toEqual([expect.objectContaining({ athleteId: lucia, newClassNames: ["Martes"], amountCents: 4500 })]);

    // With another class all the month, her line is that one's.
    const wednesday = await academy.classTemplate("Miércoles");
    const plan = await money.plan("Miércoles", 4000, [wednesday]);
    const kept = await money.enroll(lucia, wednesday);
    await money.pay(kept, plan);
    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject({ ...clean, totalAmountCents: 8500 });
    expect(quoted).not.toHaveProperty("changedClass");
    expect(quoted.lines.find((line) => line.athleteId === lucia)!.coveredEnrollments.map((item) => item.enrollmentId)).toEqual([kept]);
  });

  it("leaving with no new class gives no line, as today, and the flag off blocks a change as today", async () => {
    const family = await paying("just leaves");
    const { money, nora, lucia, tuesday, payer } = family;
    await leave(family, "2026-11-10");
    const left = await money.quote(payer.familyId, MONTH);
    expect(left).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    expect(left.lines.map((line) => line.athleteId)).toEqual([nora]);

    await money.enroll(lucia, tuesday, { from: JOINED });
    expect(await money.quote(payer.familyId, MONTH)).toMatchObject(clean);
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    const off = await money.quote(payer.familyId, MONTH);
    expect(off.blockingReasons).toContain("ENROLLMENT_PERIOD_INCOMPLETE");
    expect([off.canIssue, "changedClass" in off, off.enrollments.some((item) => "leftOn" in item)]).toEqual([false, false, false]);
    expect(off.lines.map((line) => line.athleteId)).toEqual([nora]);
  });

  it("prices go up on day 1 and she changes class that month: she pays the new price, like who changes nothing", async () => {
    const family = await paying("price rise");
    const { academy, money, monday, lucia, nora, tuesday, enrollment, payer } = family;
    const raised = await money.plan("Mensual 2027", 5000, [monday, tuesday]);
    for (const item of await academy.enrollments()) await money.pay(item.id, raised, "2026-11-01");
    const usual = await money.quote(payer.familyId, MONTH);
    expect(usual).toMatchObject({ ...clean, totalAmountCents: 10000 });

    await leave(family, "2026-11-10");
    const enrollmentId = await money.enroll(lucia, tuesday, { from: JOINED });
    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject({ canIssue: true, blockingReasons: [] });
    expect(quoted.lines).toEqual(usual.lines);
    expect(quoted.lines.map((line) => [line.athleteId, line.amountCents]).sort()).toEqual([[lucia, 5000], [nora, 5000]].sort());
    expect(quoted.changedClass).toEqual([expect.objectContaining({ athleteId: lucia, amountCents: 5000 })]);
    expect(quoted.changedClass![0]!.leftClasses.map((item) => item.enrollmentId)).toEqual([enrollment]);
    expect(listed(quoted)).toEqual([enrollmentId]);
    const command = { quoteHash: quoted.quoteHash!, idempotencyKey: commandKey() };
    const issued = await money.issue(payer, MONTH, command);
    expect(issued.invoice.totalAmountCents).toBe(10000);
    expect(await money.issue(payer, MONTH, { ...command, idempotencyKey: commandKey() })).toMatchObject({ replayed: true, invoice: { id: issued.invoice.id } });
  });

  it("two classes left with one same fee give one line; with two fees there is no line", async () => {
    for (const [cents, total] of [[4500, 9000], [6000, 4500]] as const) {
      const family = await paying(`two classes at ${cents}`);
      const { academy, money, lucia, tuesday, enrollment, plan, payer } = family;
      const second = await money.enroll(lucia, tuesday);
      await money.pay(second, cents === 4500 ? plan : await money.plan("Otra", cents, [tuesday]));
      await leave(family, "2026-11-10");
      await leave({ academy, enrollment: second }, "2026-11-11");
      await money.enroll(lucia, await academy.classTemplate("Miércoles"), { from: JOINED });
      const quoted = await money.quote(payer.familyId, MONTH);
      expect([quoted.canIssue, quoted.totalAmountCents]).toEqual([cents === 4500, total]);
      if (cents === 4500) {
        expect(quoted.changedClass).toHaveLength(1);
        expect(quoted.changedClass![0]!.leftClasses.map((item) => item.enrollmentId).sort()).toEqual([enrollment, second].sort());
        expect((await money.issue(payer, MONTH)).invoice.totalAmountCents).toBe(9000);
      } else {
        expect(quoted.blockingReasons).toContain("CLASS_CHANGE_FEE_UNCLEAR");
        expect(quoted).not.toHaveProperty("changedClass");
      }
    }
  });

  describe("charges her usual fee only when it is clear, asks when it is not, and takes nobody else for a payer", () => {
    const close = ({ enrollment }: Sisters, day: string, status = "completed") =>
      db.execute(sql`update zaltyko.enrollments set status = ${status}, ends_on = ${day} where id = ${enrollment}::uuid`);
    const pause = async ({ academy, enrollment }: Sisters, from: string, to: string | null = null) => {
      await db.execute(sql`update zaltyko.enrollments set status = 'paused' where id = ${enrollment}::uuid`);
      await db.execute(sql`
        insert into zaltyko.enrollment_pauses (organization_id, enrollment_id, starts_on, ends_on)
        values (${academy.organizationId}::uuid, ${enrollment}::uuid, ${from}, ${to})
      `);
    };
    /** Her class at the first site ended long ago; since September she pays at the other one. */
    const otherSite = async (family: Sisters, invoiced: boolean) => {
      await close(family, "2026-09-10");
      const there = fees(family.academy, family.academy.locationIds[1]!);
      const away = await family.academy.classTemplate("Fuera", { locationId: family.academy.locationIds[1] });
      const enrollmentId = await there.enroll(family.lucia, away);
      await there.pay(enrollmentId, await there.plan("Fuera", 4000, [away]));
      if (invoiced) await there.issue(family.payer, MONTH);
      await db.execute(sql`update zaltyko.enrollments set status = 'completed', ends_on = '2026-11-10' where id = ${enrollmentId}::uuid`);
    };
    /** She pays at both sites and the other one has already sent its invoice. It says nothing about this one. */
    const bothSites = async (family: Sisters) => {
      const there = fees(family.academy, family.academy.locationIds[1]!);
      const away = await family.academy.classTemplate("Fuera", { locationId: family.academy.locationIds[1] });
      await there.pay(await there.enroll(family.lucia, away), await there.plan("Fuera", 4000, [away]));
      await there.issue(family.payer, MONTH);
      await close(family, "2026-11-10");
    };
    /** Until 20 October she was also in a dearer class. What she pays is the last one she left. */
    const dearerBefore = async ({ academy, money, lucia }: Sisters) => {
      const before = await academy.classTemplate("Antes");
      const enrollment = await money.enroll(lucia, before);
      await money.pay(enrollment, await money.plan("Antes", 6000, [before]));
      await db.execute(sql`update zaltyko.enrollments set status = 'completed', ends_on = '2026-10-20' where id = ${enrollment}::uuid`);
    };
    const fee = ({ enrollment }: Sisters, change: ReturnType<typeof sql>) =>
      db.execute(sql`update zaltyko.enrollment_price_assignments set ${change} where enrollment_id = ${enrollment}::uuid`);
    const between = async ({ academy, money, lucia }: Sisters, from: string, to: string) =>
      money.enroll(lucia, await academy.classTemplate("Entre medias"), { from, to, status: "completed" });
    const mistake = async ({ academy, money, lucia }: Sisters, from: string, to: string) => {
      const wrong = await academy.classTemplate("Competición");
      await money.pay(await money.enroll(lucia, wrong, { from, to, status: "cancelled" }), await money.plan("Competición", 9000, [wrong]), from);
    };
    /** `usual`: her fee. `new`: she was not paying. Anything else: the family waits for that reason. */
    const awayClass = async (family: Sisters, cents: number) => {
      const there = fees(family.academy, family.academy.locationIds[1]!);
      const away = await family.academy.classTemplate("Fuera", { locationId: family.academy.locationIds[1] });
      const enrollment = await there.enroll(family.lucia, away);
      await there.pay(enrollment, await there.plan("Fuera", cents, [away]));
      return { there, enrollment };
    };
    /** No screen does this today; the ledger allows it. */
    const partOfMonth = async ({ academy, payer, plan }: Sisters, athleteId: string, from: string, to: string) => {
      const [enrollment] = (await academy.enrollments()).filter((item) => item.athleteId === athleteId);
      await issueInvoice({
        ...payer,
        organizationId: academy.organizationId,
        locationId: academy.locationIds[0]!,
        reference: `PARTE-${athleteId}`,
        currency: "EUR",
        dueAt: "2026-11-28T00:00:00.000Z",
        idempotencyKey: commandKey(),
        actor: academy.owner,
        lines: [
          {
            enrollmentId: enrollment!.id,
            pricePlanId: plan,
            lineType: "monthly_fee",
            quantity: 1,
            unitAmountCents: 4500,
            servicePeriodStart: from,
            servicePeriodEnd: to,
          },
        ],
      });
    };
    /** The last field says that October was not invoiced: nobody was paying yet. */
    const cases: Array<[string, string, (family: Sisters) => Promise<unknown>, string?, "not invoiced before"?]> = [
      ["left this month, never invoiced before", "CLASS_CHANGE_FEE_UNCLEAR", (family) => close(family, "2026-11-10"), JOINED, "not invoiced before"],
      ["a few days of last month were invoiced apart", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await partOfMonth(family, family.lucia, "2026-10-01", "2026-10-02");
        await close(family, "2026-11-10");
      }, JOINED, "not invoiced before"],
      ["a few days of this month were invoiced apart to her", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await partOfMonth(family, family.lucia, "2026-11-01", "2026-11-03");
        await close(family, "2026-11-10");
      }, JOINED, "not invoiced before"],
      ["a few days of this month were invoiced apart to her sister", "usual", async (family) => {
        await partOfMonth(family, family.nora, "2026-11-01", "2026-11-05");
        await close(family, "2026-11-10");
      }],
      ["last month's invoice was voided", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await db.execute(sql`
          update zaltyko.invoices set status = 'void', voided_at = now() where organization_id = ${family.academy.organizationId}::uuid
        `);
        await close(family, "2026-11-10");
      }],
      ["invoiced last month only at another site, with the same plan", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        const { academy, money, lucia, plan, payer } = family;
        const there = fees(academy, academy.locationIds[1]!);
        const away = await academy.classTemplate("Fuera", { locationId: academy.locationIds[1] });
        await db.execute(sql`
          insert into zaltyko.price_plan_class_template_coverage (organization_id, location_id, price_plan_id, class_template_id, starts_on)
          values (${academy.organizationId}::uuid, ${academy.locationIds[1]}::uuid, ${plan}::uuid, ${away}::uuid, '2026-09-01')
        `);
        await there.pay(await there.enroll(lucia, away), plan);
        expect((await there.issue(payer, "2026-10")).invoice.totalAmountCents).toBe(4500);
        await close(family, "2026-11-10");
        expect((await money.assignments(lucia)).map((item) => item.pricePlanId)).toEqual([plan, plan]);
      }, JOINED, "not invoiced before"],
      ["invoiced last month although her class had ended", "CLASS_CHANGE_FEE_UNCLEAR", (family) => close(family, "2026-09-30")],
      ["asked for a place in September, a day in it by mistake", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await close(family, "2026-09-02");
        const { academy, money, lucia } = family;
        const wrong = await academy.classTemplate("Competición");
        const enrollment = await money.enroll(lucia, wrong, { from: "2026-09-20", to: "2026-10-31", status: "cancelled" });
        await money.pay(enrollment, await money.plan("Competición", 9000, [wrong]), "2026-09-20");
      }, "2026-11-04", "not invoiced before"],
      ["a dearer fee was set for the month and she left before it", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await family.money.pay(family.enrollment, await family.money.plan("Subida", 9000, [family.monday]), "2026-11-01");
        await close(family, "2026-10-30");
      }, "2026-11-02"],
      ["a new price from day 1 and she left on day 1", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await family.money.pay(family.enrollment, await family.money.plan("Subida", 5000, [family.monday]), "2026-11-01");
        await close(family, "2026-11-01");
      }, "2026-11-05"],
      ["a new price since last month, not on the invoice", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await family.money.pay(family.enrollment, await family.money.plan("Subida", 5000, [family.monday]), "2026-10-20");
        await close(family, "2026-11-10");
      }],
      ["her fee copied to a class by mistake, and that class made dearer", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        const { academy, money, lucia, plan } = family;
        const wrong = await academy.classTemplate("Competición");
        const enrollment = await money.enroll(lucia, wrong, { from: "2026-10-28" });
        await money.pay(enrollment, plan, "2026-10-28");
        await money.pay(enrollment, await money.plan("Competición", 9000, [wrong]), "2026-11-01");
        await close(family, "2026-10-30");
        await close({ ...family, enrollment }, "2026-11-03");
      }, "2026-11-04"],
      ["changed class last month at the same price, and prices go up", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        const { academy, money, lucia, monday, tuesday, plan } = family;
        await close(family, "2026-10-20");
        const enrollment = await money.enroll(lucia, tuesday, { from: "2026-10-20" });
        await money.pay(enrollment, plan, "2026-10-20");
        await money.pay(enrollment, await money.plan("Mensual 2027", 5000, [monday, tuesday]), "2026-11-01");
        await close({ ...family, enrollment }, "2026-11-10");
        return academy.classTemplate("Miércoles");
      }],
      ["a new price over a fee that was not hers either", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await close(family, "2026-10-28");
        const { academy, money, lucia } = family;
        const wrong = await academy.classTemplate("Competición");
        const enrollment = await money.enroll(lucia, wrong, { from: "2026-10-28" });
        await money.pay(enrollment, await money.plan("Competición", 9000, [wrong]), "2026-10-28");
        await money.pay(enrollment, await money.plan("Competición 2027", 9900, [wrong]), "2026-11-01");
        await close({ ...family, enrollment }, "2026-11-04");
      }, "2026-11-05"],
      ["back for a day in the dearer class of last month", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        const { academy, money, lucia } = family;
        const wrong = await academy.classTemplate("Competición");
        const dear = await money.plan("Competición", 9000, [wrong]);
        await money.pay(await money.enroll(lucia, wrong, { to: "2026-10-03", status: "completed" }), dear);
        await close(family, "2026-10-30");
        await money.pay(await money.enroll(lucia, wrong, { from: "2026-10-30", to: "2026-10-31", status: "cancelled" }), dear, "2026-10-30");
      }, "2026-11-04"],
      ["left here at the month edge and the other site later, invoiced there", "usual", async (family) => {
        const { there, enrollment } = await awayClass(family, 4000);
        await there.issue(family.payer, MONTH);
        await close(family, "2026-10-30");
        await close({ ...family, enrollment }, "2026-11-10");
      }, "2026-11-03"],
      ["left this month", "usual", (family) => close(family, "2026-11-10")],
      ["left on Friday 30, new class on Monday 2", "usual", (family) => close(family, "2026-10-30"), "2026-11-02"],
      ["second change in two months", "usual", async (family) => {
        await dearerBefore(family);
        await close(family, "2026-11-10");
      }],
      ["second change, across the month edge", "usual", async (family) => {
        await dearerBefore(family);
        await close(family, "2026-10-30");
      }, "2026-11-02"],
      ["left on Friday 30, new class on the 9th", "CLASS_CHANGE_AFTER_GAP", (family) => close(family, "2026-10-30"), "2026-11-09"],
      ["left on the 2nd, new class on the 30th", "CLASS_CHANGE_AFTER_GAP", (family) => close(family, "2026-11-02"), "2026-11-30"],
      ["left on the 5th, new class on the 12th", "usual", (family) => close(family, "2026-11-05")],
      ["three classes in a row without a week off", "usual", async (family) => {
        await close(family, "2026-10-29");
        await between(family, "2026-11-02", "2026-11-10");
      }, "2026-11-11"],
      ["three classes with a hole of ten days", "CLASS_CHANGE_AFTER_GAP", async (family) => {
        await close(family, "2026-10-23");
        await between(family, "2026-11-02", "2026-11-10");
      }, "2026-11-11"],
      ["a day in a dearer class by mistake", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await close(family, "2026-10-30");
        await mistake(family, "2026-10-30", "2026-10-31");
      }, "2026-11-02"],
      ["a mistake put right with the month started", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await close(family, "2026-10-30");
        await mistake(family, "2026-10-30", "2026-11-03");
      }, "2026-11-04"],
      ["a new gymnast put a day in the wrong class", "CLASS_CHANGE_FEE_UNCLEAR", async (family) => {
        await close(family, "2026-09-02");
        await mistake(family, "2026-10-30", "2026-10-31");
      }, "2026-11-04", "not invoiced before"],
      ["changed last month to a class with the same fee", "usual", async (family) => {
        await close(family, "2026-10-20");
        const enrollment = await family.money.enroll(family.lucia, family.tuesday, { from: "2026-10-20" });
        await family.money.pay(enrollment, family.plan, "2026-10-20");
        await close({ ...family, enrollment }, "2026-11-10");
        return family.academy.classTemplate("Miércoles");
      }],
      ["closed and enrolled again in the same class", "usual", async (family) => {
        await close(family, "2026-11-05");
        const enrollment = await family.money.enroll(family.lucia, family.monday, { from: "2026-11-01" });
        await family.money.pay(enrollment, family.plan, "2026-11-01");
        await close({ ...family, enrollment }, "2026-11-10");
      }],
      ["left another site last month and a class here now", "usual", async (family) => {
        await close(family, "2026-11-10");
        const there = fees(family.academy, family.academy.locationIds[1]!);
        const away = await family.academy.classTemplate("Fuera", { locationId: family.academy.locationIds[1] });
        const enrollment = await there.enroll(family.lucia, away);
        await there.pay(enrollment, await there.plan("Fuera", 4000, [away]));
        await close({ ...family, enrollment }, "2026-10-15");
      }],
      ["moved to another site last month and came back", "CLASS_CHANGE_AFTER_GAP", async (family) => {
        await close(family, "2026-10-05");
        const there = fees(family.academy, family.academy.locationIds[1]!);
        const away = await family.academy.classTemplate("Fuera", { locationId: family.academy.locationIds[1] });
        const enrollment = await there.enroll(family.lucia, away);
        await there.pay(enrollment, await there.plan("Fuera", 4000, [away]));
        await close({ ...family, enrollment }, "2026-11-08");
      }],
      ["left on day 1", "CLASS_CHANGE_AFTER_GAP", (family) => close(family, "2026-11-01", "cancelled")],
      ["left early last month", "CLASS_CHANGE_AFTER_GAP", (family) => close(family, "2026-10-05")],
      ["left two months ago", "new", (family) => close(family, "2026-09-30"), JOINED, "not invoiced before"],
      ["paused this month", "usual", (family) => pause(family, "2026-11-10")],
      ["paused last month", "CLASS_CHANGE_AFTER_PAUSE", (family) => pause(family, "2026-10-31"), "2026-11-02"],
      ["paused last month and left now", "CLASS_CHANGE_AFTER_PAUSE", async (family) => {
        await pause(family, "2026-10-31", "2026-11-10");
        await close(family, "2026-11-10");
      }],
      ["paused two months ago", "new", (family) => pause(family, "2026-09-20"), JOINED, "not invoiced before"],
      ["paused two months ago and left now", "new", async (family) => {
        await pause(family, "2026-09-20", "2026-11-10");
        await close(family, "2026-11-10");
      }, JOINED, "not invoiced before"],
      ["transferred while paused, then left", "new", async (family) => {
        await close(family, "2026-09-10");
        const enrollment = await family.money.enroll(family.lucia, family.monday, { from: "2026-10-05" });
        await family.money.pay(enrollment, family.plan, "2026-10-05");
        await pause({ ...family, enrollment }, "2026-10-05", "2026-11-10");
        await close({ ...family, enrollment }, "2026-11-10");
      }, JOINED, "not invoiced before"],
      ["left this month, invoiced only at another site", "usual", bothSites],
      ["left another site, not invoiced there", "CLASS_CHANGE_FEE_UNCLEAR", (family) => otherSite(family, false), JOINED, "not invoiced before"],
      ["left another site, already invoiced there", "new", (family) => otherSite(family, true), JOINED, "not invoiced before"],
      ["her fee ended inside the month", "PRICE_ASSIGNMENT_PERIOD_INCOMPLETE", async (family) => {
        await fee(family, sql`ends_on = '2026-11-08'`);
        await close(family, "2026-11-10");
      }],
      ["her fee changed inside the month", "PRICE_ASSIGNMENT_AMBIGUOUS", async (family) => {
        await family.money.pay(family.enrollment, await family.money.plan("Subida", 5000, [family.monday]), "2026-11-05");
        await close(family, "2026-11-10");
      }],
      ["she left last a class with no fee", "PRICE_ASSIGNMENT_REQUIRED", async (family) => {
        await close(family, "2026-10-20");
        const enrollment = await family.money.enroll(family.lucia, await family.academy.classTemplate("Gratis"), { from: "2026-10-20" });
        await close({ ...family, enrollment }, "2026-11-10");
      }],
      ["her plan is archived", "PRICE_PLAN_NOT_AVAILABLE", async (family) => {
        await close(family, "2026-11-10");
        await db.execute(sql`update zaltyko.price_plans set is_active = false where id = ${family.plan}::uuid`);
      }],
      ["she joined the family inside the month", "FAMILY_MEMBERSHIP_PERIOD_INCOMPLETE", async (family) => {
        await close(family, "2026-11-10");
        await db.execute(sql`update zaltyko.family_members set starts_on = '2026-11-08' where athlete_id = ${family.lucia}::uuid`);
      }],
    ];
    it.each(cases)("%s → %s", async (kind, expected, before, joined = JOINED, history) => {
      const family = await (history ? sisters(kind) : paying(kind));
      const other = await before(family);
      const enrollmentId = await family.money.enroll(family.lucia, typeof other === "string" ? other : family.tuesday, { from: joined });
      const quoted = await family.money.quote(family.payer.familyId, MONTH);
      const herLines = quoted.lines.filter((line) => line.athleteId === family.lucia).map((line) => line.amountCents);
      if (expected === "usual") {
        expect([quoted.canIssue, herLines, listed(quoted)]).toEqual([true, [4500], [enrollmentId]]);
        expect(quoted.changedClass).toHaveLength(1);
        expect((await family.money.issue(family.payer, MONTH)).invoice.totalAmountCents).toBe(9000);
      } else {
        expect([quoted.canIssue, herLines, "changedClass" in quoted]).toEqual([expected === "new", [], false]);
        if (expected === "new") expect(listed(quoted)).toEqual([enrollmentId]);
        else expect(quoted.blockingReasons).toContain(expected);
      }
    });
  });

  it("a class the club closes inside the month is a change of class for everybody who joins another", async () => {
    const { academy, money, payer, monday, tuesday, lucia, nora } = await paying("closed class");
    await db.execute(sql`update zaltyko.class_templates set effective_to = '2026-11-10' where id = ${monday}::uuid`);
    await db.execute(sql`
      update zaltyko.enrollments set status = 'completed', ends_on = '2026-11-10'
      where organization_id = ${academy.organizationId}::uuid and class_template_id = ${monday}::uuid
    `);
    for (const id of [lucia, nora]) await money.enroll(id, tuesday, { from: JOINED });
    const quoted = await money.quote(payer.familyId, MONTH);
    expect([quoted.canIssue, quoted.totalAmountCents, quoted.changedClass?.length]).toEqual([true, 9000, 2]);
    expect((await money.issue(payer, MONTH)).invoice.totalAmountCents).toBe(9000);
  });

  it("an invoice sent before she joined does not include her, says so, and its retry still works", async () => {
    const family = await paying("issued in between");
    const { money, payer, nora } = family;
    await leave(family, "2026-11-10");
    const command = { quoteHash: (await money.quote(payer.familyId, MONTH)).quoteHash!, idempotencyKey: commandKey() };
    const issued = await money.issue(payer, MONTH, command);
    expect(issued.invoice.totalAmountCents).toBe(4500);
    await money.enroll(family.lucia, family.tuesday, { from: JOINED });
    const quoted = await money.quote(payer.familyId, MONTH);
    expect([quoted.canIssue, quoted.totalAmountCents, quoted.lines.map((line) => line.athleteId)]).toEqual([false, 4500, [nora]]);
    expect(quoted.blockingReasons).toEqual(expect.arrayContaining(["CLASS_CHANGE_NOT_INVOICED", "PERIOD_ALREADY_INVOICED"]));
    expect(await money.issue(payer, MONTH, { ...command, idempotencyKey: commandKey() })).toMatchObject({ replayed: true, invoice: { id: issued.invoice.id } });
  });

  it("invoiced first and changed class later: she is already in it, whatever the gap or the month before", async () => {
    const family = await sisters("issued before leaving");
    const { money, payer, lucia, nora } = family;
    const command = { quoteHash: (await money.quote(payer.familyId, MONTH)).quoteHash!, idempotencyKey: commandKey() };
    const issued = await money.issue(payer, MONTH, command);
    await leave(family, "2026-11-03");
    await money.enroll(lucia, family.tuesday, { from: "2026-11-30" });
    const quoted = await money.quote(payer.familyId, MONTH);
    expect([quoted.canIssue, quoted.blockingReasons, quoted.totalAmountCents]).toEqual([false, ["PERIOD_ALREADY_INVOICED"], 9000]);
    expect(quoted.lines.map((line) => line.athleteId).sort()).toEqual([lucia, nora].sort());
    expect(await money.issue(payer, MONTH, { ...command, idempotencyKey: commandKey() })).toMatchObject({ replayed: true, invoice: { id: issued.invoice.id } });
  });

  it("already invoiced here with another family: the new family pays for its own, not for her", async () => {
    const family = await paying("changes family");
    const { academy, money, lucia, monday, tuesday, plan } = family;
    await money.issue(family.payer, MONTH);
    const vega = await academy.athlete("Vega");
    await money.pay(await money.enroll(vega, monday), plan);
    const other = await money.family([vega]);
    await db.execute(sql`update zaltyko.family_members set family_id = ${other.familyId}::uuid where athlete_id = ${lucia}::uuid`);
    await leave(family, "2026-11-10");
    const enrollmentId = await money.enroll(lucia, tuesday, { from: JOINED });
    const quoted = await money.quote(other.familyId, MONTH);
    expect([quoted.canIssue, quoted.lines.map((line) => line.athleteId), listed(quoted)]).toEqual([true, [vega], [enrollmentId]]);
    expect((await money.issue(other, MONTH)).invoice.totalAmountCents).toBe(4500);
  });

  it("who was not paying does not stop her sisters: a request, a trial or a class without a fee that ended", async () => {
    const { academy, money, monday, tuesday, plan, payer } = await sisters("was not paying");
    const org = sql`${academy.organizationId}::uuid`;
    const expected: string[] = [];
    for (const from of ["pending", "trial", "active"]) {
      const athleteId = await academy.athlete(`Desde ${from}`);
      await money.addToFamily(payer.familyId, athleteId);
      const enrollmentId = await money.enroll(athleteId, monday, { from: "2026-10-28", to: "2026-11-10", status: "cancelled" });
      // Even with a fee already chosen, a request or a trial never paid it.
      if (from !== "active") await money.pay(enrollmentId, plan, "2026-10-28");
      await db.execute(sql`
        insert into zaltyko.enrollment_status_history
          (organization_id, enrollment_id, from_status, to_status, changed_by_member_id, idempotency_key, effective_on)
        values (${org}, ${enrollmentId}::uuid, ${from}, 'cancelled', ${academy.owner.memberId}::uuid, ${commandKey()}, '2026-11-10')
      `);
      expected.push(await money.enroll(athleteId, tuesday, { from: JOINED }));
    }
    const quoted = await money.quote(payer.familyId, MONTH);
    expect(quoted).toMatchObject(clean);
    expect(listed(quoted).sort()).toEqual(expected.sort());
  });

  it("never mixes academies", async () => {
    const [mine, other] = [await sisters("mine"), await sisters("other")];
    await mine.money.enroll(mine.lucia, mine.tuesday, { from: JOINED });
    expect(listed(await mine.money.quote(mine.payer.familyId, MONTH))).toHaveLength(1);
    expect(listed(await other.money.quote(other.payer.familyId, MONTH))).toEqual([]);
    expect(await other.money.quote(mine.payer.familyId, MONTH)).toBeUndefined();
    await expect(
      other.money.issue(mine.payer, MONTH, { quoteHash: "a".repeat(64), idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
