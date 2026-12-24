import { sql } from "drizzle-orm";

import { MAILBOX_PROOF_KEY } from "@/lib/auth/mailbox-proof";
import type { TransactionClient } from "@/lib/db-transactions";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { TEAM_VERIFIED_EMAIL_OAUTH_PROVIDERS } from "@/modules/staff/domain/team-access-contract";

/** The account that opens an invitation, for the team and for the families, as Auth keeps it. */
export interface InvitedAccount {
  email: string;
  /**
   * The only way in is a provider of the list with this same email. Without a
   * password is not enough: whoever opened the account with a link sent to
   * another mailbox, and then changed its email, keeps his session open.
   */
  onlyOAuth: boolean;
  openedAt: Date | null;
  /** The last time its password was chosen from its own mailbox. */
  proof: { email: string; at: Date } | null;
}

type AccountRow = {
  email: string;
  has_password: boolean;
  created_at: Date | string | null;
  proof_email: string | null;
  proof_at: string | null;
};

/**
 * Auth-owned data, never an email of the body or of the session. Null when the
 * account cannot take any invitation:
 *
 * - its mailbox was never confirmed. `email_confirmed_at` alone is not enough,
 *   because OAuth and auto-confirm set it too: there has to be an identity of
 *   exactly this email, by password or from a provider of the list that says
 *   `email_verified=true`;
 * - or it can also be entered with something that is not this mailbox: a Google
 *   of another email, a phone, a provider out of the list.
 *
 * The row stays locked, so neither the email nor the password can change while
 * the invitation is being accepted.
 */
export async function readInvitedAccount(tx: TransactionClient, userId: string): Promise<InvitedAccount | null> {
  const found = await tx.execute(sql`select lower(btrim(email)) as email,
      coalesce(encrypted_password,'')<>'' as has_password, created_at,
      raw_app_meta_data->${MAILBOX_PROOF_KEY}::text->>'email' as proof_email,
      raw_app_meta_data->${MAILBOX_PROOF_KEY}::text->>'at' as proof_at
    from auth.users
    where id=${userId}::uuid and email_confirmed_at is not null and email is not null
      and btrim(email)<>'' for share`);
  const row = found.rows[0] as unknown as AccountRow | undefined;
  if (!row) return null;

  const providers = sql.join(TEAM_VERIFIED_EMAIL_OAUTH_PROVIDERS.map((provider) => sql`${provider}`), sql`,`);
  const doors = await tx.execute(sql`select
      coalesce(bool_or(same_email and (by_email or trusted)),false) as own,
      coalesce(bool_or(by_email),false) as by_email,
      coalesce(bool_or(not by_email and not (same_email and trusted)),false) as foreign_door
    from (select i.provider='email' as by_email,
        coalesce(lower(btrim(i.identity_data->>'email'))=${row.email},false) as same_email,
        i.provider in (${providers}) and lower(coalesce(i.identity_data->>'email_verified','false'))='true' as trusted
      from auth.identities i where i.user_id=${userId}::uuid) identity`);
  const door = doors.rows[0] as unknown as { own: boolean; by_email: boolean; foreign_door: boolean };
  if (door.own !== true || door.foreign_door !== false) return null;

  return {
    email: row.email,
    onlyOAuth: row.has_password === false && door.by_email === false,
    openedAt: row.created_at ? new Date(row.created_at) : null,
    proof: row.proof_email && row.proof_at ? { email: row.proof_email, at: new Date(row.proof_at) } : null,
  };
}

/**
 * Whoever opened an account before the link existed may not be its mailbox's
 * owner, and still has the password or a session. `issuedAt` is when this link was made: a
 * link sent again is a new one. In doubt, she is asked.
 */
export function needsMailboxProof(account: InvitedAccount, issuedAt: Date | string): boolean {
  if (account.onlyOAuth) return false;
  const issued = new Date(issuedAt).getTime();
  if (account.openedAt && account.openedAt.getTime() >= issued) return false;
  return !(account.proof && account.proof.email === account.email && account.proof.at.getTime() >= issued);
}

export const mailboxProofRequired = () =>
  new OperationalError("MAILBOX_PROOF_REQUIRED", "Antes de aceptar, elige una contraseña nueva desde el correo que te mandamos.", 403);
