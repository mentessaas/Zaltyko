import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { setGroupFee } from "@/modules/groups/application/group-fee-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";
import { getClubNextSteps } from "@/modules/owner-dashboard/application/club-next-step";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { listGroupFees } from "@/modules/owner-directory/application/group-fees";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { fees } from "./helpers/fee-fixture";
import { type Actor, commandKey, seedAcademy } from "./helpers/group-class-fixture";

/** The candidate as it is, with its own begin and commit. */
async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

describe.skipIf(!disposablePgEnabled)("what each group pays, on disposable PostgreSQL", { timeout: 20_000 }, () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let applied = false;
  const scopeOf = (actor: Actor, locationId?: string, organizationId = academy.organizationId) =>
    resolveOwnerScope({ userId: actor.userId, organizationId, locationId });
  const read = async (actor = academy.owner, locationId?: string) =>
    (await listGroupFees(await scopeOf(actor, locationId)))!.groups.map(({ name, gymnasts, hasClasses, fee, needsReview }) => ({ name, gymnasts, hasClasses, fee, needsReview }));

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("CUOTAS DE GRUPO", 2);
  });
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    if (applied) await run("alter table zaltyko.groups drop column monthly_price_plan_id");
  });

  it("is not there without the column or with the switch off", async () => {
    const column = await db.execute(sql`
      select 1 from information_schema.columns
      where table_schema = 'zaltyko' and table_name = 'groups' and column_name = 'monthly_price_plan_id'
    `);
    if (column.rows.length === 0) {
      expect(await listGroupFees(await scopeOf(academy.owner))).toBeNull();
      expect(await getClubNextSteps(await scopeOf(academy.owner))).not.toContain("cuotas");
      await run(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql"), "utf8"));
      applied = true;
    }
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    expect(await listGroupFees(await scopeOf(academy.owner))).toBeNull();
  });

  it("tells a group with its fee from one without, without classes, or with a class added since", async () => {
    const [base, mini, sur] = [
      await academy.group("Base"), await academy.group("Mini"), await academy.group("Sur", { locationId: academy.locationIds[1] }),
    ];
    const lesson = await academy.classTemplate("Lunes");
    await academy.link(base, lesson);
    await academy.existingMembership(base, await academy.athlete("Alma"));
    await academy.existingMembership(base, await academy.athlete("Noa"), "2026-09-01", "ended");
    // One attendance list is what makes Hoy offer a next step.
    const [athlete, org, site] = [await academy.athlete("Vera"), sql`${academy.organizationId}::uuid`, sql`${academy.locationIds[0]}::uuid`];
    await db.execute(sql`
      with enrolled as (
        insert into zaltyko.enrollments (organization_id, location_id, athlete_id, class_template_id, status, starts_on, source)
        values (${org}, ${site}, ${athlete}::uuid, ${lesson}::uuid, 'active', '2026-09-01', 'owner') returning id
      ), given as (
        insert into zaltyko.sessions (organization_id, location_id, class_template_id, status, starts_at, ends_at)
        values (${org}, ${site}, ${lesson}::uuid, 'scheduled', now() - interval '2 hours', now() - interval '1 hour') returning id
      )
      insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
      select ${org}, ${site}, given.id, enrolled.id, ${athlete}::uuid, 'present', ${academy.owner.memberId}::uuid from given, enrolled
    `);
    const without = { fee: null, needsReview: false };
    expect(await read()).toEqual([
      { name: "Base", gymnasts: 1, hasClasses: true, ...without }, { name: "Mini", gymnasts: 0, hasClasses: false, ...without }, { name: "Sur", gymnasts: 0, hasClasses: false, ...without },
    ]);
    expect(await getClubNextSteps(await scopeOf(academy.owner))).toContain("cuotas");

    const plan = await fees(academy).plan("Base", 4500, [lesson]);
    await setGroupFee({ organizationId: academy.organizationId, groupId: base, pricePlanId: plan, idempotencyKey: commandKey(), actor: academy.owner });
    expect((await read())[0]).toMatchObject({ fee: { amountCents: 4500, currency: "EUR" }, needsReview: false });
    expect(await getClubNextSteps(await scopeOf(academy.owner))).not.toContain("cuotas");

    // Covered today, but not the whole of the first month of who joins: as the join itself decides.
    const coverage = (change: ReturnType<typeof sql>) =>
      db.execute(sql`update zaltyko.price_plan_class_template_coverage set ${change} where price_plan_id = ${plan}::uuid`);
    await coverage(sql`ends_on = current_date`);
    expect((await read())[0]).toMatchObject({ needsReview: true });
    await coverage(sql`ends_on = null`);
    expect((await read())[0]).toMatchObject({ needsReview: false });

    await academy.link(base, await academy.classTemplate("Martes"));
    expect((await read())[0]).toMatchObject({ fee: { amountCents: 4500 }, needsReview: true });
    expect(await read(academy.owner, academy.locationIds[1])).toMatchObject([{ name: "Sur" }]);
    expect([mini, sur]).toHaveLength(2);
  });

  it("shows an administrator of one site only hers, and nothing of the club next door", async () => {
    const admin = await academy.member("admin", academy.locationIds[1]);
    expect(await read(admin)).toMatchObject([{ name: "Sur" }]);
    const other = await seedAcademy("CUOTAS DE GRUPO VECINA");
    expect((await listGroupFees(await scopeOf(other.owner, undefined, other.organizationId)))!.groups).toEqual([]);
  });
});
