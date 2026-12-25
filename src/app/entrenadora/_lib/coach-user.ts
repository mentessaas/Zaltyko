import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { findCoachEntry, isCoachAccountAvailable } from "@/modules/coach-account/application/coach-account";
import { COACH_START, type CoachAccount } from "@/modules/coach-account/domain/coach-account";
import {
  findCanonicalCoachOrFamilyEntry,
  findCanonicalOwnerEntry,
} from "@/modules/organizations/application/resolve-canonical-owner-entry";

export interface CoachUser {
  id: string;
  email: string | null;
  /** From her sign-up, only to fill in the first form. */
  name: string;
}

/** Whoever is signed in, in a page of a coach. Without the feature there is no such page. */
export async function requireCoachUser(nextPath: string): Promise<CoachUser> {
  if (!isNewUiEnabled() || !(await isCoachAccountAvailable())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
  const name: unknown = user.user_metadata?.full_name;
  return { id: user.id, email: user.email ?? null, name: typeof name === "string" ? name.trim().slice(0, 120) : "" };
}

/** The other door she has, if any. It only says where to go: that page keeps its own guard. */
export async function clubOf(userId: string): Promise<string | null> {
  const directed = await findCanonicalOwnerEntry(userId);
  if (directed) return `/owner?${new URLSearchParams({ organizationId: directed.organizationId })}`;
  return (await findCanonicalCoachOrFamilyEntry(userId))?.redirectUrl ?? null;
}

/** Her open account; without one she is asked the three questions, and a stopped one says so. */
export async function requireOpenCoach(
  nextPath: string
): Promise<{ user: CoachUser; account: CoachAccount; club: string | null }> {
  const user = await requireCoachUser(nextPath);
  const entry = await findCoachEntry(user.id);
  if (entry.state === "open") return { user, account: entry.account, club: await clubOf(user.id) };
  redirect(entry.state === "suspended" ? "/entrenadora/parada" : COACH_START);
}
