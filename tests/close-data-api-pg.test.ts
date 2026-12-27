import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";

/** The candidate without its own begin and commit: everything here is rolled back, so no other suite notices. */
const candidate = () =>
  readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261227120000_close_data_api_candidate.sql"), "utf8").replace(
    /^(begin|commit);$/gm,
    ""
  );

const READABLE = ["billing_invoices", "classes", "memberships", "notifications", "plans", "profiles"];

describe.skipIf(!disposablePgEnabled)("the data API of Supabase on disposable PostgreSQL", () => {
  const club = { tenant: randomUUID(), academy: randomUUID(), owner: randomUUID(), parent: randomUUID() };
  let client: Client;

  /** Asks as the browser does: the public key, and a session or none. */
  async function as(who: string | null, query: string) {
    await client.query("savepoint person");
    try {
      // Both shapes: `auth.uid()` of an older Supabase reads the second.
      await client.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [
        JSON.stringify(who ? { sub: who, role: "authenticated" } : { role: "anon" }),
        who ?? "",
      ]);
      await client.query(`set local role ${who ? "authenticated" : "anon"}`);
      return (await client.query(query)).rows;
    } finally {
      await client.query("rollback to savepoint person");
    }
  }

  beforeAll(async () => {
    assertDisposablePostgres();
    client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
    await client.connect();
    await client.query("begin");
    for (const [user, role] of [[club.owner, "owner"], [club.parent, "parent"]] as const) {
      await client.query("insert into auth.users (id, email) values ($1, $2)", [user, `ci-data-api-${user}@example.invalid`]);
      await client.query("delete from public.profiles where user_id = $1", [user]);
      await client.query("insert into public.profiles (user_id, role, tenant_id, can_login) values ($1, $2, $3, true)", [user, role, club.tenant]);
    }
    await client.query(
      `insert into public.academies (id, tenant_id, owner_id, name, academy_type, country, is_public)
       select $1, $2, id, 'CI data API', 'ritmica', 'ES', true from public.profiles where user_id = $3`,
      [club.academy, club.tenant, club.owner]
    );
    await client.query("grant select, update on public.audit_logs to authenticated");
    await client.query("insert into public.audit_logs (tenant_id, action, module) values ($1, 'ci.data-api', 'ci')", [club.tenant]);
  });
  afterAll(async () => {
    await client?.query("rollback");
    await client?.end();
  });

  it("was open: a parent read a row that is only for whoever runs the club", async () => {
    expect(await as(club.parent, "select action from public.audit_logs")).toEqual([{ action: "ci.data-api" }]);
  });

  it("closes, and can be repeated", async () => {
    await client.query(candidate());
    await client.query(candidate());
    await expect(as(club.parent, "select action from public.audit_logs")).rejects.toThrow(/permission denied/);
    await expect(as(club.parent, "update public.audit_logs set action = 'x'")).rejects.toThrow(/permission denied/);
  });

  it("leaves nothing to write, and only six tables to read", async () => {
    const { rows } = await client.query(
      `select r.role, c.relname, has_table_privilege(r.role, c.oid, 'select') as reads,
              has_table_privilege(r.role, c.oid, 'insert, update, delete, truncate, references, trigger')
                or has_any_column_privilege(r.role, c.oid, 'insert, update, references') as writes
       from pg_class c cross join (values ('anon'), ('authenticated')) r(role)
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')`
    );
    expect(rows.filter((row) => row.writes)).toEqual([]);
    expect(rows.filter((row) => row.reads && row.role === "anon")).toEqual([]);
    expect(rows.filter((row) => row.reads).map((row) => row.relname).sort()).toEqual(READABLE);
  });

  it("shows nothing of a club without a session, and no private column with one", async () => {
    await expect(as(null, "select name from public.academies")).rejects.toThrow(/permission denied/);
    expect(await as(club.owner, `select name, status from public.academies where id = '${club.academy}'`)).toHaveLength(1);
    for (const column of ["stripe_secret_key", "stripe_webhook_secret", "tax_id", "fraud_hold_reason_notes", "contact_email"]) {
      await expect(as(club.owner, `select ${column} from public.academies`)).rejects.toThrow(/permission denied/);
    }
  });

  it("shows each person their own profile", async () => {
    expect(await as(club.parent, "select user_id from public.profiles")).toEqual([{ user_id: club.parent }]);
  });

  it("starts closed for a table created later by the owner", async () => {
    await client.query("savepoint later");
    await client.query("set local role postgres");
    await client.query("create table public.ci_created_later (id int)");
    await client.query("reset role");
    const { rows } = await client.query(
      "select has_table_privilege('authenticated', 'public.ci_created_later', 'select') as reads, has_table_privilege('anon', 'public.ci_created_later', 'insert') as writes"
    );
    await client.query("rollback to savepoint later");
    expect(rows).toEqual([{ reads: false, writes: false }]);
  });
});
