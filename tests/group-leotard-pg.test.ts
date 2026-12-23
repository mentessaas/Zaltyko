import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { exportCanonicalAcademyData } from "@/modules/data-rights/application/canonical-academy-return";
import { isGroupLeotardAvailable, setGroupLeotard } from "@/modules/groups/application/group-leotard-service";
import { createOperationalGroup, getOwnerGroupsPageData } from "@/modules/groups/application/group-management-service";
import { LEOTARD_CUTS } from "@/modules/groups/domain/group-leotard";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** Runs the candidate file as it is, with its own begin and commit. */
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
  readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261223120000_group_leotard_candidate.sql"), "utf8");
const pgCode = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: { code?: string; cause?: { code?: string } }) => error.cause?.code ?? error.code
  );

describe.skipIf(!disposablePgEnabled)("group leotard on disposable PostgreSQL", () => {
  let academy: Academy;
  let applied = false;
  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("leotard", 2);
  });
  afterAll(async () => {
    if (applied) await run("alter table zaltyko.groups drop column color, drop column leotard_cut");
  });

  const red = { color: "#d11a57", cut: "v" } as const;
  const change = (groupId: string, overrides: Record<string, unknown> = {}) =>
    setGroupLeotard({
      organizationId: academy.organizationId,
      groupId,
      leotard: red,
      idempotencyKey: commandKey(),
      actor: academy.owner,
      ...overrides,
    });
  const create = async (overrides: Record<string, unknown> = {}) => {
    const programId = randomUUID();
    await db.execute(sql`
      insert into zaltyko.programs (id, organization_id, name, status, kind, activity_key)
      values (${programId}::uuid, ${academy.organizationId}::uuid, ${`Baile ${programId}`}, 'active', 'complementary_activity', 'dance')
    `);
    return {
      organizationId: academy.organizationId,
      locationId: academy.locationIds[0]!,
      programId,
      name: "Base 1",
      capacity: null,
      idempotencyKey: commandKey(),
      actor: academy.owner,
      ...overrides,
    };
  };
  const leotards = async () =>
    new Map(
      (await getOwnerGroupsPageData({ userId: academy.owner.userId, organizationId: academy.organizationId })).groups.map(
        (group) => [group.id, group.leotard]
      )
    );

  it("without the columns: groups read as not chosen, plain groups still work and choosing answers 503", async () => {
    expect(await isGroupLeotardAvailable()).toBe(false);
    const plain = await createOperationalGroup(await create());
    expect((await leotards()).get(plain.id)).toEqual({ color: null, cut: null });
    const before = await academy.counts();
    await expect(change(plain.id)).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE", status: 503 });
    await expect(createOperationalGroup(await create({ leotard: red }))).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE" });
    expect(await academy.counts()).toEqual(before);
    expect((await leotards()).size).toBe(1);
  });

  it("applies the candidate once, and refuses a second time", async () => {
    await run(candidate());
    applied = true;
    expect(await isGroupLeotardAvailable()).toBe(true);
    expect(await pgCode(run(candidate()))).toBe("P0001");
    const table = await db.execute(sql`
      select relrowsecurity and relforcerowsecurity as forced from pg_class where oid = 'zaltyko.groups'::regclass
    `);
    expect(table.rows[0]).toEqual({ forced: true });
  });

  it("creates and changes a leotard, repeats the same request safely and keeps the trace", async () => {
    const command = await create({ leotard: { color: "#D11A57", cut: "gems" } });
    const group = await createOperationalGroup(command);
    expect((await createOperationalGroup(command)).id).toBe(group.id);
    await expect(createOperationalGroup({ ...command, leotard: red })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect((await leotards()).get(group.id)).toEqual({ color: "#d11a57", cut: "gems" });

    const key = commandKey();
    await change(group.id, { leotard: { color: "#08754a", cut: "diag" }, idempotencyKey: key });
    await change(group.id, { leotard: { color: "#08754a", cut: "diag" }, idempotencyKey: key });
    await expect(change(group.id, { idempotencyKey: key })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect((await leotards()).get(group.id)).toEqual({ color: "#08754a", cut: "diag" });
    const audit = await db.execute(sql`
      select before, after from zaltyko.audit_log where target_id = ${group.id}::uuid and action = 'group.leotard_changed'
    `);
    expect(audit.rows).toEqual([
      { before: { color: "#d11a57", cut: "gems" }, after: { color: "#08754a", cut: "diag" } },
    ]);
    await change(group.id, { leotard: { color: null, cut: null } });
    expect((await leotards()).get(group.id)).toEqual({ color: null, cut: null });
  });

  it("accepts every cut of the design and nothing else, also in the database", async () => {
    const groupId = await academy.group("Cortes");
    for (const cut of LEOTARD_CUTS) await change(groupId, { leotard: { color: "#0868b8", cut } });
    for (const leotard of [{ color: "red", cut: "v" }, { color: "#fff", cut: "v" }, { color: "#0868b8", cut: "zigzag" }]) {
      await expect(change(groupId, { leotard })).rejects.toThrow();
    }
    const raw = (column: "color" | "leotard_cut", value: string) =>
      pgCode(db.execute(sql`update zaltyko.groups set ${sql.identifier(column)} = ${value} where id = ${groupId}::uuid`));
    expect([await raw("color", "red"), await raw("color", "#D11A57"), await raw("leotard_cut", "zigzag")]).toEqual(["23514", "23514", "23514"]);
  });

  it("is for direction with access to the group's site, inside the academy", async () => {
    const other = await seedAcademy("leotard other");
    const groupId = await academy.group("Permisos");
    const elsewhere = await academy.member("manager", academy.locationIds[1]);
    await expect(change(groupId, { actor: await academy.member("coach") })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(change(groupId, { actor: elsewhere })).rejects.toMatchObject({ code: "LOCATION_SCOPE_DENIED" });
    await expect(change(groupId, { actor: other.owner })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(change(await other.group("Ajeno"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await leotards()).get(groupId)).toEqual({ color: null, cut: null });
    await change(groupId, { actor: await academy.member("manager", academy.locationIds[0]) });
    expect((await leotards()).get(groupId)).toEqual(red);
  });

  it("travels in the academy's full export", async () => {
    const bundle = JSON.parse(
      (await exportCanonicalAcademyData({ organizationId: academy.organizationId, userId: academy.owner.userId })).body
    );
    expect(bundle.data.groups.find((row: { name: string }) => row.name === "Permisos")).toMatchObject({ color: "#d11a57", leotard_cut: "v" });
  });
});
