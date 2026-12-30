import { sql } from "drizzle-orm";

import { db } from "@/db";
import { withTransaction } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { deleteAuthUserIfPresent } from "@/lib/supabase/admin-operations";
import { withoutQuestions } from "@/modules/coach-account/application/coach-profile";
import { stopFamilyPaymentsOfUser } from "@/modules/family-payment-methods/application/family-payment-methods-service";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { AccountErasureError, eraseUserAccount, type AccountErasurePreparation } from "./account-erasure";
import { removeFiles } from "./erase-files";

/** Somebody who finds an open computer cannot erase the account of its owner: that session has to be this recent. */
export const RECENT_SIGN_IN_MINUTES = 10;

/** Takes a person out of every club, and then deletes the account and the profile. Who may ask for it is decided by the caller. */
export async function eraseAccount(input: {
  userId: string | null;
  profileId: string | null;
  actorUserId: string | null;
}): Promise<AccountErasurePreparation> {
  const erase = () =>
    eraseUserAccount(
      {
        transaction: withTransaction,
        // The photos and the automatic payment first: after the account is gone nobody knows whose they were.
        deleteAuthAccount: async (userId) => {
          await stopFamilyPaymentsOfUser({ userId, actorUserId: input.actorUserId });
          await removeFiles(userId);
          await deleteAuthUserIfPresent(userId);
        },
        deleteLegacyProfile: async (profileId) => {
          await db.execute(sql`delete from public.profiles where id = ${profileId}::uuid`);
        },
      },
      input
    );
  // If she had asked a club to confirm a job, that question goes with her.
  return input.userId ? withoutQuestions(input.userId, erase) : erase();
}

export const isRecentSignIn = (signedInAt: Date | null, now = Date.now()) =>
  signedInAt !== null && now - signedInAt.getTime() < RECENT_SIGN_IN_MINUTES * 60_000;

export interface OwnAccount {
  email: string;
  /** Clubs that would be left without anybody in charge. They are closed first, or given to somebody else. */
  clubs: Array<{ id: string; name: string }>;
}

export async function getOwnAccount(userId: string): Promise<OwnAccount | null> {
  const [account] = (
    await db.execute(sql`
      select btrim(email) as email from auth.users where id = ${userId}::uuid
    `)
  ).rows as Array<{ email: string | null }>;
  if (!account?.email) return null;
  const clubs = (
    await db.execute(sql`
      select o.id::text as id, o.name
      from zaltyko.organization_members m
      join zaltyko.organizations o on o.id = m.organization_id
      where m.user_id = ${userId}::uuid and m.role = 'owner' and m.status = 'active'
        and not exists (
          select 1 from zaltyko.organization_members other
          where other.organization_id = m.organization_id and other.role = 'owner' and other.status = 'active'
            and other.user_id is not null and other.user_id <> m.user_id
        )
      order by o.name
    `)
  ).rows as OwnAccount["clubs"];
  return { email: account.email, clubs };
}

/** The person erases her own account, with a recent sign-in and her address written by her. */
export async function eraseOwnAccount(input: {
  userId: string;
  email: string;
  /** Of this session (readSessionStart). */
  signedInAt: Date | null;
}): Promise<{ erased: true }> {
  const account = await getOwnAccount(input.userId);
  if (!account) throw new OperationalError("NOT_FOUND", "No encontramos tu cuenta. Puede que ya esté borrada.", 404);
  if (input.email.trim().toLowerCase() !== account.email.toLowerCase()) {
    throw new OperationalError("INVALID_RELATION", "Ese no es el correo de esta cuenta.", 422);
  }
  if (!isRecentSignIn(input.signedInAt)) {
    // 401: the page offers to sign in again.
    throw new OperationalError("FORBIDDEN", "Ha pasado un rato desde que entraste. Entra otra vez para confirmar que eres tú.", 401);
  }
  if (account.clubs.length) throw lastOwner();

  const [profile] = (
    await db.execute(sql`select id::text as id, role::text as role from public.profiles where user_id = ${input.userId}::uuid limit 1`)
  ).rows as Array<{ id: string; role: string | null }>;
  if (profile?.role === "super_admin") {
    throw new OperationalError("FORBIDDEN", "La cuenta de administración de Zaltyko no se borra desde aquí.", 403);
  }

  try {
    await eraseAccount({ userId: input.userId, profileId: profile?.id ?? null, actorUserId: input.userId });
  } catch (error) {
    const code = error instanceof AccountErasureError ? error.code : "UNEXPECTED";
    // The account is gone and only the old profile stays behind: for her it is done, and the log says it for us.
    if (!(await getOwnAccount(input.userId))) {
      logger.error("own_account.profile_left_behind", undefined, { code, profileId: profile?.id });
      return { erased: true };
    }
    logger.error("own_account.not_erased", undefined, { code });
    if (!(error instanceof AccountErasureError)) throw error;
    if (error.code === "ACCOUNT_ERASURE_LAST_OWNER") throw lastOwner();
    if (error.code === "ACCOUNT_ERASURE_CONCURRENT" || error.code === "ACCOUNT_ERASURE_AUTH_FAILED") {
      throw new OperationalError("INVALID_STATE_TRANSITION", "No hemos podido terminar. Espera unos segundos y vuelve a intentarlo.", 409);
    }
    throw new OperationalError(
      "INVALID_STATE_TRANSITION",
      "Tu cuenta tiene algo que no podemos borrar solos. Escríbenos a hola@zaltyko.com y lo hacemos nosotros.",
      409
    );
  }
  return { erased: true };
}

const lastOwner = () =>
  new OperationalError("INVALID_STATE_TRANSITION", "Eres la única persona que dirige tu club. Ciérralo primero, o pon a otra persona al mando.", 409);
