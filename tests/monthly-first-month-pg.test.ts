import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { transferEnrollment } from "@/modules/enrollments/application/enrollment-service";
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
describe.skipIf(!disposablePgEnabled)("monthly invoice in the month she joins, on disposable PostgreSQL", { timeout: 20_000 }, () => {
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

  it("a change of class is not a new start: her fee of the month is never lost in silence", async () => {
    const { academy, money, tuesday, lucia, nora, enrollment, payer } = await sisters("transfer");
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
    expect(moved.blockingReasons).toContain("ENROLLMENT_PERIOD_INCOMPLETE");
    expect([moved.canIssue, listed(moved)]).toEqual([false, []]);
    expect(moved.lines.map((line) => line.athleteId)).toEqual([nora]);

    // With another class all the month she has her line, so the new one can wait.
    const wednesday = await academy.classTemplate("Miércoles");
    const plan = await money.plan("Miércoles", 4500, [wednesday]);
    await money.pay(await money.enroll(lucia, wednesday), plan);
    const kept = await money.quote(payer.familyId, MONTH);
    expect(kept).toMatchObject(clean);
    expect(listed(kept)).toEqual([target.id]);
  });

  it("who was already paying last month or this one, and is not invoiced yet, is never taken for new", async () => {
    type Sisters = Awaited<ReturnType<typeof sisters>>;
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
    const cases: Array<[string, boolean, (family: Sisters) => Promise<unknown>]> = [
      ["left this month", true, (family) => close(family, "2026-11-10")],
      ["left on day 1", true, (family) => close(family, "2026-11-01", "cancelled")],
      ["left on the last day of last month", true, (family) => close(family, "2026-10-31")],
      ["left two months ago", false, (family) => close(family, "2026-09-30")],
      ["paused this month", true, (family) => pause(family, "2026-11-10")],
      ["paused two months ago", false, (family) => pause(family, "2026-09-20")],
      ["paused two months ago and left now", false, async (family) => {
        await pause(family, "2026-09-20", "2026-11-10");
        await close(family, "2026-11-10");
      }],
      ["transferred while paused, then left", false, async (family) => {
        await close(family, "2026-09-10");
        const enrollment = await family.money.enroll(family.lucia, family.monday, { from: "2026-10-05" });
        await family.money.pay(enrollment, family.plan, "2026-10-05");
        await pause({ ...family, enrollment }, "2026-10-05", "2026-11-10");
        await close({ ...family, enrollment }, "2026-11-10");
      }],
      ["left this month, invoiced only at another site", true, bothSites],
      ["left another site, not invoiced there", true, (family) => otherSite(family, false)],
      ["left another site, already invoiced there", false, (family) => otherSite(family, true)],
    ];
    for (const [kind, blocks, before] of cases) {
      const family = await sisters(kind);
      await before(family);
      const enrollmentId = await family.money.enroll(family.lucia, family.tuesday, { from: JOINED });
      const quoted = await family.money.quote(family.payer.familyId, MONTH);
      expect([kind, quoted.canIssue, listed(quoted)]).toEqual([kind, !blocks, blocks ? [] : [enrollmentId]]);
      if (blocks) expect(quoted.blockingReasons).toContain("ENROLLMENT_PERIOD_INCOMPLETE");
    }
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
