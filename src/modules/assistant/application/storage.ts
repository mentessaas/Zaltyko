import { randomUUID } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { resolveEffectiveOrganizationEntitlement } from "@/modules/saas-billing/application/entitlement-service";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import {
  ASSISTANT_ACADEMY_COST_MICROS,
  ASSISTANT_BUDGET_MICROS,
  ASSISTANT_MONTHLY_USES,
  ASSISTANT_TOOLS,
  assistantTerms,
  isAssistantOn,
  type AssistantOutcome,
  type AssistantPool,
  type AssistantRefusal,
  type AssistantStatus,
  type AssistantTool,
} from "../domain/assistant";

/**
 * What the assistant writes down: who accepted it, how much is used, and one
 * line before and one after every call. Never a text, a name or the id of a
 * gymnast. Needs the candidate
 * docs/deployment/candidates/20261224160000_assistant_candidate.sql, which
 * waits for Elvis's authorization.
 */
export const ASSISTANT_STORAGE = {
  "zaltyko.assistant_settings": [
    "accepted_at", "accepted_by_member_id", "accepted_version", "cost_micros", "month", "organization_id", "suspended_at", "updated_at", "uses",
  ],
  "zaltyko_domain_private.assistant_budget": ["cost_micros", "month", "pool"],
} as const satisfies Record<string, readonly string[]>;

const unavailable = () => new OperationalError("FEATURE_NOT_AVAILABLE", "El ayudante todavía no está disponible.", 503);

const tables = Object.entries(ASSISTANT_STORAGE);
const each = (check: (table: string, columns: readonly string[]) => SQL) =>
  sql.join(tables.map(([table, columns]) => check(table, columns)), sql` and `);
const relation = (table: string) => sql.raw(`'${table}'`);

export async function isAssistantStorageAvailable(client: DatabaseClient): Promise<boolean> {
  const result = await client.execute(sql`
    select case when ${each((table) => sql`to_regclass(${relation(table)}) is not null`)} then
      ${each(
        (table, columns) => sql`(select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
          where table_schema || '.' || table_name = ${table}) = ${sql.raw(`array[${columns.map((name) => `'${name}'`).join(",")}]::text[]`)}`
      )}
      and ${each((table) => sql`(select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid=to_regclass(${relation(table)}))`)}
      and ${each(
        (table) => sql`not coalesce((select bool_or(has_table_privilege(r.oid, ${relation(table)}, 'SELECT,INSERT,UPDATE,DELETE'))
          from pg_roles r where r.rolname in ('anon','authenticated')), false)`
      )}
    else false end as available`);
  return (result.rows[0] as { available?: unknown } | undefined)?.available === true;
}

/** For the page: without flag, key and tables, the assistant does not exist. */
export async function isAssistantAvailable(client: DatabaseClient = db): Promise<boolean> {
  if (!isAssistantOn()) return false;
  try {
    return await isAssistantStorageAvailable(client);
  } catch {
    return false;
  }
}

/** Drizzle writes the values of a failed statement in its message: nothing of that leaves this file. */
async function transaction<T>(work: (tx: TransactionClient) => Promise<T>): Promise<T> {
  if (!isAssistantOn()) throw unavailable();
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '3s'`);
      if (!(await isAssistantStorageAvailable(tx))) throw unavailable();
      return work(tx);
    });
  } catch (error) {
    if (error instanceof OperationalError) throw error;
    throw unavailable();
  }
}

/** Codes and numbers. A text cannot get in by mistake: `strict` refuses what is not here. */
const auditSchema = z
  .object({
    useId: z.guid(),
    tool: z.enum(ASSISTANT_TOOLS),
    provider: z.enum(["bedrock-eu", "anthropic"]).optional(),
    model: z.string().regex(/^[a-z0-9.-]{3,60}$/u).optional(),
    outcome: z.enum(["proposed", "nothing", "rejected_output", "model_failed", "withdrawn"]).optional(),
    reason: z
      .enum(["role", "not_accepted", "suspended", "academy_cap", "budget", "academy_closed", "access_changed", "health_data"])
      .optional(),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    costMicros: z.number().int().nonnegative().optional(),
  })
  .strict();
type AuditMetadata = z.input<typeof auditSchema>;

async function writeAudit(
  client: DatabaseClient,
  input: { organizationId: string; userId: string; action: string; metadata: Record<string, unknown>; providerRequestId?: string | null }
) {
  await client.execute(sql`insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type, request_id, metadata)
    values (${input.organizationId}::uuid, ${input.userId}::uuid, ${input.action}, 'assistant',
      ${input.providerRequestId?.slice(0, 100) ?? null}, ${JSON.stringify(input.metadata)}::jsonb)`);
}

const audit = (
  client: DatabaseClient,
  who: { organizationId: string; userId: string },
  action: "assistant.requested" | "assistant.finished" | "assistant.refused",
  metadata: AuditMetadata,
  providerRequestId?: string | null
) => writeAudit(client, { ...who, action, metadata: auditSchema.parse(metadata), providerRequestId });

/** A refusal decided before anything was reserved. It must be written: without the line, no answer either. */
export async function recordRefusal(scope: OwnerScope, userId: string, tool: AssistantTool, reason: AssistantRefusal): Promise<void> {
  await transaction((tx) =>
    audit(tx, { organizationId: scope.organization.id, userId }, "assistant.refused", { useId: randomUUID(), tool, reason })
  );
}

/** A question of the buttons: no model and no cost, but the same switch and the same record. */
export async function recordButton(scope: OwnerScope, userId: string, tool: AssistantTool): Promise<AssistantRefusal | null> {
  const who = { organizationId: scope.organization.id, userId };
  return transaction(async (tx) => {
    const settings = await readSettings(tx, who.organizationId, thisMonth(new Date()), false);
    const reason = !settings?.accepted ? "not_accepted" : settings.suspended ? "suspended" : null;
    await audit(tx, who, reason ? "assistant.refused" : "assistant.finished", {
      useId: randomUUID(),
      tool,
      ...(reason ? { reason } : { outcome: "proposed" as const, costMicros: 0 }),
    });
    return reason;
  });
}

const thisMonth = (now: Date) => `${now.toISOString().slice(0, 7)}-01`;

type SettingsRow = {
  accepted: boolean;
  suspended: boolean;
  same_month: boolean;
  uses: number;
  cost_micros: string | number;
};

const readSettings = async (client: DatabaseClient, organizationId: string, month: string, lock: boolean) =>
  (
    await client.execute(sql`select accepted_at is not null and accepted_version = ${assistantTerms()} as accepted,
        suspended_at is not null as suspended, month = ${month}::date as same_month, uses, cost_micros
      from zaltyko.assistant_settings where organization_id = ${organizationId}::uuid ${lock ? sql`for update` : sql``}`)
  ).rows[0] as SettingsRow | undefined;

export async function getAssistantStatus(organizationId: string, now = new Date()): Promise<AssistantStatus> {
  return transaction(async (tx) => {
    const row = await readSettings(tx, organizationId, thisMonth(now), false);
    return {
      accepted: row?.accepted === true,
      suspended: row?.suspended === true,
      uses: row?.same_month ? Number(row.uses) : 0,
      limit: ASSISTANT_MONTHLY_USES,
    };
  });
}

export type Reservation = {
  useId: string;
  organizationId: string;
  userId: string;
  tool: AssistantTool;
  month: string;
  pool: AssistantPool;
  worstMicros: number;
};

/**
 * Everything that has to be true for a call, checked again with the rows
 * locked, and the most it can cost set apart. The purse goes first, always, so
 * two calls never wait for each other in a circle. The locks end here: nothing
 * is held while the model answers. A call that never comes back stays charged.
 */
export async function reserveUse(input: {
  scope: OwnerScope;
  userId: string;
  tool: AssistantTool;
  worstMicros: number;
}): Promise<{ ok: true; reservation: Reservation } | { ok: false; reason: AssistantRefusal }> {
  const { scope, userId, tool, worstMicros } = input;
  const organizationId = scope.organization.id;
  // The clock of now, not of when she pressed: at midnight of the last day a late request must not bring back the old month.
  const now = new Date();
  const month = thisMonth(now);
  const who = { organizationId, userId };
  return transaction(async (tx) => {
    const useId = randomUUID();
    const refuse = async (reason: AssistantRefusal) => {
      await audit(tx, who, "assistant.refused", { useId, tool, reason });
      return { ok: false as const, reason };
    };
    const { source } = await resolveEffectiveOrganizationEntitlement(tx, organizationId, now);
    const pool: AssistantPool = source === "stripe_subscription" || source === "contract" ? "paid" : "free";
    await tx.execute(sql`insert into zaltyko_domain_private.assistant_budget (month, pool) values (${month}::date, ${pool}) on conflict do nothing`);
    const spent = Number(
      (
        await tx.execute(sql`select cost_micros from zaltyko_domain_private.assistant_budget where month = ${month}::date and pool = ${pool} for update`)
      ).rows[0]!.cost_micros
    );
    const settings = await readSettings(tx, organizationId, month, true);
    if (!settings?.accepted) return refuse("not_accepted");
    if (settings.suspended) return refuse("suspended");

    const seat = (
      await tx.execute(sql`select o.status::text as status, m.role::text as role, m.location_scope_mode::text as mode,
          (${scope.selectedLocationId}::uuid is null or m.location_scope_mode = 'all' or exists (
            select 1 from zaltyko.member_location_scopes s
            where s.organization_id = m.organization_id and s.member_id = m.id and s.location_id = ${scope.selectedLocationId}::uuid
          )) as has_site
        from zaltyko.organizations o
        left join zaltyko.organization_members m on m.organization_id = o.id and m.id = ${scope.member.id}::uuid
          and m.user_id = ${userId}::uuid and m.status = 'active'
        where o.id = ${organizationId}::uuid`)
    ).rows[0] as { status: string; role: string | null; mode: string | null; has_site: boolean } | undefined;
    if (!seat || !["trial", "active"].includes(seat.status)) return refuse("academy_closed");
    if (seat.role !== scope.member.role || seat.mode !== scope.member.locationScopeMode || !seat.has_site) return refuse("access_changed");

    const uses = settings.same_month ? Number(settings.uses) : 0;
    const cost = settings.same_month ? Number(settings.cost_micros) : 0;
    if (uses >= ASSISTANT_MONTHLY_USES || cost + worstMicros > ASSISTANT_ACADEMY_COST_MICROS) return refuse("academy_cap");
    if (spent + worstMicros > ASSISTANT_BUDGET_MICROS[pool]) return refuse("budget");

    await tx.execute(sql`update zaltyko_domain_private.assistant_budget set cost_micros = cost_micros + ${worstMicros}
      where month = ${month}::date and pool = ${pool}`);
    await tx.execute(sql`update zaltyko.assistant_settings
      set month = ${month}::date, uses = ${uses + 1}, cost_micros = ${cost + worstMicros}, updated_at = now()
      where organization_id = ${organizationId}::uuid`);
    // Before the text leaves: if this line cannot be written, nothing is sent.
    await audit(tx, who, "assistant.requested", { useId, tool, costMicros: worstMicros });
    return { ok: true, reservation: { useId, organizationId, userId, tool, month, pool, worstMicros } };
  });
}

export type Spent = {
  provider: "bedrock-eu" | "anthropic";
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  requestId: string | null;
};

/** The second line, and the change back. Says whether the academy still wants the assistant. */
export async function finishUse(reservation: Reservation, outcome: AssistantOutcome, spent: Spent | null): Promise<{ stillAccepted: boolean }> {
  const { organizationId, userId, month, pool, worstMicros, useId, tool } = reservation;
  return transaction(async (tx) => {
    // Without an answer nobody knows what it cost: the whole reservation stays charged.
    const cost = spent ? Math.min(spent.costMicros, worstMicros) : worstMicros;
    await tx.execute(sql`update zaltyko_domain_private.assistant_budget set cost_micros = greatest(cost_micros - ${worstMicros - cost}, 0)
      where month = ${month}::date and pool = ${pool}`);
    await tx.execute(sql`update zaltyko.assistant_settings set cost_micros = greatest(cost_micros - ${worstMicros - cost}, 0), updated_at = now()
      where organization_id = ${organizationId}::uuid and month = ${month}::date`);
    const settings = await readSettings(tx, organizationId, month, false);
    const stillAccepted = settings?.accepted === true && !settings.suspended;
    await audit(
      tx,
      { organizationId, userId },
      "assistant.finished",
      {
        useId,
        tool,
        outcome: stillAccepted ? outcome : "withdrawn",
        costMicros: cost,
        ...(spent
          ? { provider: spent.provider, model: spent.model, inputTokens: spent.inputTokens, outputTokens: spent.outputTokens }
          : {}),
      },
      spent?.requestId
    );
    return { stillAccepted };
  });
}

/** Only the owner says yes for the academy; the text and its version are the ones on the screen. */
export async function acceptAssistant(scope: OwnerScope, userId: string, version: string): Promise<void> {
  if (scope.member.role !== "owner") {
    throw new OperationalError("FORBIDDEN", "Solo la propiedad de la academia puede encender el ayudante.", 403);
  }
  if (version !== assistantTerms()) {
    throw new OperationalError("VERSION_CONFLICT", "Las condiciones del ayudante han cambiado. Recarga la página y léelas otra vez.", 409);
  }
  const organizationId = scope.organization.id;
  await transaction(async (tx) => {
    await tx.execute(sql`insert into zaltyko.assistant_settings (organization_id, accepted_at, accepted_by_member_id, accepted_version)
      values (${organizationId}::uuid, now(), ${scope.member.id}::uuid, ${version})
      on conflict (organization_id) do update
        set accepted_at = now(), accepted_by_member_id = excluded.accepted_by_member_id, accepted_version = excluded.accepted_version, updated_at = now()`);
    await writeAudit(tx, { organizationId, userId, action: "assistant.accepted", metadata: { version } });
  });
}

/** Turning it off never needs the owner to be there: administration with every site can too. */
export async function withdrawAssistant(scope: OwnerScope, userId: string): Promise<void> {
  const { role, locationScopeMode } = scope.member;
  if (role !== "owner" && !(role === "admin" && locationScopeMode === "all")) {
    throw new OperationalError("FORBIDDEN", "Solo la propiedad o la administración pueden apagar el ayudante.", 403);
  }
  const organizationId = scope.organization.id;
  await transaction(async (tx) => {
    await tx.execute(sql`update zaltyko.assistant_settings
      set accepted_at = null, accepted_by_member_id = null, accepted_version = null, updated_at = now()
      where organization_id = ${organizationId}::uuid`);
    await writeAudit(tx, { organizationId, userId, action: "assistant.withdrawn", metadata: {} });
  });
}
