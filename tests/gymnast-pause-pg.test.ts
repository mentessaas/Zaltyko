import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { readSessionRosters } from "@/modules/attendance/application/owner-today-attendance";
import { changeGymnastPause, previewGymnastPause } from "@/modules/groups/application/gymnast-pause-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

describe.skipIf(!disposablePgEnabled)("a gymnast who stops coming some weeks, on disposable PostgreSQL", { timeout: 30_000 }, () => {
  beforeEach(() => {
    assertDisposablePostgres();
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
  });

  async function training(label: string, sites = 1) {
    const academy = await seedAcademy(label, sites);
    const money = fees(academy);
    const monday = await academy.classTemplate("Lunes");
    const plan = await money.plan("Cuota", 4500, [monday]);
    const base = await academy.group("Base");
    await academy.link(base, monday);
    const lucia = await academy.athlete("Lucía");
    await academy.existingMembership(base, lucia);
    const enrollmentId = await money.enroll(lucia, monday);
    await money.pay(enrollmentId, plan);
    const payer = await money.family([lucia]);
    const ask = (to: "pause" | "back", extra: Record<string, unknown> = {}) => ({ organizationId: academy.organizationId, athleteId: lucia, to, actor: academy.owner, ...extra });
    return { academy, money, monday, base, lucia, enrollmentId, payer, ask };
  }
  const states = async (athleteId: string) =>
    (await db.execute(sql`
      select (select string_agg(status::text, ',' order by id) from zaltyko.group_memberships where athlete_id = ${athleteId}::uuid) as groups,
             (select string_agg(status::text, ',' order by starts_on, id) from zaltyko.enrollments where athlete_id = ${athleteId}::uuid) as classes`)).rows[0];
  async function session(academy: Academy, classId: string, day: number) {
    const id = randomUUID();
    await db.execute(sql`insert into zaltyko.sessions (id, organization_id, location_id, class_template_id, status, starts_at, ends_at)
      values (${id}::uuid, ${academy.organizationId}::uuid, ${academy.locationIds[0]}::uuid, ${classId}::uuid, 'scheduled',
        (${addDays(academy.today, day)}::date + time '17:00') at time zone 'Europe/Madrid', (${addDays(academy.today, day)}::date + time '18:00') at time zone 'Europe/Madrid')`);
    return id;
  }

  it("pauses everything at once with the fee said first, and goes on with the same", async () => {
    const { academy, money, lucia, payer, ask } = await training("PAUSE");
    const month = academy.today.slice(0, 7);
    const seen = await previewGymnastPause(ask("pause"));
    expect(seen).toMatchObject({ to: "pause", groups: ["Base"], classes: ["Lunes"], invoices: [{ months: [
      { month, before: { state: "goes_out", amountCents: 4500 }, after: { state: "not_on_it" } },
      { before: { state: "goes_out" }, after: { state: "not_on_it" } },
    ] }] });
    expect(await states(lucia)).toEqual({ groups: "active", classes: "active" });

    const command = { ...ask("pause"), idempotencyKey: commandKey() };
    await expect(changeGymnastPause(command)).resolves.toEqual({ athleteId: lucia, to: "pause", replayed: false });
    expect(await states(lucia)).toEqual({ groups: "paused", classes: "paused" });
    await expect(changeGymnastPause(command)).resolves.toMatchObject({ replayed: true });
    await expect(changeGymnastPause({ ...command, to: "back" })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    await expect(changeGymnastPause({ ...ask("pause"), idempotencyKey: commandKey() })).rejects.toMatchObject({ status: 404 });
    expect(await money.quote(payer.familyId, month)).toBeUndefined();

    expect(await previewGymnastPause(ask("back"))).toMatchObject({ invoices: [{ months: [{ after: { state: "goes_out", amountCents: 4500 } }, { after: { state: "goes_out", amountCents: 4500 } }] }] });
    await changeGymnastPause({ ...ask("back"), idempotencyKey: commandKey() });
    expect(await states(lucia)).toEqual({ groups: "active", classes: "active" });
    expect(await money.quote(payer.familyId, month)).toMatchObject({ canIssue: true, totalAmountCents: 4500 });
  });

  it("does not ask for her in the lists of the days she was away", async () => {
    const { academy, monday, lucia, enrollmentId, ask } = await training("AWAY");
    const [before, away, today] = [await session(academy, monday, -9), await session(academy, monday, -3), await session(academy, monday, 0)];
    await changeGymnastPause({ ...ask("pause"), idempotencyKey: commandKey() });
    expect(await readSessionRosters(academy.organizationId, [today])).toEqual([]);
    await db.execute(sql`update zaltyko.enrollment_pauses set starts_on = ${addDays(academy.today, -6)} where enrollment_id = ${enrollmentId}::uuid`);
    await changeGymnastPause({ ...ask("back"), idempotencyKey: commandKey() });
    expect((await readSessionRosters(academy.organizationId, [before, away, today])).map(({ session_id, athlete_id }) => [session_id, athlete_id])).toEqual([[before, lucia], [today, lucia]]);
  });

  it("goes on only with what is still there", async () => {
    const { academy, money, monday, lucia, ask } = await training("ENDED");
    const friday = await academy.classTemplate("Viernes");
    await money.enroll(lucia, friday);
    await changeGymnastPause({ ...ask("pause"), idempotencyKey: commandKey() });
    await db.execute(sql`update zaltyko.class_templates set effective_to = ${addDays(academy.today, -1)} where id = ${monday}::uuid`);
    expect(await previewGymnastPause(ask("back"))).toMatchObject({ groups: ["Base"], classes: ["Viernes"] });
  });

  it("is for who manages her site, says no money to a manager, and nobody else", async () => {
    const { academy, lucia, ask } = await training("WHO", 2);
    const other = await seedAcademy("WHO OTHER");
    for (const actor of [other.owner, await academy.member("coach", academy.locationIds[0])]) {
      for (const attempt of [previewGymnastPause(ask("pause", { actor })), changeGymnastPause({ ...ask("pause", { actor }), idempotencyKey: commandKey() })]) await expect(attempt).rejects.toMatchObject({ status: 403 });
    }
    await expect(previewGymnastPause(ask("pause", { actor: await academy.member("manager", academy.locationIds[1]) }))).rejects.toMatchObject({ status: 404 });
    const manager = await academy.member("manager", academy.locationIds[0]);
    expect(await previewGymnastPause(ask("pause", { actor: manager }))).not.toHaveProperty("invoices");
    await changeGymnastPause({ ...ask("pause", { actor: manager }), idempotencyKey: commandKey() });
    expect(await states(lucia)).toEqual({ groups: "paused", classes: "paused" });
  });
});
