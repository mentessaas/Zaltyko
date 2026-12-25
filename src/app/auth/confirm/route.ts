import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { EMAIL_LINK_COOKIE, emailLinkCookie, emailLinkFromAddress, emailLinkFromCookie } from "@/lib/auth/email-link";
import { afterFailedLink, finishSignIn } from "@/lib/auth/finish-sign-in";
import { keepMailboxSeal } from "@/lib/auth/mailbox-proof";
import { getClientIdentifier, rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

export const dynamic = "force-dynamic";

function goTo(request: Request, path: string): NextResponse {
  // 303: after pressing the button, the next page is asked for with a GET.
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("referrer-policy", "no-referrer");
  return response;
}

const FAILED = "/auth/login?error=callback_failed";

/**
 * Where the emails of `supabase/templates/candidates/` point. It confirms
 * nothing: it keeps the link and shows the page with the button.
 */
export async function GET(request: NextRequest) {
  const link = emailLinkFromAddress(new URL(request.url).searchParams);
  if (!link) return goTo(request, FAILED);
  (await cookies()).set(EMAIL_LINK_COOKIE, JSON.stringify(link), emailLinkCookie);
  return goTo(request, "/confirmar-correo");
}

/** The button. */
export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const link = hasSameOrigin(request) ? emailLinkFromCookie(cookieStore.get(EMAIL_LINK_COOKIE)?.value) : null;
  if (!link) return goTo(request, FAILED);
  // Supabase sees our address and not hers, so counting the attempts is up to us.
  const limit = await rateLimit({ identifier: `/auth/confirm:${getClientIdentifier(request)}`, limit: 10, window: 600 });
  if (!limit.success) return goTo(request, FAILED);
  cookieStore.delete(EMAIL_LINK_COOKIE);

  const params = new URLSearchParams(link.query);
  const supabase = await createClient(cookieStore);
  const { data, error } = await supabase.auth.verifyOtp({ type: link.type, token_hash: link.tokenHash });
  if (error || !data.user) return goTo(request, afterFailedLink(params));

  // The seal is the one that came in the email. Making one here would turn the
  // short code of Supabase, which can be guessed, into a proof of the mailbox.
  keepMailboxSeal(cookieStore, params);
  return goTo(request, await finishSignIn(supabase, params));
}
