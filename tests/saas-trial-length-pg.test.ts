import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

/** The candidate without its own begin and commit: everything here is rolled back, so no other suite notices. */
const candidate = readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261227220000_trial_30_days_candidate.sql"), "utf8").replace(
  /^(begin|commit);$/gm,
  ""
);
const GUARD = "select pg_get_functiondef('zaltyko.guard_organization_saas_trial()'::regprocedure) as body";

describe.skipIf(!disposablePgEnabled)("the length of the free trial on disposable PostgreSQL", () => {
  let client: Client;

  /** What a new club gets, whatever dates it asks for. */
  async function daysOfANewTrial() {
    const { organizationId, owner } = await seedAcademy("PRUEBA DE 30 DIAS");
    const { rows } = await client.query(
      `insert into zaltyko.organization_saas_trials
         (organization_id, started_by_member_id, idempotency_key, request_hash, ends_at, cooldown_ends_at)
       select $1, m.id, $3, repeat('a', 64), now() + interval '900 days', now() + interval '901 days'
       from zaltyko.organization_members m where m.organization_id = $1 and m.user_id = $2
       returning extract(epoch from (ends_at - started_at)) / 86400 as days, cooldown_ends_at > started_at + interval '11 months' as once_a_year`,
      [organizationId, owner.userId, `ci-trial-${randomUUID()}`]
    );
    return { days: Number(rows[0].days), onceAYear: rows[0].once_a_year };
  }

  beforeAll(async () => {
    assertDisposablePostgres();
    client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
    await client.connect();
    await client.query("begin");
  });
  afterAll(async () => {
    await client?.query("rollback");
    await client?.end();
  });

  it("is 30 days, once a year, and only that number changes in the guard", async () => {
    const before = (await client.query(GUARD)).rows[0].body as string;
    await client.query(candidate);
    const after = (await client.query(GUARD)).rows[0].body as string;

    expect(after).toBe(before.replace("interval '7 days'", "interval '30 days'"));
    expect(await daysOfANewTrial()).toEqual({ days: 30, onceAYear: true });
  });

  it("can be repeated, and stops before a guard it does not know", async () => {
    const once = (await client.query(GUARD)).rows[0].body as string;
    await client.query(candidate);
    expect((await client.query(GUARD)).rows[0].body).toBe(once);

    await client.query("savepoint other");
    await client.query(once.replace("interval '30 days'", "interval '14 days'"));
    await expect(client.query(candidate)).rejects.toThrow("not the expected one");
    await client.query("rollback to savepoint other");
  });
});
