import { cookies } from "next/headers";

import { createClient } from "@/lib/supabase/server";

/**
 * When somebody signed in in this very session, from the claims of its token once
 * they are verified. Renewing the token does not move it, and signing in on another
 * device does not either. It only says when: who she is comes from the caller, and
 * must match. Null when it cannot be known.
 */
export async function readSessionStart(userId: string): Promise<Date | null> {
  const supabase = await createClient(await cookies());
  const { data } = await supabase.auth.getClaims();
  if (data?.claims.sub !== userId || !Array.isArray(data.claims.amr)) return null;
  const times = data.claims.amr.flatMap((entry) => (typeof entry === "object" && Number.isFinite(entry?.timestamp) ? [entry.timestamp] : []));
  return times.length ? new Date(Math.max(...times) * 1000) : null;
}
