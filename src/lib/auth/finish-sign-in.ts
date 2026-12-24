import type { SupabaseClient } from "@supabase/supabase-js";

import { getSafeAuthNextPath } from "@/lib/auth/safe-next-path";
import {
  assertConsentProofMatchesSource,
  isValidConsentProof,
  isValidPolicyVersion,
} from "@/lib/consent/owner-consent";

/** Where a link that no longer works leads: to ask for another one if it was to change the password. */
export function afterFailedLink(params: URLSearchParams, otherwise = "/auth/login?error=callback_failed"): string {
  const next = getSafeAuthNextPath(params.get("next"));
  return next.startsWith("/reset-password?") ? next : otherwise;
}

/**
 * What is left once a link of an email, or Google, has opened the session: keep
 * the terms accepted in the sign-up, and say where she goes.
 */
export async function finishSignIn(supabase: SupabaseClient, params: URLSearchParams): Promise<string> {
  const next = getSafeAuthNextPath(params.get("next"));
  const legalConsentVersion = params.get("legal_consent_version");
  const legalConsentProof = params.get("legal_consent_proof");
  if (!legalConsentVersion && !legalConsentProof) return next;

  if (!isValidPolicyVersion(legalConsentVersion) || !isValidConsentProof(legalConsentProof)) {
    return "/auth/login?error=consent_invalid";
  }
  assertConsentProofMatchesSource("signup", legalConsentProof);
  const { error } = await supabase.auth.updateUser({
    data: {
      ...(params.get("directory_account") === "1" && /^\/(academias|events|directorio)\//.test(next)
        ? { directory_account: true }
        : {}),
      legal_consent_version: legalConsentVersion,
      legal_consent_proof: legalConsentProof,
    },
  });
  return error ? "/auth/login?error=consent_record_failed" : next;
}
