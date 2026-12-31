import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getCurrentProfile } from "@/lib/authz";
import { createClient } from "@/lib/supabase/server";

/** Whoever runs Zaltyko, or nobody: a page does not rely on the layout before it reads. */
export async function requireAdminViewer(): Promise<{ userId: string; name: string | null }> {
  const supabase = await createClient(await cookies());
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const profile = await getCurrentProfile(user.id);
  if (!profile || profile.isSuspended || profile.role !== "super_admin") redirect("/owner");
  return { userId: user.id, name: profile.name ?? null };
}
