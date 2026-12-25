import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

import { afterFailedLink, finishSignIn } from "@/lib/auth/finish-sign-in";
import { keepMailboxSeal } from "@/lib/auth/mailbox-proof";
import { getSafeAuthNextPath } from "@/lib/auth/safe-next-path";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // Back from an email of /api/profile. It is done by now and needs no session:
  // it may be another device, and Supabase may still wait for the other mailbox.
  if (searchParams.get("email_change") === "1") {
    if (searchParams.has("error")) redirect("/correo-nuevo?error=1");
    if (searchParams.has("code")) redirect("/correo-nuevo");
    redirect(searchParams.has("message") ? "/correo-nuevo?falta=1" : "/correo-nuevo?error=1");
  }

  const code = searchParams.get("code");

  if (code) {
    const cookieStore = await cookies();
    const supabase = await createClient(cookieStore);
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error?.code === "flow_state_expired") {
      // The email may already be confirmed; an expired PKCE exchange must
      // never be treated as a session or retried with weaker verification.
      const next = getSafeAuthNextPath(searchParams.get("next"));
      redirect(afterFailedLink(searchParams, `/auth/login?error=callback_expired&next=${encodeURIComponent(next)}`));
    }

    if (!error) {
      keepMailboxSeal(cookieStore, searchParams);
      redirect(await finishSignIn(supabase, searchParams));
    }
  }

  redirect(afterFailedLink(searchParams));
}
