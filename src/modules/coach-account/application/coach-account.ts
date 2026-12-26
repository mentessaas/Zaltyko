import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import {
  COACH_PLANS_MAX,
  COACH_TERMS_VERSION,
  coachAccountSchema,
  isCoachAccountFlagOn,
  planMinutes,
  saveCoachPlanSchema,
  type CoachAccount,
  type CoachPlan,
  type CoachPlanSummary,
} from "@/modules/coach-account/domain/coach-account";
import { findLinkableCatalogElement, getCatalogLinkView } from "@/modules/element-library/application/catalog-reads";
import { elementLibraryUnavailable, isElementLibraryAvailable } from "@/modules/element-library/application/storage";
import {
  BLOCK_CATALOG_LINK_MISMATCH_MESSAGE,
  blockCatalogTarget,
  normalizeTemplateBlock,
  parseStoredTemplateBlocks,
  type PlanDiscipline,
  type TemplateBlock,
} from "@/modules/session-plans/domain/session-plan";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * The account of a coach and her plans (ADR-0036). It needs the flag
 * ZALTYKO_COACH_ACCOUNT_ENABLED and the candidate
 * docs/deployment/candidates/20261224170000_coach_accounts_candidate.sql,
 * which waits for Elvis's authorization. Without both there is no such account.
 *
 * Every function takes the user of the session and every statement filters by
 * it: a plan of somebody else is a plan that does not exist.
 */
export const COACH_ACCOUNT_TABLES = {
  coach_accounts: [
    "accepted_at",
    "country_code",
    "created_at",
    "disciplines",
    "display_name",
    "revision",
    "suspended_at",
    "terms_version",
    "updated_at",
    "user_id",
    "zone",
  ],
  coach_plans: [
    "blocks",
    "client_request_id",
    "created_at",
    "focus",
    "id",
    "note",
    "revision",
    "title",
    "updated_at",
    "user_id",
  ],
} as const;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function rows<Row>(client: DatabaseClient, statement: SQL): Promise<Row[]> {
  return (await client.execute(statement)).rows as unknown as Row[];
}

/** The exact candidate: columns, forced RLS and no access for direct clients. */
export async function areTablesExact(client: DatabaseClient, tables: Record<string, readonly string[]>): Promise<boolean> {
  for (const [table, columns] of Object.entries(tables)) {
    const name = `zaltyko.${table}`;
    const wanted = sql.raw(`array[${columns.map((column) => `'${column}'`).join(",")}]::text[]`);
    const [row] = await rows<{ available?: unknown }>(
      client,
      sql`
      select case when to_regclass(${name}) is null then false else
        (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
          where table_schema='zaltyko' and table_name=${table}) = ${wanted}
        and (select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid=to_regclass(${name}))
        and not coalesce((select bool_or(has_table_privilege(r.oid, ${name}, 'SELECT,INSERT,UPDATE,DELETE'))
          from pg_roles r where r.rolname in ('anon','authenticated')), false)
      end as available`
    );
    if (row?.available !== true) return false;
  }
  return true;
}

export const isCoachAccountStorageAvailable = (client: DatabaseClient = db): Promise<boolean> =>
  areTablesExact(client, COACH_ACCOUNT_TABLES);

let known: { available: boolean; until: number } | null = null;

/** For the entry and the menus of everybody: not knowing means there is no such account. */
export async function isCoachAccountAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isCoachAccountFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await isCoachAccountStorageAvailable(), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("coach_account.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

export function unavailable(): OperationalError {
  return new OperationalError("FEATURE_NOT_AVAILABLE", "Tu cuenta no está disponible ahora mismo. Inténtalo más tarde.", 503);
}

/**
 * Who of these was stopped by the super admin, which only marks the old profile
 * and does not end a session. Never inside a transaction: it takes another
 * connection, and it may ask for a table that is not there.
 */
export async function suspendedAmong(userIds: readonly string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  try {
    const found = await rows<{ user_id: string }>(
      db,
      sql`select user_id::text from public.profiles where (is_suspended or not can_login)
        and user_id in (${sql.join(userIds.map((id) => sql`${id}::uuid`), sql`,`)})`
    );
    return new Set(found.map(({ user_id }) => user_id));
  } catch (error) {
    // A database without the old tables has nobody stopped there. Anything else is not an answer.
    const { code, cause } = error as { code?: unknown; cause?: { code?: unknown } };
    if (["42P01", "42703"].includes(String(code ?? cause?.code))) return new Set();
    throw error;
  }
}

const isPersonSuspended = async (userId: string): Promise<boolean> => (await suspendedAmong([userId])).has(userId);

/** Before anything else, and outside any transaction: the feature is there and nobody has stopped this person. */
export async function assertCoachAccountAvailable(userId: string): Promise<void> {
  if (!(await isCoachAccountAvailable())) throw unavailable();
  if (await isPersonSuspended(userId)) throw stopped();
}

export function stopped(): OperationalError {
  return new OperationalError("COACH_ACCOUNT_SUSPENDED", "Tu espacio está parado. Escríbenos y lo miramos.", 403);
}

function planNotFound(): OperationalError {
  return new OperationalError("NOT_FOUND", "No encontramos ese plan.", 404);
}

export function changedElsewhere(): OperationalError {
  return new OperationalError("VERSION_CONFLICT", "Lo has cambiado en otro sitio. Vuelve a abrirlo para no pisar nada.", 409);
}

/* ------------------------------------------------------------------------ */
/* The account                                                               */
/* ------------------------------------------------------------------------ */

type AccountRow = {
  display_name: string;
  disciplines: string[];
  country_code: string;
  zone: string | null;
  revision: number;
};

const toAccount = (row: AccountRow): CoachAccount => ({
  displayName: row.display_name,
  disciplines: row.disciplines as PlanDiscipline[],
  countryCode: row.country_code,
  zone: row.zone,
  revision: Number(row.revision),
});

async function readAccount(
  client: DatabaseClient,
  userId: string,
  forUpdate = false
): Promise<(CoachAccount & { suspended: boolean }) | null> {
  const [row] = await rows<AccountRow & { suspended: boolean }>(
    client,
    sql`select display_name, disciplines, country_code, zone, revision, suspended_at is not null as suspended
      from zaltyko.coach_accounts where user_id=${userId}::uuid ${forUpdate ? sql`for update` : sql``}`
  );
  return row ? { ...toAccount(row), suspended: row.suspended } : null;
}

export type CoachEntry = { state: "none" } | { state: "suspended" } | { state: "open"; account: CoachAccount };

/**
 * For the pages and for the door that everybody goes through. Without the
 * feature, or if the database does not answer, there is no such account and
 * each one enters as always.
 */
export async function findCoachEntry(userId: string): Promise<CoachEntry> {
  if (!(await isCoachAccountAvailable())) return { state: "none" };
  try {
    if (await isPersonSuspended(userId)) return { state: "suspended" };
    const found = await readAccount(db, userId);
    if (!found) return { state: "none" };
    const { suspended, ...account } = found;
    return suspended ? { state: "suspended" } : { state: "open", account };
  } catch (error) {
    logger.error("coach_account.entry_failed", error instanceof Error ? error : undefined);
    return { state: "none" };
  }
}

/** For every read and write of what is hers. */
export async function requireCoachAccount(client: DatabaseClient, userId: string, forUpdate = false): Promise<CoachAccount> {
  const found = await readAccount(client, userId, forUpdate);
  if (!found) throw new OperationalError("COACH_ACCOUNT_REQUIRED", "Todavía no tienes tu espacio de entrenadora.", 403);
  const { suspended, ...account } = found;
  if (suspended) throw stopped();
  return account;
}

export async function saveCoachAccount(userId: string, input: unknown): Promise<CoachAccount> {
  const account = coachAccountSchema.parse(input);
  await assertCoachAccountAvailable(userId);
  const disciplines = sql.raw(`array[${account.disciplines.map((one) => `'${one}'`).join(",")}]::text[]`);
  if (account.expectedRevision === null) {
    if (account.acceptedTerms !== COACH_TERMS_VERSION) {
      throw new OperationalError("COACH_TERMS_NOT_ACCEPTED", "Las condiciones han cambiado. Recarga la página y vuelve a aceptarlas.", 409);
    }
    const [created] = await rows<AccountRow>(
      db,
      sql`insert into zaltyko.coach_accounts (user_id, display_name, disciplines, country_code, zone, terms_version)
        values (${userId}::uuid, ${account.displayName}, ${disciplines}, ${account.countryCode}, ${account.zone},
          ${account.acceptedTerms})
        on conflict (user_id) do nothing
        returning display_name, disciplines, country_code, zone, revision`
    );
    // The second tap on "Empezar" finds what the first one opened.
    return created ? toAccount(created) : requireCoachAccount(db, userId);
  }
  const [changed] = await rows<AccountRow>(
    db,
    sql`update zaltyko.coach_accounts set display_name=${account.displayName}, disciplines=${disciplines},
        country_code=${account.countryCode}, zone=${account.zone}, revision=revision+1, updated_at=clock_timestamp()
      where user_id=${userId}::uuid and revision=${account.expectedRevision} and suspended_at is null
      returning display_name, disciplines, country_code, zone, revision`
  );
  if (changed) return toAccount(changed);
  await requireCoachAccount(db, userId);
  throw changedElsewhere();
}

/** Her space and all her plans, for good. Her way in and her clubs stay as they are. A stopped one is not hers to erase alone. */
export async function deleteCoachAccount(userId: string): Promise<{ deleted: true }> {
  await assertCoachAccountAvailable(userId);
  await requireCoachAccount(db, userId);
  await db.execute(sql`delete from zaltyko.coach_accounts where user_id=${userId}::uuid and suspended_at is null`);
  return { deleted: true };
}

/* ------------------------------------------------------------------------ */
/* Her plans                                                                 */
/* ------------------------------------------------------------------------ */

type PlanRow = {
  id: string;
  title: string;
  focus: string | null;
  note: string | null;
  blocks: unknown;
  revision: number;
  updated_at: Date | string;
};

const iso = (value: Date | string) => new Date(value).toISOString();

export async function listCoachPlans(userId: string): Promise<CoachPlanSummary[]> {
  await assertCoachAccountAvailable(userId);
  await requireCoachAccount(db, userId);
  const plans = await rows<PlanRow>(
    db,
    sql`select id, title, focus, blocks, updated_at from zaltyko.coach_plans
      where user_id=${userId}::uuid order by updated_at desc, id limit ${COACH_PLANS_MAX}`
  );
  return plans.map((row) => {
    const blocks = parseStoredTemplateBlocks(row.blocks);
    return {
      id: row.id,
      title: row.title,
      focus: row.focus,
      apparatus: [...new Set(blocks.flatMap(({ apparatus }) => (apparatus ? [apparatus] : [])))],
      blocks: blocks.length,
      minutes: planMinutes(blocks),
      updatedAt: iso(row.updated_at),
    };
  });
}

async function readPlan(client: DatabaseClient, userId: string, planId: string, forUpdate = false): Promise<PlanRow | null> {
  if (!UUID.test(planId)) return null;
  const [row] = await rows<PlanRow>(
    client,
    sql`select id, title, focus, note, blocks, revision, updated_at from zaltyko.coach_plans
      where id=${planId}::uuid and user_id=${userId}::uuid ${forUpdate ? sql`for update` : sql``}`
  );
  return row ?? null;
}

export async function getCoachPlan(userId: string, planId: string): Promise<CoachPlan> {
  await assertCoachAccountAvailable(userId);
  await requireCoachAccount(db, userId);
  const row = await readPlan(db, userId, planId);
  if (!row) throw planNotFound();
  const blocks = parseStoredTemplateBlocks(row.blocks);
  const linked = blocks.flatMap(({ catalogElementId }) => (catalogElementId ? [catalogElementId] : []));
  const views = linked.length && (await isElementLibraryAvailable(db)) ? await getCatalogLinkView(db, linked) : new Map();
  return {
    id: row.id,
    title: row.title,
    focus: row.focus,
    note: row.note,
    blocks: blocks.map(({ catalogElementId, ...block }) => {
      const view = catalogElementId ? views.get(catalogElementId) : undefined;
      return {
        ...block,
        catalogLink:
          catalogElementId && view
            ? { id: catalogElementId, name: view.name, elementKey: view.elementKey, status: view.status, replacementId: view.replacementId }
            : null,
      };
    }),
    revision: Number(row.revision),
    updatedAt: iso(row.updated_at),
  };
}

/** A link that the plan already had stays even if the element was withdrawn; a new one is checked. */
async function checkedBlocks(
  tx: TransactionClient,
  blocks: ReturnType<typeof saveCoachPlanSchema.parse>["blocks"],
  stored: TemplateBlock[]
): Promise<TemplateBlock[]> {
  const normalized = blocks.map(normalizeTemplateBlock);
  if (!normalized.some(({ catalogElementId }) => catalogElementId)) return normalized;
  const key = (block: TemplateBlock) => `${block.catalogElementId}:${block.discipline}:${block.apparatus}`;
  const kept = new Set(stored.filter(({ catalogElementId }) => catalogElementId).map(key));
  const fresh = normalized.filter((block) => block.catalogElementId && !kept.has(key(block)));
  if (fresh.length && !(await isElementLibraryAvailable(tx))) throw elementLibraryUnavailable();
  // At most BLOCKS_MAX, and the schema already asked for a discipline and an apparatus.
  for (const block of fresh) {
    const target = blockCatalogTarget(block);
    if (!target || !(await findLinkableCatalogElement(tx, block.catalogElementId!, target))) {
      throw new OperationalError("INVALID_RELATION", BLOCK_CATALOG_LINK_MISMATCH_MESSAGE, 400);
    }
  }
  return normalized;
}

export type SavedCoachPlan = { id: string; revision: number; replayed: boolean };

/** `planId` null writes a new plan. A retry with the same key gives back the plan it wrote. */
export async function saveCoachPlan(userId: string, planId: string | null, input: unknown): Promise<SavedCoachPlan> {
  const plan = saveCoachPlanSchema.parse(input);
  if ((planId === null) !== (plan.expectedRevision === null)) throw planNotFound();
  await assertCoachAccountAvailable(userId);
  return db.transaction(async (tx) => {
    // Her row is the lock: two phones cannot pass the limit or write the same plan twice.
    await requireCoachAccount(tx, userId, true);
    if (planId === null) {
      const [replayed] = await rows<{ id: string; revision: number }>(
        tx,
        sql`select id, revision from zaltyko.coach_plans
          where user_id=${userId}::uuid and client_request_id=${plan.clientRequestId}::uuid`
      );
      if (replayed) return { id: replayed.id, revision: Number(replayed.revision), replayed: true };
      const [{ total } = { total: 0 }] = await rows<{ total: number }>(
        tx,
        sql`select count(*)::int as total from zaltyko.coach_plans where user_id=${userId}::uuid`
      );
      if (Number(total) >= COACH_PLANS_MAX) {
        throw new OperationalError("COACH_PLANS_LIMIT", `Has llegado a ${COACH_PLANS_MAX} planes. Borra alguno que ya no uses.`, 409);
      }
      const blocks = await checkedBlocks(tx, plan.blocks, []);
      const [created] = await rows<{ id: string }>(
        tx,
        sql`insert into zaltyko.coach_plans (user_id, title, focus, note, blocks, client_request_id)
          values (${userId}::uuid, ${plan.title}, ${plan.focus ?? null}, ${plan.note ?? null},
            ${JSON.stringify(blocks)}::jsonb, ${plan.clientRequestId}::uuid)
          returning id`
      );
      return { id: created!.id, revision: 1, replayed: false };
    }
    const stored = await readPlan(tx, userId, planId, true);
    if (!stored) throw planNotFound();
    if (Number(stored.revision) !== plan.expectedRevision) throw changedElsewhere();
    const blocks = await checkedBlocks(tx, plan.blocks, parseStoredTemplateBlocks(stored.blocks));
    await tx.execute(sql`update zaltyko.coach_plans set title=${plan.title}, focus=${plan.focus ?? null},
        note=${plan.note ?? null}, blocks=${JSON.stringify(blocks)}::jsonb, revision=revision+1, updated_at=clock_timestamp()
      where id=${planId}::uuid and user_id=${userId}::uuid`);
    return { id: planId, revision: Number(stored.revision) + 1, replayed: false };
  });
}

/** For good: it is hers, and nobody else uses it. Deleting it twice is the same as once. */
export async function deleteCoachPlan(userId: string, planId: string): Promise<{ deleted: true }> {
  await assertCoachAccountAvailable(userId);
  if (!UUID.test(planId)) throw planNotFound();
  await requireCoachAccount(db, userId);
  await db.execute(sql`delete from zaltyko.coach_plans where id=${planId}::uuid and user_id=${userId}::uuid`);
  return { deleted: true };
}
