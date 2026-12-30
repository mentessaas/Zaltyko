import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { addGroupMembershipWithClasses, assignOwnerAthleteToFirstGroupWithClasses, previewGroupClassEnrollments } from "@/modules/groups/application/group-class-enrollment-service";
import { previewGroupMonthlyFee, setGroupMonthlyFee } from "@/modules/groups/application/group-monthly-fee-service";
import { archiveOwnerAthlete } from "@/modules/athletes/application/owner-athlete-archive";
import { returnOwnerAthlete } from "@/modules/athletes/application/owner-athlete-return";
import { leaveOneGroup, moveToGroup, previewGroupLeave, previewGroupMove } from "@/modules/groups/application/group-move-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";
import { closeClass, previewClassClosing } from "@/modules/scheduling/application/class-closing-service";
import { SLOT_CHANGED } from "@/modules/scheduling/application/class-slot-service";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { type Actor, addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
const monthStart = (day: string, offset = 0) => {
  const [year, month] = day.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
};
const invoices = async (academy: Academy) =>
  (await db.execute(sql`select count(*)::int as n from zaltyko.invoices where organization_id = ${academy.organizationId}::uuid`)).rows[0]!.n;
/** Every row of the academy that these commands may write, to prove that nothing was. */
const everything = async (academy: Academy) => {
  const org = sql`${academy.organizationId}::uuid`;
  const { rows } = await db.execute(sql`
    select
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.enrollments t where t.organization_id = ${org}) as enrollments,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.group_memberships t where t.organization_id = ${org}) as memberships,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.enrollment_price_assignments t where t.organization_id = ${org}) as prices,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.price_plans t where t.organization_id = ${org}) as plans,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.groups t where t.organization_id = ${org}) as groups,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.class_templates t where t.organization_id = ${org}) as classes,
      (select jsonb_agg(to_jsonb(t) order by t.id) from zaltyko.sessions t where t.organization_id = ${org}) as sessions,
      (select count(*)::int from zaltyko.outbox_events t where t.organization_id = ${org}) as events,
      (select count(*)::int from zaltyko.audit_log t where t.organization_id = ${org}) as audit
  `);
  return rows[0];
};

describe.skipIf(!disposablePgEnabled)("the director's one-step commands on disposable PostgreSQL", { timeout: 30_000 }, () => {
  beforeAll(async () => {
    assertDisposablePostgres();
    await run(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql"), "utf8"));
  });
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => run("alter table zaltyko.groups drop column if exists monthly_price_plan_id"));

  const join = (academy: Academy, groupId: string, athleteId: string, startsOn: string) =>
    addGroupMembershipWithClasses({
      organizationId: academy.organizationId,
      groupId,
      athleteId,
      startsOn,
      status: "active",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });
  /** With no group: only who runs the whole club gives her one. */
  const place = (academy: Academy, groupId: string, athleteId: string) =>
    assignOwnerAthleteToFirstGroupWithClasses({
      organizationId: academy.organizationId, groupId, athleteId, startsOn: academy.today, userId: academy.owner.userId, idempotencyKey: commandKey(), actor: academy.owner,
    });
  /** Somebody of the academy with no class and no fee. */
  async function newcomer(academy: Academy, name: string, locationId?: string) {
    const athleteId = await academy.athlete(name);
    await academy.existingMembership(await academy.group(`Espera ${athleteId}`, { locationId }), athleteId);
    return athleteId;
  }
  async function outsiders(academy: Academy, otherSite?: string): Promise<Record<string, Actor>> {
    const other = await seedAcademy("stranger");
    return {
      "another academy": other.owner,
      coach: await academy.member("coach"),
      ...(otherSite ? { "manager of another site": await academy.member("manager", otherSite) } : {}),
    };
  }

  describe("the fee of a group, by amount", () => {
    const fee = (academy: Academy, groupId: string, amountCents: number, overrides: Record<string, unknown> = {}) => ({
      organizationId: academy.organizationId,
      groupId,
      amountCents,
      actor: academy.owner,
      idempotencyKey: commandKey(),
      ...overrides,
    });
    const preview = ({ idempotencyKey: _key, ...command }: ReturnType<typeof fee>) => previewGroupMonthlyFee(command);

    /** A group with two classes: Ana since September, Bea since today, and Eva who pays another plan. */
    async function groupOfThree(label: string) {
      const academy = await seedAcademy(label);
      const money = fees(academy);
      const groupId = await academy.group("Alevín");
      const [monday, friday] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Viernes")];
      for (const id of [monday, friday]) await academy.link(groupId, id);
      const [ana, bea, eva] = [await academy.athlete("Ana"), await academy.athlete("Bea"), await academy.athlete("Eva")];
      for (const id of [ana, eva]) await academy.existingMembership(groupId, id);
      await academy.existingMembership(groupId, bea, academy.today);
      for (const classId of [monday, friday]) {
        await money.enroll(ana, classId);
        await money.enroll(bea, classId, { from: academy.today });
      }
      const other = await money.plan("Especial", 2000, [monday]);
      await money.pay(await money.enroll(eva, monday), other);
      return { academy, money, groupId, monday, friday, ana, bea, eva, other };
    }

    it("has a limit in the currency of the club", async () => {
      const { academy, groupId } = await groupOfThree("limit");
      await expect(preview(fee(academy, groupId, 10_000_001))).rejects.toMatchObject({ code: "AMOUNT_TOO_HIGH" });
      await expect(setGroupMonthlyFee(fee(academy, groupId, 10_000_001))).rejects.toMatchObject({ code: "AMOUNT_TOO_HIGH" });
      await db.execute(sql`update zaltyko.organizations set default_currency = 'COP' where id = ${academy.organizationId}::uuid`);
      // 250.000 pesos, a usual month in Colombia.
      expect(await preview(fee(academy, groupId, 25_000_000))).toMatchObject({ amountCents: 25_000_000, currency: "COP" });
    });

    it("gives it to who pays nothing, leaves who pays another and makes this month's invoice possible", async () => {
      const { academy, money, groupId, ana, bea, eva, other } = await groupOfThree("amount");
      const thisMonth = monthStart(academy.today);
      const payer = await money.family([ana]);
      const command = fee(academy, groupId, 4500);

      const before = await everything(academy);
      const seen = await preview(command);
      expect(await everything(academy)).toEqual(before);
      expect(seen).toEqual({
        groupId,
        amountCents: 4500,
        currency: "EUR",
        currentAmountCents: null,
        members: [
          { athleteId: ana, athleteName: "Ana Prueba", classesWithoutFee: 0, change: "starts", from: thisMonth, invoices: expect.any(Array) },
          { athleteId: bea, athleteName: "Bea Prueba", classesWithoutFee: 0, change: "starts", from: academy.today, invoices: expect.any(Array) },
          { athleteId: eva, athleteName: "Eva Prueba", classesWithoutFee: 0, change: "none", reason: "other_fee", currentAmountCents: 2000, invoices: expect.any(Array) },
        ],
      });
      const waits = { state: "waits", amountCents: null };
      const goesOut = { state: "goes_out", amountCents: 4500 };
      expect(seen.members[0]!.invoices).toEqual([thisMonth, monthStart(academy.today, 1)].map((month) => ({ month: month.slice(0, 7), before: waits, after: goesOut })));

      const done = await setGroupMonthlyFee(command);
      const members = seen.members.map(({ invoices: _invoices, ...item }) => item);
      expect(done).toEqual({ ...seen, members, pricePlanId: expect.any(String), replayed: false });
      expect((await money.assignments(ana)).map((item) => [item.pricePlanId, item.amountCents, item.startsOn])).toEqual(
        Array(2).fill([done.pricePlanId, 4500, thisMonth])
      );
      expect((await money.assignments(bea)).map((item) => item.startsOn)).toEqual([academy.today, academy.today]);
      expect((await money.assignments(eva)).map((item) => item.pricePlanId)).toEqual([other]);
      expect(await money.quote(payer.familyId, thisMonth.slice(0, 7))).toMatchObject({ canIssue: true, totalAmountCents: 4500 });

      // Who joins later takes it too.
      const joined = await join(academy, groupId, await newcomer(academy, "Nora"), academy.today);
      expect(joined.fee).toMatchObject({ source: "group", pricePlanId: done.pricePlanId, amountCents: 4500 });
    });

    it("once invoiced, a new amount counts from next month, in every class where she pays the group's fee", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("rise");
      const [thisMonth, nextMonth] = [monthStart(academy.today), monthStart(academy.today, 1)];
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      // A second group took her fee with it (ADR-0033).
      const second = await academy.group("Refuerzo");
      await academy.link(second, await academy.classTemplate("Sábado"));
      expect((await join(academy, second, ana, academy.today)).fee).toMatchObject({ source: "hers", amountCents: 4500 });
      const payer = await money.family([ana]);
      await money.issue(payer, monthStart(academy.today).slice(0, 7));

      const seen = await preview(fee(academy, groupId, 5000));
      expect(seen.currentAmountCents).toBe(4500);
      expect(seen.members[0]).toMatchObject({ change: "changes", from: nextMonth, currentAmountCents: 4500, alreadySet: null });
      expect(seen.members[0]!.invoices!.map((item) => item.after)).toEqual([
        { state: "issued", amountCents: 4500 },
        { state: "goes_out", amountCents: 5000 },
      ]);
      const done = await setGroupMonthlyFee(fee(academy, groupId, 5000));

      const hers = (await money.assignments(ana)).filter((item) => item.pricePlanId === done.pricePlanId);
      expect(hers.map((item) => [item.amountCents, item.startsOn])).toEqual(Array(3).fill([5000, nextMonth]));
      const monthly = async (month: string) => (await money.quote(payer.familyId, month.slice(0, 7))) as { canIssue: boolean; totalAmountCents: number };
      expect(await monthly(thisMonth)).toMatchObject({ canIssue: false, totalAmountCents: 4500 });
      expect(await monthly(nextMonth)).toMatchObject({ canIssue: true, totalAmountCents: 5000 });
    });

    it("the same amount again makes no new plan and changes nobody", async () => {
      const { academy, groupId, ana } = await groupOfThree("same");
      const first = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const plansBefore = ((await everything(academy))!.plans as unknown[]).length;
      const again = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      expect(again.pricePlanId).toBe(first.pricePlanId);
      expect(again.members.find((item) => item.athleteId === ana)).toMatchObject({ change: "none", reason: "same_fee", currentAmountCents: 4500 });
      expect(((await everything(academy))!.plans as unknown[]).length).toBe(plansBefore);
    });

    it("a class added later takes the same amount, with a plan that covers it", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("new class");
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const extra = await academy.classTemplate("Miércoles");
      await academy.link(groupId, extra);
      await money.enroll(ana, extra, { from: academy.today });
      const done = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      expect(done.members[0]).toMatchObject({ change: "none", reason: "same_fee" });
      const joined = await join(academy, groupId, await newcomer(academy, "Nora"), academy.today);
      expect(joined.fee).toMatchObject({ source: "group", pricePlanId: done.pricePlanId });
      const payer = await money.family([ana]);
      expect(await money.quote(payer.familyId, monthStart(academy.today, 1).slice(0, 7))).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    });

    it("typed wrong and with no invoice out: the right amount takes its place this month", async () => {
      const { academy, money, groupId, ana, bea, eva, other } = await groupOfThree("typo");
      const [thisMonth, nextMonth] = [monthStart(academy.today), monthStart(academy.today, 1)];
      const payer = await money.family([ana]);
      const wrong = await setGroupMonthlyFee(fee(academy, groupId, 5400));
      const command = fee(academy, groupId, 4500);

      const before = await everything(academy);
      const seen = await preview(command);
      expect(await everything(academy)).toEqual(before);
      expect(seen.members.map((item) => [item.athleteId, item.change, "from" in item ? item.from : null, item.change === "none" ? null : "currentAmountCents" in item && item.currentAmountCents])).toEqual([
        [ana, "corrected", thisMonth, 5400],
        [bea, "corrected", academy.today, 5400],
        [eva, "none", null, null],
      ]);
      expect(seen.members[0]!.invoices).toEqual(
        [thisMonth, nextMonth].map((month) => ({
          month: month.slice(0, 7),
          before: { state: "goes_out", amountCents: 5400 },
          after: { state: "goes_out", amountCents: 4500 },
        }))
      );

      const done = await setGroupMonthlyFee(command);
      for (const [id, from] of [[ana, thisMonth], [bea, academy.today]] as const) {
        expect((await money.assignments(id)).map((item) => [item.pricePlanId, item.amountCents, item.startsOn])).toEqual(Array(2).fill([done.pricePlanId, 4500, from]));
      }
      expect((await money.assignments(eva)).map((item) => item.pricePlanId)).toEqual([other]);
      expect((await money.issue(payer, thisMonth.slice(0, 7))).invoice.totalAmountCents).toBe(4500);
      await expect(setGroupMonthlyFee(command)).resolves.toEqual({ ...done, replayed: true });

      // The record keeps what was replaced.
      const { rows } = await db.execute(sql`
        select count(*)::int as n from zaltyko.audit_log as l
        where l.organization_id = ${academy.organizationId}::uuid and l.after ? 'replacedAssignmentId'
          and exists (
            select 1 from zaltyko.audit_log as first
            where first.organization_id = l.organization_id and first.after->>'assignmentId' = l.after->>'replacedAssignmentId'
              and first.after->>'pricePlanId' = ${wrong.pricePlanId}
          )
      `);
      expect(rows[0]).toEqual({ n: 4 });
    });

    it("corrects from this month on, not the months before", async () => {
      const { academy, money, groupId, ana, monday, friday } = await groupOfThree("earlier months");
      const since = await setGroupMonthlyFee(fee(academy, groupId, 4000));
      await db.execute(sql`update zaltyko.enrollment_price_assignments set starts_on = '2026-09-01' where price_plan_id = ${since.pricePlanId}::uuid and enrollment_id in (select id from zaltyko.enrollments where athlete_id = ${ana}::uuid)`);
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      expect((await money.assignments(ana)).map((item) => `${item.startsOn} ${item.amountCents}`).sort()).toEqual(
        [monday, friday].flatMap(() => ["2026-09-01 4000", `${monthStart(academy.today)} 4500`]).sort()
      );
    });

    it("an invoice that was voided counts as gone out, and only hers counts", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("voided");
      const nora = await academy.athlete("Nora");
      await academy.existingMembership(groupId, nora);
      await money.enroll(nora, (await academy.enrollments())[0]!.classTemplateId);
      await setGroupMonthlyFee(fee(academy, groupId, 5400));
      const payer = await money.family([ana]);
      await money.issue(payer, academy.today.slice(0, 7));
      await db.execute(sql`update zaltyko.invoices set status = 'void', voided_at = now() where organization_id = ${academy.organizationId}::uuid`);
      const done = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const of = (id: string) => done.members.find((item) => item.athleteId === id);
      expect(of(ana)).toMatchObject({ change: "changes", from: monthStart(academy.today, 1), currentAmountCents: 5400 });
      expect(of(nora)).toMatchObject({ change: "corrected", from: monthStart(academy.today), currentAmountCents: 5400 });
    });

    it("a rise typed wrong before it starts is corrected on its own day, and what she pays now stays", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("twice");
      const [thisMonth, nextMonth] = [monthStart(academy.today), monthStart(academy.today, 1)];
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const payer = await money.family([ana]);
      await money.issue(payer, thisMonth.slice(0, 7));
      await setGroupMonthlyFee(fee(academy, groupId, 6500));
      const seen = await preview(fee(academy, groupId, 5500));
      expect(seen.members[0]).toMatchObject({ change: "changes", from: nextMonth, currentAmountCents: 4500, alreadySet: null });
      expect(seen.members[0]!.invoices!.map((item) => [item.month, item.before.amountCents, item.after.amountCents])).toEqual([
        [thisMonth.slice(0, 7), 4500, 4500],
        [nextMonth.slice(0, 7), 6500, 5500],
      ]);
      await setGroupMonthlyFee(fee(academy, groupId, 5500));
      const hers = (await money.assignments(ana)).map((item) => `${item.startsOn} ${item.amountCents}`);
      expect([...new Set(hers)].sort()).toEqual([`${thisMonth} 4500`, `${nextMonth} 5500`]);
    });

    it("a class she paused does not keep the wrong fee in the others; once invoiced, a rise leaves her as she is", async () => {
      const { academy, money, groupId, ana, friday } = await groupOfThree("one paused");
      await setGroupMonthlyFee(fee(academy, groupId, 50000));
      await db.execute(sql`update zaltyko.enrollments set status = 'paused' where athlete_id = ${ana}::uuid and class_template_id = ${friday}::uuid`);
      const payer = await money.family([ana]);
      const seen = await preview(fee(academy, groupId, 5000));
      expect(seen.members[0]).toMatchObject({ athleteId: ana, change: "corrected", from: monthStart(academy.today), currentAmountCents: 50000 });
      await setGroupMonthlyFee(fee(academy, groupId, 5000));
      expect((await money.assignments(ana)).map((item) => item.amountCents)).toEqual([5000, 5000]);
      expect((await money.issue(payer, academy.today.slice(0, 7))).invoice.totalAmountCents).toBe(5000);
      expect((await preview(fee(academy, groupId, 6000))).members[0]).toMatchObject({ change: "none", reason: "other_fee", currentAmountCents: 5000 });
    });

    it("corrects it too for who left the group this month, and is invoiced by it", async () => {
      const { academy, money, groupId, ana, bea } = await groupOfThree("left with it");
      const [lastMonth, thisMonth, nextMonth] = [-1, 0, 1].map((offset) => monthStart(academy.today, offset)) as [string, string, string];
      const first = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      await db.execute(sql`
        update zaltyko.enrollment_price_assignments set starts_on = ${lastMonth} where price_plan_id = ${first.pricePlanId}::uuid
          and enrollment_id in (select id from zaltyko.enrollments where athlete_id = ${ana}::uuid)
      `);
      await db.execute(sql`update zaltyko.price_plan_class_template_coverage set starts_on = ${lastMonth} where price_plan_id = ${first.pricePlanId}::uuid`);
      const payer = await money.family([ana]);
      await money.issue(payer, lastMonth.slice(0, 7));
      // A rise in force since day 1, typed wrong; then she moves to a group that costs 60.
      const wrong = await money.plan("Subida", 50000, (await academy.enrollments()).map((item) => item.classTemplateId).filter((id, index, all) => all.indexOf(id) === index), thisMonth);
      for (const item of (await academy.enrollments()).filter((row) => row.athleteId === ana)) await money.pay(item.id, wrong, thisMonth);
      await db.execute(sql`update zaltyko.groups set monthly_price_plan_id = ${wrong}::uuid where id = ${groupId}::uuid`);
      const target = await academy.group("Avanzado");
      const tuesday = await academy.classTemplate("Martes");
      await academy.link(target, tuesday);
      await setGroupMonthlyFee(fee(academy, target, 6000));
      await moveToGroup({ organizationId: academy.organizationId, athleteId: ana, fromGroupId: groupId, groupId: target, actor: academy.owner, idempotencyKey: commandKey() });

      const seen = await preview(fee(academy, groupId, 5000));
      const hers = seen.members.find((item) => item.athleteId === ana)!;
      expect(hers).toMatchObject({ change: "corrected", from: thisMonth, currentAmountCents: 50000 });
      if (!academy.today.endsWith("-01")) {
        expect(hers.invoices!.map((item) => [item.before.amountCents, item.after.amountCents])).toEqual([[50000, 5000], [6000, 6000]]);
      }
      await setGroupMonthlyFee(fee(academy, groupId, 5000));
      if (!academy.today.endsWith("-01")) expect((await money.issue(payer, thisMonth.slice(0, 7))).invoice.totalAmountCents).toBe(5000);
      expect(await money.quote(payer.familyId, nextMonth.slice(0, 7))).toMatchObject({ canIssue: true, totalAmountCents: 6000 });

      // Invoiced with it, or a real rise later: who is not in the group is not touched or listed.
      const rise = await preview(fee(academy, groupId, 5500));
      expect(rise.members.map((item) => item.athleteId)).not.toContain(academy.today.endsWith("-01") ? "" : ana);
      expect(rise.members.map((item) => item.athleteId)).toContain(bea);
    });

    it("counts from the month after the last one invoiced", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("invoiced ahead");
      const months = [0, 1, 2].map((offset) => monthStart(academy.today, offset)) as [string, string, string];
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const payer = await money.family([ana]);
      for (const month of months.slice(0, 2)) await money.issue(payer, month.slice(0, 7));
      const seen = await preview(fee(academy, groupId, 5000));
      expect(seen.members[0]).toMatchObject({ change: "changes", from: months[2], currentAmountCents: 4500 });
      expect(seen.members[0]!.invoices!.map((item) => item.after.amountCents)).toEqual([4500, 4500, 5000]);
    });

    it("if the rise was already invoiced in advance, the next one waits for the month after", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("in advance");
      const [thisMonth, nextMonth, later] = [0, 1, 2].map((offset) => monthStart(academy.today, offset)) as [string, string, string];
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const payer = await money.family([ana]);
      await money.issue(payer, thisMonth.slice(0, 7));
      await setGroupMonthlyFee(fee(academy, groupId, 5000));
      await money.issue(payer, nextMonth.slice(0, 7));
      const done = await setGroupMonthlyFee(fee(academy, groupId, 5500));
      expect(done.members[0]).toMatchObject({ change: "changes", from: later, currentAmountCents: 4500, alreadySet: { from: nextMonth, amountCents: 5000 } });
      const hers = (await money.assignments(ana)).map((item) => `${item.startsOn} ${item.amountCents}`);
      expect([...new Set(hers)].sort()).toEqual([`${thisMonth} 4500`, `${nextMonth} 5000`, `${later} 5500`]);
    });

    it("starts after a fee that already ended, corrects a paused class and leaves who pays elsewhere", async () => {
      const academy = await seedAcademy("edges", 2);
      const money = fees(academy);
      const groupId = await academy.group("Alevín");
      const [monday, friday] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Viernes")];
      for (const id of [monday, friday]) await academy.link(groupId, id);
      const old = await money.plan("Vieja", 3000, [monday]);
      const [ended, paused, away] = [await academy.athlete("Acabada"), await academy.athlete("Pausada"), await academy.athlete("Repartida")];
      for (const id of [ended, paused, away]) await academy.existingMembership(groupId, id);

      // Her old fee ended yesterday, or today is day 1 and it ended with last month.
      const enrollmentId = await money.enroll(ended, monday);
      await money.pay(enrollmentId, old);
      await db.execute(sql`update zaltyko.enrollment_price_assignments set ends_on = ${addDays(academy.today, -1)} where enrollment_id = ${enrollmentId}::uuid`);
      await db.execute(sql`update zaltyko.enrollments set price_plan_id = null where id = ${enrollmentId}::uuid`);
      const first = await setGroupMonthlyFee(fee(academy, groupId, 4500));
      expect(first.members.find((item) => item.athleteId === ended)).toMatchObject({ change: "starts", from: academy.today });

      // Both have the group's fee: one in a class she paused, the other also at another site.
      await money.pay(await money.enroll(paused, monday), first.pricePlanId, academy.today);
      await db.execute(sql`update zaltyko.enrollments set status = 'paused' where athlete_id = ${paused}::uuid`);
      await money.pay(await money.enroll(away, monday), first.pricePlanId, academy.today);
      const there = fees(academy, academy.locationIds[1]);
      await there.pay(await there.enroll(away, await academy.classTemplate("Lejos", { locationId: academy.locationIds[1] })), first.pricePlanId, academy.today);
      const second = await preview(fee(academy, groupId, 5000));
      expect(second.members.map((item) => [item.athleteId, item.change === "none" ? item.reason : item.change]).sort()).toEqual(
        [[ended, "corrected"], [paused, "corrected"], [away, "other_fee"]].sort()
      );
      expect(second.members.find((item) => item.athleteId === away)).toMatchObject({ currentAmountCents: null });
    });

    it("in two groups with no fees yet: the first fee is hers, and setting the second does not leave her stuck", async () => {
      const academy = await seedAcademy("two groups");
      const money = fees(academy);
      const [groupA, groupB] = [await academy.group("Base"), await academy.group("Refuerzo")];
      const [monday, friday, loose] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Viernes"), await academy.classTemplate("Suelta")];
      await academy.link(groupA, monday);
      await academy.link(groupB, friday);
      const ana = await academy.athlete("Ana");
      for (const id of [groupA, groupB]) await academy.existingMembership(id, ana);
      for (const id of [monday, friday, loose]) await money.enroll(ana, id);
      const payer = await money.family([ana]);

      const first = await setGroupMonthlyFee(fee(academy, groupA, 4000));
      expect(first.members[0]).toMatchObject({ change: "starts", classesWithoutFee: 2 });
      const second = await preview(fee(academy, groupB, 6000));
      expect(second.members[0]).toMatchObject({ change: "none", reason: "other_fee", currentAmountCents: 4000, classesWithoutFee: 1 });
      await setGroupMonthlyFee(fee(academy, groupB, 6000));
      expect((await money.assignments(ana)).map((item) => item.amountCents)).toEqual([4000, 4000]);

      // The class of neither group is still to be looked at, and the preview had said so.
      const month = academy.today.slice(0, 7);
      expect(second.members[0]!.invoices![0]!.after).toMatchObject({ state: "waits" });
      expect(await money.quote(payer.familyId, month)).toMatchObject({ canIssue: false });
      await db.execute(sql`update zaltyko.enrollments set status = 'completed', ends_on = ${academy.today} where class_template_id = ${loose}::uuid`);
      expect(await money.quote(payer.familyId, month)).toMatchObject({ canIssue: true, totalAmountCents: 4000 });
    });

    it("copies a fee that starts later from its own first day", async () => {
      const { academy, money, groupId, monday, friday } = await groupOfThree("own later");
      const lola = await academy.athlete("Lola");
      await academy.existingMembership(groupId, lola);
      const own = await money.plan("Suya", 3500, [monday]);
      const nextMonth = monthStart(academy.today, 1);
      await money.pay(await money.enroll(lola, monday), own, nextMonth);
      await money.enroll(lola, friday);
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      expect((await money.assignments(lola)).map((item) => [item.pricePlanId, item.amountCents, item.startsOn])).toEqual(Array(2).fill([own, 3500, nextMonth]));
    });

    it("leaves the fee of who is in the group but only in classes it no longer has", async () => {
      const { academy, money, groupId, monday, friday, ana } = await groupOfThree("unlinked");
      await setGroupMonthlyFee(fee(academy, groupId, 4500));
      const payer = await money.family([ana]);
      await db.execute(sql`update zaltyko.enrollments set status = 'completed', ends_on = ${academy.today} where athlete_id = ${ana}::uuid and class_template_id = ${friday}::uuid`);
      await db.execute(sql`delete from zaltyko.class_template_groups where class_template_id = ${monday}::uuid`);
      const done = await setGroupMonthlyFee(fee(academy, groupId, 5000));
      expect(done.members.find((item) => item.athleteId === ana)).toMatchObject({ change: "none", reason: "not_in_classes", currentAmountCents: 4500 });
      expect(await money.quote(payer.familyId, monthStart(academy.today, 1).slice(0, 7))).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
    });

    it("says when this month's invoice is already out", async () => {
      const { academy, money, groupId, ana } = await groupOfThree("out");
      const sister = await academy.athlete("Hermana");
      const other = await academy.classTemplate("Otra");
      await money.pay(await money.enroll(sister, other), await money.plan("Hermana", 3000, [other]));
      await db.execute(sql`update zaltyko.enrollments set status = 'paused' where athlete_id = ${ana}::uuid`);
      const payer = await money.family([sister, ana]);
      await money.issue(payer, academy.today.slice(0, 7));
      await db.execute(sql`update zaltyko.enrollments set status = 'active' where athlete_id = ${ana}::uuid`);
      const seen = await preview(fee(academy, groupId, 4500));
      const hers = (athleteId: string, seenNow: typeof seen) => seenNow.members.find((item) => item.athleteId === athleteId)!.invoices!;
      // It went out without her: this month nothing is charged for her.
      expect(hers(ana, seen).map((item) => item.after.state)).toEqual(["not_on_it", "goes_out"]);
      await academy.existingMembership(groupId, sister);
      expect(hers(sister, await preview(fee(academy, groupId, 4500)))[0]).toEqual({
        month: academy.today.slice(0, 7),
        before: { state: "issued", amountCents: 3000 },
        after: { state: "issued", amountCents: 3000 },
      });
    });

    it("repeats with the same key, and only one of two at once decides", async () => {
      const { academy, groupId } = await groupOfThree("repeat");
      const command = fee(academy, groupId, 4500);
      const first = await setGroupMonthlyFee(command);
      const after = await everything(academy);
      await expect(setGroupMonthlyFee(command)).resolves.toEqual({ ...first, replayed: true });
      expect(await everything(academy)).toEqual(after);
      await expect(setGroupMonthlyFee({ ...command, amountCents: 4600 })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

      const twins = await groupOfThree("at once");
      const both = await Promise.all([4500, 5000].map((cents) => setGroupMonthlyFee(fee(twins.academy, twins.groupId, cents))));
      // The second one saw the first: nobody ends with two fees at the same time.
      const { rows } = await db.execute(sql`
        select count(*)::int as n from zaltyko.enrollment_price_assignments a join zaltyko.enrollment_price_assignments b
          on b.organization_id = a.organization_id and b.enrollment_id = a.enrollment_id and b.id <> a.id
         and daterange(a.starts_on, a.ends_on, '[]') && daterange(b.starts_on, b.ends_on, '[]')
        where a.organization_id = ${twins.academy.organizationId}::uuid
      `);
      expect(rows[0]).toEqual({ n: 0 });
      expect(new Set(both.map((item) => item.pricePlanId)).size).toBe(2);
    });

    it("says why a group cannot have one, and refuses everybody else", async () => {
      const academy = await seedAcademy("who", 2);
      const empty = await academy.group("Sin clases");
      await expect(preview(fee(academy, empty, 4500))).rejects.toMatchObject({ status: 422, details: { reason: "group_without_classes" } });

      const groupId = await academy.group("Alevín");
      await academy.link(groupId, await academy.classTemplate("Lunes"));
      const manager = await academy.member("manager");
      const before = await everything(academy);
      for (const [who, actor] of Object.entries({ ...(await outsiders(academy, academy.locationIds[1])), manager })) {
        await expect(preview(fee(academy, groupId, 4500, { actor })), who).rejects.toMatchObject({ status: 403 });
        await expect(setGroupMonthlyFee(fee(academy, groupId, 4500, { actor })), who).rejects.toMatchObject({ status: 403 });
      }
      vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
      await expect(setGroupMonthlyFee(fee(academy, groupId, 4500))).rejects.toMatchObject({ status: 503 });
      expect(await everything(academy)).toEqual(before);
    });
  });

  describe("moving to another group", () => {
    const move = (academy: Academy, athleteId: string, fromGroupId: string, groupId: string, overrides: Record<string, unknown> = {}) => ({
      organizationId: academy.organizationId,
      athleteId,
      fromGroupId,
      groupId,
      actor: academy.owner,
      idempotencyKey: commandKey(),
      ...overrides,
    });
    const preview = ({ idempotencyKey: _key, ...command }: ReturnType<typeof move>) => previewGroupMove(command);

    /** Lucía pays A (45) in Monday. B (60) has Tuesday. Both groups may share a class. */
    async function twoGroups(label: string, options: { shared?: boolean; tuesdayPlaces?: number } = {}) {
      const academy = await seedAcademy(label);
      const money = fees(academy);
      const [monday, tuesday] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Martes", { capacity: options.tuesdayPlaces })];
      const [groupA, groupB] = [await academy.group("Base"), await academy.group("Avanzado")];
      await academy.link(groupA, monday);
      await academy.link(groupB, tuesday);
      const [planA, planB] = [await money.plan("A", 4500, [monday]), await money.plan("B", 6000, [tuesday])];
      const lucia = await academy.athlete("Lucía");
      await academy.existingMembership(groupA, lucia);
      const mondayId = await money.enroll(lucia, monday);
      await money.pay(mondayId, planA);
      let shared: string | null = null;
      if (options.shared) {
        shared = await academy.classTemplate("Viernes");
        for (const id of [groupA, groupB]) await academy.link(id, shared);
        await money.pay(await money.enroll(lucia, shared), planA);
      }
      await db.execute(sql`update zaltyko.groups set monthly_price_plan_id = ${planB}::uuid where id = ${groupB}::uuid`);
      const payer = await money.family([lucia]);
      return { academy, money, monday, tuesday, shared, groupA, groupB, planA, planB, lucia, payer, mondayId };
    }

    it("leaves one, joins the other with its fee, and this month goes out with her usual one", async () => {
      const { academy, money, monday, tuesday, groupA, groupB, planB, lucia, payer } = await twoGroups("move");
      const [lastMonth, thisMonth, nextMonth] = [-1, 0, 1].map((offset) => monthStart(academy.today, offset).slice(0, 7)) as [string, string, string];
      await money.issue(payer, lastMonth);
      const command = move(academy, lucia, groupA, groupB);

      const before = await everything(academy);
      const seen = await preview(command);
      expect(await everything(academy)).toEqual(before);
      const fee = { athleteId: lucia, source: "group", pricePlanId: planB, amountCents: 6000, currency: "EUR", classesWithoutFee: 0 };
      // On day 1 the new fee already counts this month.
      const firstMonth = academy.today.endsWith("-01") ? thisMonth : nextMonth;
      expect(seen).toEqual({
        athleteId: lucia,
        athleteName: "Lucía Prueba",
        fromGroupId: groupA,
        toGroupId: groupB,
        movesOn: academy.today,
        leaves: [{ classTemplateId: monday, name: "Lunes" }],
        keeps: [],
        joins: [{ classTemplateId: tuesday, name: "Martes", startsOn: academy.today, full: false }],
        leftWithoutClass: false,
        currentAmountCents: 4500,
        fee,
        feeFrom: firstMonth,
        canMove: true,
        groupFull: false,
        invoices: [
          { month: thisMonth, before: { state: "goes_out", amountCents: 4500 }, after: { state: "goes_out", amountCents: firstMonth === thisMonth ? 6000 : 4500 } },
          { month: nextMonth, before: { state: "goes_out", amountCents: 4500 }, after: { state: "goes_out", amountCents: 6000 } },
        ],
      });

      const { canMove: _can, groupFull: _full, invoices: _invoices, currentAmountCents: _current, ...planned } = seen;
      const done = await moveToGroup(command);
      expect(done).toEqual({ ...planned, membershipId: expect.any(String), replayed: false });
      expect((await academy.enrollments()).map((item) => [item.classTemplateId, item.status])).toEqual([[monday, "completed"], [tuesday, "active"]]);
      const { rows } = await db.execute(sql`
        select group_id::text as id, status::text, ends_on::text as "endsOn" from zaltyko.group_memberships
        where organization_id = ${academy.organizationId}::uuid order by starts_on
      `);
      expect(rows).toEqual([{ id: groupA, status: "ended", endsOn: academy.today }, { id: groupB, status: "active", endsOn: null }]);

      if (firstMonth === nextMonth) {
        expect(await money.quote(payer.familyId, thisMonth)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
      }
      expect(await money.quote(payer.familyId, nextMonth)).toMatchObject({ canIssue: true, totalAmountCents: 6000 });
    });

    it("says when the invoice will go out without her, or will wait", async () => {
      const { academy, money, groupA, lucia, payer } = await twoGroups("outlook");
      const later = await academy.group("Enero");
      await academy.link(later, await academy.classTemplate("Enero", { from: addDays(academy.today, 40) }));
      const quote = async (offset: number) => (await money.quote(payer.familyId, monthStart(academy.today, offset).slice(0, 7))) as { canIssue: boolean } | undefined;
      const command = move(academy, lucia, groupA, later);
      const seen = await preview(command);
      expect(seen).toMatchObject({ leftWithoutClass: false, canMove: true });
      expect(seen.invoices!.map((item) => item.before.state)).toEqual(["goes_out", "goes_out"]);
      expect(seen.invoices![0]!.after).toEqual({ state: "not_on_it", amountCents: null });
      await moveToGroup(command);
      expect(await quote(0)).toBeUndefined();

      // Without an invoice last month nobody can tell her usual fee (ADR-0034).
      const fresh = await twoGroups("no invoice before");
      const waiting = await preview(move(fresh.academy, fresh.lucia, fresh.groupA, fresh.groupB));
      if (!fresh.academy.today.endsWith("-01")) expect(waiting.invoices![0]!.after).toMatchObject({ state: "waits" });
    });

    it("says what she pays now, not today's price of the plan, and nothing when it is not one amount", async () => {
      const { academy, money, groupA, groupB, planA, lucia } = await twoGroups("pays now");
      const now = async () => (await preview(move(academy, lucia, groupA, groupB))).currentAmountCents;
      await db.execute(sql`update zaltyko.price_plans set amount_cents = 5200 where id = ${planA}::uuid`);
      expect(await now()).toBe(4500);
      const january = await academy.classTemplate("Enero", { from: addDays(academy.today, 20) });
      await academy.link(groupA, january);
      await money.enroll(lucia, january, { from: addDays(academy.today, 20) });
      expect(await now()).toBe(4500);
      const second = await academy.classTemplate("Jueves");
      await academy.link(groupA, second);
      await money.enroll(lucia, second);
      expect(await now()).toBeNull();
      await db.execute(sql`delete from zaltyko.class_template_groups where class_template_id = ${second}::uuid`);
      await db.execute(sql`update zaltyko.enrollment_price_assignments set starts_on = ${addDays(academy.today, 1)} where organization_id = ${academy.organizationId}::uuid`);
      expect(await now()).toBeNull();
    });

    it("does not send money to a manager, who can move her all the same", async () => {
      const { academy, groupA, groupB, lucia, planB } = await twoGroups("manager");
      const actor = await academy.member("manager", academy.locationIds[0]);
      const command = move(academy, lucia, groupA, groupB, { actor });
      for (const answer of [await preview(command), await moveToGroup(command), await moveToGroup(command)]) {
        for (const field of ["fee", "feeFrom", "invoices", "currentAmountCents"]) expect(answer).not.toHaveProperty(field);
        // A number, not those digits inside an id.
        expect(JSON.stringify(answer)).not.toMatch(/amountCents|:(4500|6000)\b/);
      }
      expect((await academy.enrollments()).at(-1)).toMatchObject({ status: "active", pricePlanId: planB });
    });

    it("refuses who has not started yet, and a class that ends today is not one to join", async () => {
      const { academy, groupA, groupB, tuesday, lucia } = await twoGroups("edges");
      await db.execute(sql`update zaltyko.class_templates set effective_to = ${academy.today} where id = ${tuesday}::uuid`);
      expect(await preview(move(academy, lucia, groupA, groupB))).toMatchObject({ joins: [], leftWithoutClass: true });
      await db.execute(sql`update zaltyko.group_memberships set starts_on = ${addDays(academy.today, 3)} where athlete_id = ${lucia}::uuid`);
      for (const attempt of [preview, moveToGroup]) {
        await expect(attempt(move(academy, lucia, groupA, groupB))).rejects.toMatchObject({ status: 409, details: { reason: "not_started" } });
      }
    });

    it("stays in the class both groups share, and keeps the fee it has", async () => {
      const { academy, monday, tuesday, shared, groupA, groupB, planA, lucia } = await twoGroups("shared", { shared: true });
      const done = await moveToGroup(move(academy, lucia, groupA, groupB));
      expect(done).toMatchObject({
        leaves: [{ classTemplateId: monday }],
        keeps: [{ classTemplateId: shared }],
        joins: [{ classTemplateId: tuesday }],
        fee: { source: "hers", pricePlanId: planA, amountCents: 4500 },
        feeFrom: null,
      });
      expect((await academy.enrollments()).filter((item) => item.status === "active").map((item) => item.classTemplateId).sort()).toEqual(
        [tuesday, shared!].sort()
      );
    });

    it("stays in a class that another group of hers has, and says when she ends with none", async () => {
      const { academy, monday, groupA, lucia } = await twoGroups("third");
      const [third, empty] = [await academy.group("Conjunto"), await academy.group("Vacío")];
      await academy.link(third, monday);
      await academy.existingMembership(third, lucia);
      expect(await preview(move(academy, lucia, groupA, empty))).toMatchObject({ leaves: [], keeps: [{ classTemplateId: monday }], leftWithoutClass: false, fee: null });

      const alone = await twoGroups("none");
      const nowhere = await alone.academy.group("Vacío");
      const done = await moveToGroup(move(alone.academy, alone.lucia, alone.groupA, nowhere));
      expect(done).toMatchObject({ leaves: [{ classTemplateId: alone.monday }], joins: [], leftWithoutClass: true, fee: null, feeFrom: null });
    });

    it("cancels a class of the old group she had not started yet", async () => {
      const { academy, money, groupA, groupB, lucia } = await twoGroups("not started");
      const from = addDays(academy.today, 20);
      const january = await academy.classTemplate("Enero", { from });
      await academy.link(groupA, january);
      const enrollmentId = await money.enroll(lucia, january, { from });
      await moveToGroup(move(academy, lucia, groupA, groupB));
      const { rows } = await db.execute(sql`select status::text, ends_on::text as "endsOn" from zaltyko.enrollments where id = ${enrollmentId}::uuid`);
      expect(rows[0]).toEqual({ status: "cancelled", endsOn: from });
    });

    it("moves nobody when a class or the group is full", async () => {
      const { academy, money, tuesday, groupA, groupB, lucia } = await twoGroups("full", { tuesdayPlaces: 1 });
      await money.enroll(await newcomer(academy, "Otra"), tuesday);
      const before = await everything(academy);
      expect(await preview(move(academy, lucia, groupA, groupB))).toMatchObject({ canMove: false, joins: [{ full: true }] });
      await expect(moveToGroup(move(academy, lucia, groupA, groupB))).rejects.toMatchObject({ code: "CAPACITY_FULL" });
      const tiny = await academy.group("Pequeño", { capacity: 1 });
      await academy.existingMembership(tiny, await academy.athlete("Ocupa"));
      expect(await preview(move(academy, lucia, groupA, tiny))).toMatchObject({ canMove: false, groupFull: true });
      await expect(moveToGroup(move(academy, lucia, groupA, tiny))).rejects.toMatchObject({ code: "GROUP_CAPACITY_FULL" });
      const after = (await everything(academy))!;
      expect([after.enrollments, after.events, after.audit]).toEqual([before!.enrollments, before!.events, before!.audit]);
    });

    it("repeats with the same key, and two at once move her only once", async () => {
      const { academy, groupA, groupB, lucia } = await twoGroups("repeat");
      const command = move(academy, lucia, groupA, groupB);
      const first = await moveToGroup(command);
      const after = await everything(academy);
      await expect(moveToGroup(command)).resolves.toEqual({ ...first, replayed: true });
      expect(await everything(academy)).toEqual(after);
      const third = await academy.group("Otro");
      await expect(moveToGroup({ ...command, groupId: third })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

      const twins = await twoGroups("at once");
      const target = await twins.academy.group("Tercero");
      const results = await Promise.allSettled([
        moveToGroup(move(twins.academy, twins.lucia, twins.groupA, twins.groupB)),
        moveToGroup(move(twins.academy, twins.lucia, twins.groupA, target)),
      ]);
      expect(results.map((item) => item.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { code: "NOT_FOUND" } });
    });

    describe("only leaving a group", () => {
      const leave = (academy: Academy, athleteId: string, groupId: string, overrides: Record<string, unknown> = {}) => ({
        organizationId: academy.organizationId, athleteId, groupId, actor: academy.owner, idempotencyKey: commandKey(), ...overrides,
      });
      const look = ({ idempotencyKey: _key, ...command }: ReturnType<typeof leave>) => previewGroupLeave(command);
      const open = async (academy: Academy) => (await academy.enrollments()).filter(({ status }) => status === "active").map((item) => item.classTemplateId);

      it("takes her out of its classes, says it with the invoice first, and repeats without doing it twice", async () => {
        const { academy, monday, shared, groupA, groupB, lucia } = await twoGroups("leave", { shared: true });
        await academy.existingMembership(groupB, lucia);
        const command = leave(academy, lucia, groupA);
        const before = await everything(academy);
        expect(await look(command)).toMatchObject({
          fromGroupId: groupA, toGroupId: null, leaves: [{ classTemplateId: monday }], keeps: [{ classTemplateId: shared }], joins: [],
          leftWithoutClass: false, fee: null, canMove: true, invoices: [{ before: { state: "goes_out" } }, { before: { state: "goes_out" } }],
        });
        expect(await everything(academy)).toEqual(before);
        await expect(leaveOneGroup(command)).resolves.toEqual({ athleteId: lucia, fromGroupId: groupA, movesOn: academy.today, replayed: false });
        expect(await open(academy)).toEqual([shared]);
        const after = await everything(academy);
        await expect(leaveOneGroup(command)).resolves.toMatchObject({ replayed: true });
        expect(await everything(academy)).toEqual(after);
        await expect(leaveOneGroup({ ...command, groupId: groupB })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
      });

      it("also when she is paused, and she can join it again the same day", async () => {
        const { academy, monday, groupA, lucia } = await twoGroups("leave paused");
        await db.execute(sql`update zaltyko.group_memberships set status = 'paused' where athlete_id = ${lucia}::uuid`);
        expect(await look(leave(academy, lucia, groupA))).toMatchObject({ leftWithoutClass: true });
        await leaveOneGroup(leave(academy, lucia, groupA));
        expect(await open(academy)).toEqual([]);
        await place(academy, groupA, lucia);
        await expect(place(academy, groupA, lucia)).rejects.toMatchObject({ status: 409 });
        expect(await open(academy)).toEqual([monday]);
      });

      it("also before she starts, with the classes she was going to have", async () => {
        const { academy, groupA, lucia } = await twoGroups("leave before");
        const from = addDays(academy.today, 10);
        await db.execute(sql`update zaltyko.group_memberships set starts_on = ${from} where athlete_id = ${lucia}::uuid`);
        await db.execute(sql`update zaltyko.enrollment_price_assignments set starts_on = ${from} where organization_id = ${academy.organizationId}::uuid`);
        await db.execute(sql`update zaltyko.enrollments set starts_on = ${from} where athlete_id = ${lucia}::uuid`);
        expect(await look(leave(academy, lucia, groupA))).toMatchObject({ movesOn: academy.today, leftWithoutClass: true });
        await leaveOneGroup(leave(academy, lucia, groupA));
        const { rows } = await db.execute(sql`select status::text, ends_on::text as "endsOn" from zaltyko.group_memberships where athlete_id = ${lucia}::uuid`);
        expect(rows).toEqual([{ status: "ended", endsOn: from }]);
        expect((await academy.enrollments()).map(({ status }) => status)).toEqual(["cancelled"]);
      });

      it("does not say she has no class when she trains in another site, whose manager still sees her", async () => {
        const academy = await seedAcademy("leave two sites", 2);
        const [here, there, lucia] = [await academy.group("Aquí"), await academy.group("Allí", { locationId: academy.locationIds[1] }), await academy.athlete("Lucía")];
        for (const id of [here, there]) await academy.existingMembership(id, lucia);
        const monday = await academy.classTemplate("Lunes", { locationId: academy.locationIds[1] });
        await fees(academy, academy.locationIds[1]).enroll(lucia, monday);
        expect(await look(leave(academy, lucia, here))).toMatchObject({ leftWithoutClass: false });
        const actor = await academy.member("manager", academy.locationIds[0]);
        await expect(look(leave(academy, lucia, here, { actor }))).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
        await db.execute(sql`insert into zaltyko.member_location_scopes (organization_id, member_id, location_id) values (${academy.organizationId}::uuid, ${actor.memberId}::uuid, ${academy.locationIds[1]}::uuid)`);
        await expect(leaveOneGroup(leave(academy, lucia, here, { actor }))).resolves.toMatchObject({ replayed: false });
      });

      it("refuses a stranger, a coach, another site, and a manager who would lose sight of her", async () => {
        const academy = await seedAcademy("leave sites", 2);
        const [here, near, lucia] = [await academy.group("Aquí"), await academy.group("Cerca"), await academy.athlete("Lucía")];
        await academy.existingMembership(here, lucia);
        for (const [who, actor] of Object.entries(await outsiders(academy, academy.locationIds[1]))) {
          for (const attempt of [look, leaveOneGroup]) {
            await expect(attempt(leave(academy, lucia, here, { actor })), who).rejects.toMatchObject({ status: expect.toSatisfy((status: number) => status === 403 || status === 404) });
          }
        }
        const actor = await academy.member("manager", academy.locationIds[0]);
        for (const attempt of [look, leaveOneGroup]) await expect(attempt(leave(academy, lucia, here, { actor }))).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
        await academy.existingMembership(near, lucia);
        expect(JSON.stringify(await look(leave(academy, lucia, here, { actor })))).not.toMatch(/amountCents|invoices/);
        await expect(leaveOneGroup(leave(academy, lucia, here, { actor }))).resolves.toMatchObject({ replayed: false });
        await expect(leaveOneGroup(leave(academy, lucia, here))).rejects.toMatchObject({ status: 404 });
      });
    });

    describe("leaving the club and coming back", () => {
      it("opens her record again, with no group, and she can join hers the same day", async () => {
        const { academy, monday, groupA, lucia } = await twoGroups("back");
        const locationId = academy.locationIds[0]!;
        const command = () => ({ organizationId: academy.organizationId, locationId, athleteId: lucia, idempotencyKey: commandKey(), actor: academy.owner });
        const active = async () => (await db.execute(sql`select is_active from zaltyko.athletes where id = ${lucia}::uuid`)).rows[0]!.is_active;
        await archiveOwnerAthlete({ ...command(), userId: academy.owner.userId });
        expect(await active()).toBe(false);

        for (const [who, actor] of Object.entries({ ...(await outsiders(academy)), manager: await academy.member("manager"), "admin of one site": await academy.member("admin", locationId) })) {
          await expect(returnOwnerAthlete({ ...command(), actor }), who).rejects.toMatchObject({ status: expect.toSatisfy((status: number) => status === 403 || status === 404) });
        }
        await expect(returnOwnerAthlete({ ...command(), locationId: (await seedAcademy("elsewhere")).locationIds[0]! })).rejects.toMatchObject({ status: 403 });
        const back = command();
        const both = await Promise.all([returnOwnerAthlete(back), returnOwnerAthlete(command())]);
        expect(both.map(({ replayed }) => replayed).sort()).toEqual([false, true]);
        await expect(returnOwnerAthlete(back)).resolves.toMatchObject({ replayed: true });
        expect(await active()).toBe(true);
        expect((await academy.enrollments()).map(({ status }) => status)).toEqual(["cancelled"]);
        await place(academy, groupA, lucia);
        await expect(place(academy, groupA, lucia)).rejects.toMatchObject({ status: 409 });
        expect((await academy.enrollments()).filter(({ status }) => status === "active").map((item) => item.classTemplateId)).toEqual([monday]);
      });

      it("does not let her in over the limit of the plan", async () => {
        const academy = await seedAcademy("back full");
        const gone = await academy.athlete("Vuelve");
        await db.execute(sql`update zaltyko.athletes set is_active = false where id = ${gone}::uuid`);
        for (let index = 0; index < 30; index += 1) await academy.athlete(`Relleno ${index}`);
        await expect(returnOwnerAthlete({ organizationId: academy.organizationId, locationId: academy.locationIds[0]!, athleteId: gone, idempotencyKey: commandKey(), actor: academy.owner })).rejects.toMatchObject({ code: "CAPACITY_FULL" });
        expect((await db.execute(sql`select is_active from zaltyko.athletes where id = ${gone}::uuid`)).rows[0]!.is_active).toBe(false);
      });
    });

    it("does not take the key of an ordinary join for a move", async () => {
      const { academy, groupA, groupB, lucia } = await twoGroups("key");
      const idempotencyKey = commandKey();
      await addGroupMembershipWithClasses({
        organizationId: academy.organizationId, groupId: groupB, athleteId: lucia, startsOn: academy.today, status: "active", idempotencyKey, actor: academy.owner,
      });
      await expect(moveToGroup(move(academy, lucia, groupA, groupB, { idempotencyKey }))).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    });

    it("refuses another site, another academy, a coach and who does not manage both groups", async () => {
      const academy = await seedAcademy("sites", 2);
      const [here, there] = [await academy.group("Aquí"), await academy.group("Allí", { locationId: academy.locationIds[1] })];
      const near = await academy.group("Cerca");
      const lucia = await academy.athlete("Lucía");
      await academy.existingMembership(here, lucia);
      const before = await everything(academy);
      await expect(moveToGroup(move(academy, lucia, here, there))).rejects.toMatchObject({ status: 409, details: { reason: "different_site" } });
      await expect(moveToGroup(move(academy, lucia, here, here))).rejects.toMatchObject({ status: 422 });
      await expect(moveToGroup(move(academy, await academy.athlete("Nadie"), here, near))).rejects.toMatchObject({ status: 404 });
      for (const [who, actor] of Object.entries(await outsiders(academy, academy.locationIds[1]))) {
        for (const attempt of [preview, moveToGroup]) {
          await expect(attempt(move(academy, lucia, here, near, { actor })), who).rejects.toMatchObject({ status: expect.toSatisfy((status: number) => status === 403 || status === 404) });
        }
      }
      const after = (await everything(academy))!;
      expect([after.memberships, after.events]).toEqual([before!.memberships, before!.events]);
      const manager = await academy.member("manager", academy.locationIds[0]);
      await expect(moveToGroup(move(academy, lucia, here, near, { actor: manager }))).resolves.toMatchObject({ toGroupId: near });
    });
  });

  describe("closing a class", () => {
    const close = (academy: Academy, classTemplateId: string, lastDay: string, overrides: Record<string, unknown> = {}) => ({
      organizationId: academy.organizationId,
      classTemplateId,
      lastDay,
      actor: academy.owner,
      idempotencyKey: commandKey(),
      ...overrides,
    });
    const preview = ({ idempotencyKey: _key, ...command }: ReturnType<typeof close>) => previewClassClosing(command);

    async function session(academy: Academy, classTemplateId: string, day: string, status = "scheduled", locationId = academy.locationIds[0]) {
      const id = randomUUID();
      await db.execute(sql`
        insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${id}::uuid, ${academy.organizationId}::uuid, ${locationId}::uuid, ${classTemplateId}::uuid, ${status},
          (${day}::date + time '17:00') at time zone 'Europe/Madrid', (${day}::date + time '18:00') at time zone 'Europe/Madrid')
      `);
      return id;
    }
    async function attended(academy: Academy, sessionId: string, enrollmentId: string, athleteId: string) {
      await db.execute(sql`
        insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
        values (${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${sessionId}::uuid, ${enrollmentId}::uuid,
          ${athleteId}::uuid, 'present', ${academy.owner.memberId}::uuid)
      `);
    }

    /** Ana only in this class; Bea in another with the same plan; Eva in another her plan leaves out. */
    async function classOfThree(label: string) {
      const academy = await seedAcademy(label);
      const money = fees(academy);
      const [closing, included, apart] = [await academy.classTemplate("Lunes"), await academy.classTemplate("Martes"), await academy.classTemplate("Jueves")];
      const plan = await money.plan("Cuota", 4500, [closing, included]);
      const [ana, bea, eva] = [await academy.athlete("Ana"), await academy.athlete("Bea"), await academy.athlete("Eva")];
      const pay = async (athleteId: string, classId: string) => {
        const id = await money.enroll(athleteId, classId);
        await money.pay(id, plan);
        return id;
      };
      const anaIn = await pay(ana, closing);
      for (const [who, where] of [[bea, closing], [bea, included], [eva, closing], [eva, apart]] as const) await pay(who, where);
      const payers = { ana: await money.family([ana]), bea: await money.family([bea]), eva: await money.family([eva]) };
      return { academy, money, closing, included, ana, bea, eva, anaIn, payers };
    }

    it("ends it, removes what was left of its timetable, and says what happens to each invoice", async () => {
      const { academy, money, closing, included, ana, bea, eva, payers } = await classOfThree("close");
      const lastDay = academy.today;
      const [month, next] = [0, 1].map((offset) => monthStart(lastDay, offset).slice(0, 7)) as [string, string];
      const kept = await session(academy, closing, lastDay);
      const removed = [await session(academy, closing, addDays(lastDay, 7)), await session(academy, closing, addDays(lastDay, 14))];
      const cancelled = await session(academy, closing, addDays(lastDay, 21), "cancelled");
      const elsewhere = await session(academy, included, addDays(lastDay, 7));
      const command = close(academy, closing, lastDay);

      const before = await everything(academy);
      const seen = await preview(command);
      expect(await everything(academy)).toEqual(before);
      expect(seen).toMatchObject({ className: "Lunes", lastDay, sessionsRemoved: 2 });
      expect(seen.listsNotTaken).toHaveLength(1);
      const goesOut = { state: "goes_out", amountCents: 4500 };
      const both = (after: { state: string; amountCents: number | null }) => [month, next].map((item) => ({ month: item, before: goesOut, after }));
      expect(seen.gymnasts).toEqual([
        { athleteId: ana, athleteName: "Ana Prueba", leftWithoutClass: true, invoices: both({ state: "not_on_it", amountCents: null }) },
        { athleteId: bea, athleteName: "Bea Prueba", leftWithoutClass: false, invoices: both(goesOut) },
        { athleteId: eva, athleteName: "Eva Prueba", leftWithoutClass: false, invoices: both({ state: "waits", amountCents: null }) },
      ]);

      const gymnasts = seen.gymnasts.map(({ invoices: _invoices, ...item }) => item);
      await expect(closeClass(command)).resolves.toEqual({ ...seen, gymnasts, replayed: false });
      const state = await db.execute(sql`
        select id::text, status::text, cancellation_reason as reason from zaltyko.sessions where organization_id = ${academy.organizationId}::uuid
      `);
      const byId = new Map(state.rows.map((row) => [row.id, [row.status, row.reason]]));
      expect(byId.get(kept)).toEqual(["scheduled", null]);
      expect(removed.map((id) => byId.get(id))).toEqual(Array(2).fill(["cancelled", SLOT_CHANGED]));
      expect(byId.get(cancelled)).toEqual(["cancelled", null]);
      expect(byId.get(elsewhere)).toEqual(["scheduled", null]);
      expect((await academy.enrollments()).filter((item) => item.classTemplateId === closing).map((item) => item.status)).toEqual(Array(3).fill("completed"));

      // The preview told the truth about this month's invoices.
      expect(await money.quote(payers.ana.familyId, month)).toBeUndefined();
      expect(await money.quote(payers.bea.familyId, month)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
      expect(await money.quote(payers.eva.familyId, month)).toMatchObject({ canIssue: false });
    });

    it("an invoice already out does not change, and who changes class goes on with her usual fee", async () => {
      const { academy, money, closing, included, ana, payers } = await classOfThree("invoiced");
      const month = academy.today.slice(0, 7);
      await money.issue(payers.ana, monthStart(academy.today, -1).slice(0, 7));
      await money.issue(payers.bea, month);
      expect((await preview(close(academy, closing, academy.today))).gymnasts.map((item) => item.invoices![0]!.after.state)).toEqual([
        "not_on_it",
        "issued",
        "waits",
      ]);
      await closeClass(close(academy, closing, academy.today));
      expect(await invoices(academy)).toBe(2);

      const group = await academy.group("Martes");
      await academy.link(group, included);
      await join(academy, group, await (async () => {
        await academy.existingMembership(await academy.group("Suya"), ana);
        return ana;
      })(), academy.today);
      if (!academy.today.endsWith("-01")) {
        expect(await money.quote(payers.ana.familyId, month)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
      }
    });

    it("on a past day also removes the classes since then, unless a list was taken", async () => {
      const { academy, closing, ana, anaIn } = await classOfThree("past");
      const lastDay = addDays(academy.today, -5);
      const since = await session(academy, closing, addDays(academy.today, -2));
      const before = await everything(academy);
      const records = async (day: string) => {
        const id = await session(academy, closing, day);
        await attended(academy, id, anaIn, ana);
        return id;
      };
      const onTheDay = await records(lastDay);
      const seen = await preview(close(academy, closing, lastDay));
      expect(seen).toMatchObject({ sessionsRemoved: 1, listsNotTaken: [] });
      expect(seen.gymnasts[0]!.invoices!.map((item) => item.month)).toEqual([
        ...new Set([lastDay.slice(0, 7), academy.today.slice(0, 7), monthStart(academy.today, 1).slice(0, 7)]),
      ]);
      const later = await records(addDays(academy.today, -3));
      for (const attempt of [preview, closeClass]) {
        await expect(attempt(close(academy, closing, lastDay))).rejects.toMatchObject({ status: 409, details: { reason: "lists_taken_after", lastTakenOn: addDays(academy.today, -3) } });
      }
      expect((await everything(academy))!.enrollments).toEqual(before!.enrollments);

      const done = await closeClass(close(academy, closing, addDays(academy.today, -3)));
      expect(done.sessionsRemoved).toBe(1);
      const { rows } = await db.execute(sql`select id::text, status::text from zaltyko.sessions where organization_id = ${academy.organizationId}::uuid`);
      const byId = new Map(rows.map((row) => [row.id, row.status]));
      expect([since, onTheDay, later].map((id) => byId.get(id))).toEqual(["cancelled", "scheduled", "scheduled"]);
    });

    it("cancels who was going to start later or only asked for a place", async () => {
      const { academy, money, closing } = await classOfThree("later");
      const [soon, asked] = [await academy.athlete("Pronto"), await academy.athlete("Pide")];
      const from = addDays(academy.today, 10);
      await money.enroll(soon, closing, { from });
      await money.enroll(asked, closing, { status: "pending" });
      await closeClass(close(academy, closing, academy.today));
      const states = new Map((await academy.enrollments()).map((item) => [item.athleteId, item.status]));
      expect([states.get(soon), states.get(asked)]).toEqual(["cancelled", "cancelled"]);
    });

    it("can end before a pause that came later, and nobody joins it on its last day", async () => {
      const { academy, closing, ana, anaIn } = await classOfThree("paused");
      const groupId = await academy.group("Alevín");
      await academy.link(groupId, closing);
      await academy.existingMembership(groupId, ana);
      await db.execute(sql`update zaltyko.enrollments set status = 'paused' where id = ${anaIn}::uuid`);
      await db.execute(sql`
        insert into zaltyko.enrollment_pauses (organization_id, enrollment_id, starts_on)
        values (${academy.organizationId}::uuid, ${anaIn}::uuid, ${addDays(academy.today, -1)})
      `);
      await expect(closeClass(close(academy, closing, addDays(academy.today, -5)))).resolves.toMatchObject({ replayed: false });

      const today = await classOfThree("last day");
      const group = await today.academy.group("Alevín");
      await today.academy.link(group, today.closing);
      await today.academy.existingMembership(group, today.ana);
      await closeClass(close(today.academy, today.closing, today.academy.today));
      const proposal = await previewGroupClassEnrollments({ organizationId: today.academy.organizationId, groupId: group, actor: today.academy.owner });
      expect(proposal.enrollments).toEqual([]);
      const joined = await join(today.academy, group, await newcomer(today.academy, "Nueva"), today.academy.today);
      expect(joined.enrollments).toEqual([]);
    });

    it("an invoice that is out stays out for who ends in no class", async () => {
      const { academy, money, closing, ana, payers } = await classOfThree("out");
      await money.issue(payers.ana, academy.today.slice(0, 7));
      const seen = await preview(close(academy, closing, academy.today));
      const hers = seen.gymnasts.find((item) => item.athleteId === ana)!;
      expect(hers.invoices!.map((item) => item.after)).toEqual([{ state: "issued", amountCents: 4500 }, { state: "not_on_it", amountCents: null }]);
    });

    it("lists every month since the last day", async () => {
      const { academy, closing } = await classOfThree("months");
      const lastDay = monthStart(academy.today, -2);
      const seen = await preview(close(academy, closing, lastDay));
      expect(seen.gymnasts[0]!.invoices!.map((item) => item.month)).toEqual([-2, -1, 0, 1].map((offset) => monthStart(academy.today, offset).slice(0, 7)));
    });

    it("does not send invoices to a manager", async () => {
      const { academy, closing } = await classOfThree("closing manager");
      const actor = await academy.member("manager", academy.locationIds[0]);
      const answer = await preview(close(academy, closing, academy.today, { actor }));
      expect(answer.gymnasts).toHaveLength(3);
      expect(JSON.stringify(answer)).not.toMatch(/invoices|amountCents/);
    });

    it("refuses a day it cannot be closed on", async () => {
      const { academy, closing } = await classOfThree("days");
      const reason = (lastDay: string) => preview(close(academy, closing, lastDay)).then(() => null, (error) => [error.status, error.details?.reason]);
      expect(await reason(addDays(academy.today, 1))).toEqual([422, "last_day_in_future"]);
      expect(await reason("2026-08-31")).toEqual([422, "last_day_before_start"]);
      await closeClass(close(academy, closing, academy.today));
      expect(await reason(academy.today)).toEqual([409, "already_closed"]);
    });

    it("repeats with the same key, and two at once close it only once", async () => {
      const { academy, closing } = await classOfThree("repeat");
      const command = close(academy, closing, academy.today);
      const first = await closeClass(command);
      const after = await everything(academy);
      await expect(closeClass(command)).resolves.toEqual({ ...first, replayed: true });
      expect(await everything(academy)).toEqual(after);
      await expect(closeClass({ ...command, lastDay: addDays(academy.today, -1) })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

      const twins = await classOfThree("at once");
      const results = await Promise.allSettled([1, 2].map(() => closeClass(close(twins.academy, twins.closing, twins.academy.today))));
      expect(results.map((item) => item.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { details: { reason: "already_closed" } } });
    });

    it("does not tell who manages one site about a class at another", async () => {
      const academy = await seedAcademy("two sites", 2);
      const [here, there] = [await academy.classTemplate("Aquí"), await academy.classTemplate("Allí", { locationId: academy.locationIds[1] })];
      const ana = await academy.athlete("Ana");
      await fees(academy).enroll(ana, here);
      await fees(academy, academy.locationIds[1]).enroll(ana, there);
      const manager = await academy.member("manager", academy.locationIds[0]);
      expect((await preview(close(academy, here, academy.today, { actor: manager }))).gymnasts).toMatchObject([{ athleteId: ana, leftWithoutClass: true }]);
    });

    it("refuses another academy, another site and a coach; a manager of the site can", async () => {
      const academy = await seedAcademy("close who", 2);
      const classId = await academy.classTemplate("Lunes");
      const before = await everything(academy);
      for (const [who, actor] of Object.entries(await outsiders(academy, academy.locationIds[1]))) {
        const status = who === "manager of another site" ? 404 : 403;
        await expect(preview(close(academy, classId, academy.today, { actor })), who).rejects.toMatchObject({ status });
        await expect(closeClass(close(academy, classId, academy.today, { actor })), who).rejects.toMatchObject({ status });
      }
      vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
      await expect(closeClass(close(academy, classId, academy.today))).rejects.toMatchObject({ status: 503 });
      vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
      expect(await everything(academy)).toEqual(before);
      const manager = await academy.member("manager", academy.locationIds[0]);
      await expect(closeClass(close(academy, classId, academy.today, { actor: manager }))).resolves.toMatchObject({ gymnasts: [], replayed: false });
    });
  });
});
