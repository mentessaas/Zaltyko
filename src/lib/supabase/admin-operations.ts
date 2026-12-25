import { MAILBOX_PROOF_KEY } from "@/lib/auth/mailbox-proof";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function uploadEventStorageObject({
  path,
  body,
  contentType,
}: {
  path: string;
  body: Buffer;
  contentType: string;
}) {
  const adminClient = getSupabaseAdminClient();

  const { error } = await adminClient.storage
    .from("events")
    .upload(path, body, {
      contentType,
      cacheControl: "3600",
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  const {
    data: { publicUrl },
  } = adminClient.storage.from("events").getPublicUrl(path);

  return { publicUrl };
}

export async function createAuthUser({
  email,
  password,
  emailConfirm = true,
}: {
  email: string;
  password: string;
  emailConfirm?: boolean;
}): Promise<{ userId: string }> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: emailConfirm,
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "No se pudo crear la cuenta");
  }
  return { userId: data.user.id };
}

export async function deleteAuthUser(userId: string): Promise<void> {
  const adminClient = getSupabaseAdminClient();
  const { error } = await adminClient.auth.admin.deleteUser(userId);
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Igual que deleteAuthUser, pero una cuenta que ya no existe no es error: la
 * supresión de cuentas puede reintentarse después de un fallo parcial.
 */
export async function deleteAuthUserIfPresent(userId: string): Promise<void> {
  const adminClient = getSupabaseAdminClient();
  const { error } = await adminClient.auth.admin.deleteUser(userId);
  if (!error) return;
  const missing = error.status === 404 || (error as { code?: string }).code === "user_not_found";
  if (!missing) {
    throw new Error(error.message);
  }
}

export async function getAuthUserEmail(userId: string): Promise<string | null> {
  const adminClient = getSupabaseAdminClient();
  const { data } = await adminClient.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

export async function updateAuthUserEmail({
  userId,
  email,
  emailConfirm = false,
}: {
  userId: string;
  email: string;
  emailConfirm?: boolean;
}) {
  const adminClient = getSupabaseAdminClient();
  const { error } = await adminClient.auth.admin.updateUserById(userId, {
    email,
    email_confirm: emailConfirm,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function generatePasswordRecoveryLink(email: string): Promise<string | null> {
  const adminClient = getSupabaseAdminClient();
  const { data } = await adminClient.auth.admin.generateLink({
    type: "recovery",
    email,
  });

  return data?.properties?.action_link ?? null;
}

/**
 * Writes down that the owner of this mailbox has just chosen the password of the
 * account (ADR-0037). Supabase keeps the other keys of `app_metadata`.
 */
export async function recordMailboxProof(userId: string, email: string): Promise<void> {
  const { error } = await getSupabaseAdminClient().auth.admin.updateUserById(userId, {
    app_metadata: { [MAILBOX_PROOF_KEY]: { email: email.trim().toLowerCase(), at: new Date().toISOString() } },
  });
  if (error) throw new Error(error.message);
}
