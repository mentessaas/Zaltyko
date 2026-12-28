import { sql } from "drizzle-orm";

import { db } from "@/db";
import { withTransaction } from "@/lib/db-transactions";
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
  closureRequestedEmail,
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
const REMINDER_DAYS = 3;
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
      await requireSaasStripe().subscriptions.update(contract.subscriptionReference, { cancel_at_period_end: true });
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
 * The daily round. Reminds, erases what is due and finishes what was left half
 * done. One club that cannot be erased does not stop the others.
 */
export async function runClubClosures(at: Date = new Date()): Promise<{ reminded: number; erased: number; unfinished: number }> {
  const summary = { reminded: 0, erased: 0, unfinished: 0 };
  if (!(await isClubClosureAvailable())) return summary;
  await db.execute(sql`delete from ${closures} where finished_at < now() - ${EVIDENCE}`);

  const soon = await db.execute(sql`
    select organization_id, club_name, requested_at, erase_on from ${closures}
    where erased_at is null and reminded_at is null and erase_on > ${at.toISOString()}::timestamptz
      and erase_on <= ${new Date(at.getTime() + REMINDER_DAYS * DAY_MS).toISOString()}::timestamptz
    limit 100
  `);
  for (const row of soon.rows) {
    const notice = toNotice(row);
    if (!(await tellOwners(notice, "reminder", closureReminderEmail))) continue;
    await db.execute(sql`update ${closures} set reminded_at = now() where organization_id = ${notice.organizationId}::uuid`);
    summary.reminded += 1;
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
        await eraseClub(notice);
        erased = true;
        summary.erased += 1;
      }
      if (await finishClosure(notice, at)) continue;
      logger.warn("club_closure.unfinished", { organizationId: notice.organizationId });
    } catch (error) {
      logger.error("club_closure.unfinished", error, { organizationId: notice.organizationId });
      const reason = erased ? "half_done" : message(error).includes("organization_erasure_needs_a_person") ? "needs_a_person" : "failed";
      await sendClosureAlert(notice, { kind: "blocked", reason });
    }
    summary.unfinished += 1;
  }
  return summary;
}

async function eraseClub(notice: ClosureNotice): Promise<void> {
  // Nothing may go on being charged to somebody who is not here any more.
  const contract = await readOpenContract(db, notice.organizationId);
  if (contract) await endContractInStripe(requireSaasStripe(), contract, "El club se ha cerrado");
  const result = await db.execute(
    sql`select zaltyko_domain_private.erase_closed_organization(${notice.organizationId}::uuid) as rows`
  );
  logger.info("club_closure.erased", { organizationId: notice.organizationId, rows: result.rows[0]?.rows });
}

/** Files, accounts that belonged to nothing else, and the confirmation. True when nothing is left. */
async function finishClosure(notice: ClosureNotice, at: Date): Promise<boolean> {
  await removeFiles(notice.organizationId);
  const read = async () => {
    const result = await db.execute(sql`
      select pending_accounts, owner_emails, erased_at from ${closures} where organization_id = ${notice.organizationId}::uuid
    `);
    return result.rows[0] as { pending_accounts: string[]; owner_emails: string[]; erased_at: string };
  };
  const { pending_accounts: accounts, owner_emails: owners, erased_at: erasedAtText } = await read();
  const erasedAt = new Date(erasedAtText);
  for (const userId of accounts) {
    try {
      await eraseAccountWithNothingLeft(userId);
    } catch (error) {
      logger.error("club_closure.account_pending", error, { organizationId: notice.organizationId });
      continue;
    }
    await db.execute(sql`
      update ${closures} set pending_accounts = array_remove(pending_accounts, ${userId}::uuid) where organization_id = ${notice.organizationId}::uuid
    `);
  }
  const { supportEmail } = getCommercialLaunchProfile();
  const giveUp = at.getTime() - erasedAt.getTime() > CONFIRMATION_DAYS * DAY_MS;
  for (const [index, to] of owners.entries()) {
    const sent = await sendClosureEmail({
      to,
      email: closureDoneEmail(notice, erasedAt, supportEmail),
      kind: "done",
      organizationId: null,
      dedupeKey: `club-closure:${notice.organizationId}:done:${index}:${at.toISOString().slice(0, 10)}`,
    });
    if (!sent && !giveUp) continue;
    await db.execute(sql`
      update ${closures} set owner_emails = array_remove(owner_emails, ${to}) where organization_id = ${notice.organizationId}::uuid
    `);
  }
  const left = await read();
  if (left.pending_accounts.length > 0 && giveUp) throw new Error("accounts_pending");
  if (left.pending_accounts.length > 0 || left.owner_emails.length > 0) return false;
  await db.execute(sql`update ${closures} set finished_at = now() where organization_id = ${notice.organizationId}::uuid`);
  await sendClosureAlert(notice, { kind: "done", erasedAt });
  return true;
}

/** Whatever is kept under the id of the club, in any bucket. */
async function removeFiles(organizationId: string): Promise<void> {
  const present = await db.execute(sql`select to_regclass('storage.objects') is not null as present`);
  if (present.rows[0]?.present !== true) return;
  const files = await db.execute(sql`
    select bucket_id, array_agg(name) as names from storage.objects where position(${organizationId} in name) > 0 group by bucket_id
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
  const coaches = await db.execute(sql`select to_regclass('zaltyko.coach_accounts') is not null as present`);
  const hers =
    coaches.rows[0]?.present === true
      ? sql`exists (select 1 from zaltyko.coach_accounts c where c.user_id = ${userId}::uuid)`
      : sql`false`;
  const result = await db.execute(sql`
    select p.id as profile_id,
      exists (select 1 from zaltyko.organization_members m where m.user_id = ${userId}::uuid and m.status <> 'revoked')
        or exists (select 1 from zaltyko.guardians g where g.auth_user_id = ${userId}::uuid)
        or exists (select 1 from public.academies a where a.owner_id = p.id)
        or exists (select 1 from public.directory_grants d where d.user_id = ${userId}::uuid)
        or coalesce(p.role::text, '') in ('super_admin', 'admin')
        or ${hers} as needed
    from (select 1) one left join public.profiles p on p.user_id = ${userId}::uuid
    limit 1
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
}

/** Every active owner. True when at least one of them has been told, now or before. */
async function tellOwners(
  notice: ClosureNotice,
  kind: "requested" | "reminder" | "cancelled",
  build: (notice: ClosureNotice, support: string) => ReturnType<typeof closureRequestedEmail>
): Promise<boolean> {
  const owners = await db.execute(sql`
    select distinct lower(btrim(u.email)) as email
    from zaltyko.organization_members m inner join auth.users u on u.id = m.user_id
    where m.organization_id = ${notice.organizationId}::uuid and m.role = 'owner' and m.status = 'active'
      and position('@' in coalesce(u.email, '')) > 1
  `);
  const email = build(notice, getCommercialLaunchProfile().supportEmail);
  let told = false;
  for (const { email: to } of owners.rows as { email: string }[]) {
    told =
      (await sendClosureEmail({
        to,
        email,
        kind,
        organizationId: notice.organizationId,
        dedupeKey: `club-closure:${notice.organizationId}:${notice.requestedAt.toISOString()}:${kind}:${to}`,
      })) || told;
  }
  return told;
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
