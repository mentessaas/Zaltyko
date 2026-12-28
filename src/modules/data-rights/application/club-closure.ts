import { sql } from "drizzle-orm";

import { db } from "@/db";
import { withTransaction } from "@/lib/db-transactions";
import type { PlainEmail } from "@/lib/email/plain-email";
import { getCommercialLaunchProfile } from "@/lib/launch/commercial-launch-profile";
import { logger } from "@/lib/logger";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteAuthUserIfPresent } from "@/lib/supabase/admin-operations";
import { lockOrganizationForSaasMutation } from "@/modules/saas-billing/application/entitlement-service";
import { resolveSaasOwnerScope } from "@/modules/saas-billing/application/owner-access";
import { endContractInStripe, readOpenContract, requireSaasStripe } from "@/modules/saas-billing/application/stripe-contract-end";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";
import { CLUB_CLOSURE_DAYS, isClubName, type ClubClosureState } from "../domain/club-closure";
import { AccountErasureError, eraseUserAccount, postgresErrorCode } from "./account-erasure";
import {
  closureCancelledEmail,
  closureDoneEmail,
  closureReminderEmail,
  closureLogPrefix,
  closureRequestedEmail,
  hasAnyOwnerKnownInTime,
  NOTICE_DAYS,
  sendClosureAlert,
  sendClosureEmail,
  type ClosureNotice,
} from "./club-closure-email";

/**
 * Closing a club: its direction asks, everything goes on as always for 30 days,
 * and then the daily round erases it (docs/privacy/cerrar-un-club.md). Needs
 * docs/deployment/candidates/20261228120000_club_closure_candidate.sql: without
 * it nothing is offered and nothing is erased.
 */
const DAY_MS = 86_400_000;
/** A club with years of lists takes longer than any other question to the database. */
const ERASE_TIMEOUT = "240s";
/** Who cannot be told in a week will not be: the address may not be kept waiting for ever. */
const CONFIRMATION_DAYS = 7;
/** How long the proof of what was contracted is kept (privacy policy, section 4). */
const EVIDENCE = sql`interval '5 years'`;
const closures = sql`zaltyko_domain_private.organization_closures`;

export async function isClubClosureAvailable(): Promise<boolean> {
  const result = await db.execute(
    sql`select to_regprocedure('zaltyko_domain_private.erase_closed_organization(uuid)') is not null as installed`
  );
  return result.rows[0]?.installed === true;
}

/** Null while the database is not ready: the screen offers nothing. */
export async function getClubClosure(input: { userId: string; organizationId: string }): Promise<ClubClosureState | null> {
  const scope = await resolveSaasOwnerScope(input);
  if (!(await isClubClosureAvailable())) return null;
  const [asked, contract] = await Promise.all([
    db.execute(sql`select requested_at, erase_on from ${closures} where organization_id = ${scope.organizationId}::uuid and erased_at is null`),
    readOpenContract(db, scope.organizationId),
  ]);
  const row = asked.rows[0] as { requested_at: string; erase_on: string } | undefined;
  return {
    clubName: scope.organizationName,
    closure: row ? { requestedAt: new Date(row.requested_at).toISOString(), eraseOn: new Date(row.erase_on).toISOString() } : null,
    renews: contract?.renews ?? false,
  };
}

export async function requestClubClosure(input: {
  userId: string;
  organizationId: string;
  /** Written by the person, to be sure that it is this one. */
  clubName: string;
  at?: Date;
}): Promise<ClubClosureState> {
  const requestedAt = input.at ?? new Date();
  const scope = await resolveSaasOwnerScope(input);
  if (!(await isClubClosureAvailable())) throw notAvailable();
  if (!isClubName(input.clubName, scope.organizationName)) {
    throw new OperationalError("INVALID_RELATION", "Ese no es el nombre de tu club. Escríbelo como aparece arriba.", 422);
  }
  // First of all: a club that is leaving may not be charged again meanwhile.
  const contract = await readOpenContract(db, scope.organizationId);
  if (contract?.renews) {
    try {
      await requireSaasStripe().stripe.subscriptions.update(contract.subscriptionReference, { cancel_at_period_end: true });
    } catch (error) {
      if (error instanceof OperationalError) throw error;
      logger.error("club_closure.renewal_not_stopped", error, { organizationId: scope.organizationId });
      throw new OperationalError("FEATURE_NOT_AVAILABLE", "No hemos podido parar la renovación de Club, así que no hemos cerrado nada. Vuelve a intentarlo.", 503);
    }
  }
  const eraseOn = new Date(requestedAt.getTime() + CLUB_CLOSURE_DAYS * DAY_MS);
  const asked = await db.transaction(async (tx) => {
    await lockOrganizationForSaasMutation(tx, scope.organizationId);
    const inserted = await tx.execute(sql`
      insert into ${closures} (organization_id, club_name, requested_by_user_id, requested_at, erase_on)
      values (${scope.organizationId}::uuid, ${scope.organizationName}, ${scope.userId}::uuid,
        ${requestedAt.toISOString()}::timestamptz, ${eraseOn.toISOString()}::timestamptz)
      on conflict (organization_id) do nothing
      returning organization_id
    `);
    if (inserted.rows.length === 0) return false;
    await record(tx, scope, "club.closure_requested", { requestedAt: requestedAt.toISOString(), eraseOn: eraseOn.toISOString() });
    return true;
  });
  if (asked) {
    const notice = { organizationId: scope.organizationId, clubName: scope.organizationName, requestedAt, eraseOn };
    await tellOwners(notice, "requested", closureRequestedEmail);
    await sendClosureAlert(notice, { kind: "requested", paidUntil: contract?.paidUntil ?? null });
  }
  return (await getClubClosure(input))!;
}

/** Until the very moment it is erased. The renewal that was stopped stays so: the club decides about its money. */
export async function cancelClubClosure(input: { userId: string; organizationId: string }): Promise<ClubClosureState> {
  const scope = await resolveSaasOwnerScope(input);
  if (!(await isClubClosureAvailable())) throw notAvailable();
  const notice = await db.transaction(async (tx) => {
    await lockOrganizationForSaasMutation(tx, scope.organizationId);
    const result = await tx.execute(sql`
      delete from ${closures} where organization_id = ${scope.organizationId}::uuid and erased_at is null
      returning organization_id, club_name, requested_at, erase_on
    `);
    if (result.rows.length === 0) return null;
    await record(tx, scope, "club.closure_cancelled", {});
    return toNotice(result.rows[0]);
  });
  if (notice) {
    await tellOwners(notice, "cancelled", closureCancelledEmail);
    await sendClosureAlert(notice, { kind: "cancelled" });
  }
  return (await getClubClosure(input))!;
}

/**
 * The daily round. Tells who does not know yet, erases what is due and finishes
 * what was left half done. One club that cannot be erased does not stop the others.
 */
export async function runClubClosures(at: Date = new Date()): Promise<{ waiting: number; erased: number; unfinished: number }> {
  const summary = { waiting: 0, erased: 0, unfinished: 0 };
  if (!(await isClubClosureAvailable())) return summary;
  await db.execute(sql`delete from ${closures} where finished_at < now() - ${EVIDENCE}`);

  const waiting = await db.execute(sql`
    select organization_id, club_name, requested_at, erase_on from ${closures}
    where erased_at is null and erase_on > ${at.toISOString()}::timestamptz limit 200
  `);
  for (const row of waiting.rows) {
    const notice = toNotice(row);
    // Both are sent once: asking again only reaches who has not got it.
    const everybodyKnows = await tellOwners(notice, "requested", closureRequestedEmail);
    if (notice.eraseOn.getTime() - at.getTime() <= NOTICE_DAYS * DAY_MS) {
      await tellOwners(notice, "reminder", closureReminderEmail);
      if (!everybodyKnows) await sendClosureAlert(notice, { kind: "untold" });
    }
    summary.waiting += 1;
  }

  const due = await db.execute(sql`
    select organization_id, club_name, requested_at, erase_on, erased_at from ${closures}
    where finished_at is null and erase_on <= ${at.toISOString()}::timestamptz
    order by erase_on limit 20
  `);
  for (const row of due.rows) {
    const notice = toNotice(row);
    let erased = Boolean(row.erased_at);
    try {
      if (!erased) {
        const everybodyKnows = await tellOwners(notice, "requested", closureRequestedEmail);
        if (!(await hasAnyOwnerKnownInTime(notice, at))) throw new Error("nobody_told");
        if (!everybodyKnows) await sendClosureAlert(notice, { kind: "untold" });
        await eraseClub(notice);
        erased = true;
        summary.erased += 1;
      }
      if (await finishClosure(notice, at)) continue;
    } catch (error) {
      const why = message(error);
      // Taken back a second ago: there is nothing to say.
      if (why.includes("organization_closure_not_due")) continue;
      logger.error("club_closure.unfinished", error, { organizationId: notice.organizationId });
      const reason = erased
        ? "half_done"
        : why.includes("organization_erasure_needs_a_person")
          ? "needs_a_person"
          : why.includes("nobody_told")
            ? "nobody_told"
            : "failed";
      await sendClosureAlert(notice, { kind: "blocked", reason });
    }
    summary.unfinished += 1;
  }
  return summary;
}

/**
 * The whole club or nothing, in one step of the database, which is also where
 * it is decided whether the club took it back a second ago. So what cannot be
 * undone elsewhere comes after.
 */
async function eraseClub(notice: ClosureNotice): Promise<void> {
  const counts = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('statement_timeout', ${ERASE_TIMEOUT}, true)`);
    const result = await tx.execute(
      sql`select zaltyko_domain_private.erase_closed_organization(${notice.organizationId}::uuid) as rows`
    );
    return result.rows[0]?.rows;
  });
  logger.info("club_closure.erased", { organizationId: notice.organizationId, rows: counts });
}

interface InStripe {
  reference: string;
  environment: string;
}
interface Evidence {
  subscription?: InStripe & { paidUntil: string };
  customers?: InStripe[];
  openSessions?: InStripe[];
  /** A contract the database had not heard of, ended after erasing the club. */
  paidLate?: boolean;
}

/**
 * The renewal was stopped when it was asked for. Now nothing may be left alive,
 * also what the database had not heard of: a checkout still open, or paid a
 * minute ago. One that ended before may still have an invoice to be paid.
 */
async function endContracts(organizationId: string, evidence: Evidence): Promise<void> {
  if (!evidence.customers?.length) return;
  const { stripe, environment } = requireSaasStripe();
  const here = (item: InStripe) => item.environment === environment;
  // What is left of a trial of ours is nobody's money. A real contract is.
  if (evidence.customers.some((customer) => customer.environment === "live" && !here(customer))) throw new Error("live_contract_out_of_reach");
  for (const { reference } of (evidence.openSessions ?? []).filter(here)) {
    if ((await stripe.checkout.sessions.retrieve(reference)).status === "open") await stripe.checkout.sessions.expire(reference);
  }
  for (const { reference: customerReference } of evidence.customers.filter(here)) {
    const contracts = await stripe.subscriptions.list({ customer: customerReference, status: "all", limit: 100 });
    for (const { id, status } of contracts.data) {
      if (status === "incomplete_expired") continue;
      if (status !== "canceled" && id !== evidence.subscription?.reference) {
        // Written first: if this stops halfway, tomorrow it already looks ended.
        await db.execute(sql`update ${closures} set evidence = evidence || '{"paidLate": true}' where organization_id = ${organizationId}::uuid`);
        evidence.paidLate = true;
      }
      await endContractInStripe(stripe, { subscriptionReference: id, customerReference }, "El club se ha cerrado");
    }
  }
}

/** Contracts, files, accounts that belonged to nothing else, and only then the confirmation. True when nothing is left. */
async function finishClosure(notice: ClosureNotice, at: Date): Promise<boolean> {
  const result = await db.execute(sql`
    select pending_accounts, owner_emails, erased_at, evidence from ${closures} where organization_id = ${notice.organizationId}::uuid
  `);
  const row = result.rows[0] as { pending_accounts: string[]; owner_emails: string[]; erased_at: string; evidence: Evidence };
  const erasedAt = new Date(row.erased_at);
  await endContracts(notice.organizationId, row.evidence);
  await removeFiles(notice.organizationId);

  let failure: unknown;
  for (const userId of row.pending_accounts) {
    try {
      await eraseAccountWithNothingLeft(userId);
    } catch (error) {
      failure = error;
      continue;
    }
    await db.execute(sql`
      update ${closures} set pending_accounts = array_remove(pending_accounts, ${userId}::uuid) where organization_id = ${notice.organizationId}::uuid
    `);
  }
  // Nobody is told that everything is erased while something is not.
  if (failure) throw failure;

  const email = closureDoneEmail(notice, erasedAt, getCommercialLaunchProfile().supportEmail);
  const told = [];
  for (const to of row.owner_emails) told.push(await sendClosureEmail(notice, { to, email, kind: "done" }));
  const ownersTold = told.length > 0 && told.every(Boolean);
  const mayWait = at.getTime() - erasedAt.getTime() <= CONFIRMATION_DAYS * DAY_MS;
  if (!ownersTold && told.length > 0 && mayWait) return false;

  const { subscription, paidLate = false } = row.evidence;
  const paidUntil = subscription ? new Date(subscription.paidUntil) : null;
  if (!(await sendClosureAlert(notice, { kind: "done", erasedAt, paidUntil, ownersTold, paidLate })) && mayWait) return false;
  // Whom it was sent to is written nowhere any more, and only then it is over.
  await db.transaction(async (tx) => {
    await tx.execute(sql`delete from public.email_logs where starts_with(metadata ->> 'dedupeKey', ${closureLogPrefix(notice.organizationId)})`);
    await tx.execute(sql`update ${closures} set finished_at = now(), owner_emails = '{}' where organization_id = ${notice.organizationId}::uuid`);
  });
  return true;
}

/** Whatever is kept under the id of the club, or of a person, in any bucket. Not the evidence Zaltyko keeps of a dispute about its directory. */
async function removeFiles(owner: string): Promise<void> {
  const present = await db.execute(sql`select to_regclass('storage.objects') is not null as present`);
  if (present.rows[0]?.present !== true) return;
  const files = await db.execute(sql`
    select bucket_id, array_agg(name) as names from storage.objects
    where position(${owner} in name) > 0
      and not exists (select 1 from public.directory_claims kept where kept.retain_evidence and kept.evidence_path = name)
    group by bucket_id
  `);
  for (const { bucket_id: bucket, names } of files.rows as { bucket_id: string; names: string[] }[]) {
    for (let from = 0; from < names.length; from += 100) {
      const { error } = await getSupabaseAdminClient().storage.from(bucket).remove(names.slice(from, from + 100));
      if (error) throw new Error(`storage:${error.message}`);
    }
  }
}

/**
 * The account of somebody of the team or of a family. It is erased only when it
 * is good for nothing else: no other club, no coach space of her own, nothing
 * in the directory, and nobody of Zaltyko.
 */
async function eraseAccountWithNothingLeft(userId: string): Promise<void> {
  const result = await db.execute(sql`
    select zaltyko_domain_private.is_account_needed(${userId}::uuid) as needed,
      (select p.id from public.profiles p where p.user_id = ${userId}::uuid limit 1) as profile_id
  `);
  const row = result.rows[0] as { profile_id: string | null; needed: boolean };
  if (row.needed) return;
  try {
    await eraseUserAccount(
      {
        transaction: withTransaction,
        deleteAuthAccount: deleteAuthUserIfPresent,
        deleteLegacyProfile: async (profileId) => {
          await db.execute(sql`delete from public.profiles where id = ${profileId}::uuid`);
        },
      },
      { profileId: row.profile_id, userId, actorUserId: null }
    );
  } catch (error) {
    // Something else needs this account: it stays, as if it had another club.
    if (error instanceof AccountErasureError && error.status === 409 && error.code !== "ACCOUNT_ERASURE_CONCURRENT") {
      logger.warn("club_closure.account_kept", { code: error.code });
      return;
    }
    throw error;
  }
  await removeFiles(userId);
}

/** Every active owner who has not got it yet. False while somebody has not. */
async function tellOwners(
  notice: ClosureNotice,
  kind: "requested" | "reminder" | "cancelled",
  build: (notice: ClosureNotice, support: string) => PlainEmail
): Promise<boolean> {
  const owners = await db.execute(sql`
    select distinct lower(btrim(u.email)) as email
    from zaltyko.organization_members m inner join auth.users u on u.id = m.user_id
    where m.organization_id = ${notice.organizationId}::uuid and m.role = 'owner' and m.status = 'active'
      and position('@' in coalesce(u.email, '')) > 1
  `);
  const email = build(notice, getCommercialLaunchProfile().supportEmail);
  let everybody = true;
  for (const { email: to } of owners.rows as { email: string }[]) {
    if (!(await sendClosureEmail(notice, { to, email, kind }))) everybody = false;
  }
  return everybody;
}

function record(
  tx: Parameters<typeof appendAuditEntry>[0],
  scope: { organizationId: string; userId: string },
  action: string,
  metadata: Record<string, unknown>
) {
  return appendAuditEntry(tx, {
    organizationId: scope.organizationId,
    locationId: null,
    actorUserId: scope.userId,
    action,
    targetType: "organization",
    targetId: scope.organizationId,
    idempotencyKey: `${action}:${crypto.randomUUID()}`,
    metadata,
  });
}

function toNotice(row: Record<string, unknown>): ClosureNotice {
  return {
    organizationId: row.organization_id as string,
    clubName: row.club_name as string,
    requestedAt: new Date(row.requested_at as string),
    eraseOn: new Date(row.erase_on as string),
  };
}

function notAvailable(): OperationalError {
  return new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede cerrar el club desde aquí. Escríbenos y lo hacemos nosotros.", 503);
}

/** The text of a database error, also when Drizzle has wrapped it. */
function message(error: unknown): string {
  const cause = (error as { cause?: { message?: unknown } } | null)?.cause?.message;
  return `${error instanceof Error ? error.message : ""} ${typeof cause === "string" ? cause : ""} ${postgresErrorCode(error) ?? ""}`;
}
