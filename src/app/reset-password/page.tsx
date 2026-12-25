import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RecoveryLinkExpired } from "@/components/auth/RecoveryLinkExpired";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { isMailboxSealOf, MAILBOX_SEAL_COOKIE } from "@/lib/auth/mailbox-proof";
import { getSafeAuthNextPath } from "@/lib/auth/safe-next-path";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Crear contraseña nueva",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const nextPath = getSafeAuthNextPath(params.next ?? null);
  const cookieStore = await cookies();
  const client = await createClient(cookieStore);
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user?.email) {
    redirect(
      `/auth/forgot-password?error=expired&next=${encodeURIComponent(nextPath)}`
    );
  }
  // Being signed in is not enough: she comes from the email, less than an hour ago.
  if (!isMailboxSealOf(user.email, cookieStore.get(MAILBOX_SEAL_COOKIE)?.value)) {
    return <RecoveryLinkExpired nextPath={nextPath} />;
  }
  return <ResetPasswordForm nextPath={nextPath} />;
}
