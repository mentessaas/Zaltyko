import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/authz";
import { SuperAdminSidebar } from "./components/SuperAdminSidebar";
import { GlobalTopNav } from "@/components/navigation/GlobalTopNav";
import { ToastProvider } from "@/components/ui/toast-provider";
import { AutoBreadcrumb } from "@/components/navigation/AutoBreadcrumb";
import { AdminShell } from "@/components/club/admin/AdminShellLazy";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { flag as directoryFlag } from "@/lib/directory/contracts";
import { getDevSessionFromCookieStore } from "@/lib/dev-session";

export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const supabase = await createClient(cookieStore);
  const devSession = await getDevSessionFromCookieStore(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !devSession) {
    redirect("/auth/login");
  }

  const found = user ? await getCurrentProfile(user.id) : null;
  const profile = found?.isSuspended ? null : found;
  const effectiveProfile = profile ?? (devSession
    ? {
        id: devSession.profileId,
        name: "Super Admin Demo",
        role: "super_admin",
      }
    : null);

  if (!effectiveProfile || effectiveProfile.role !== "super_admin") {
    redirect("/owner");
  }

  if (isNewUiEnabled()) {
    return (
      <ToastProvider>
        <AdminShell email={user?.email ?? null} off={directoryFlag("admin") ? [] : ["directory"]}>{children}</AdminShell>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen overflow-x-hidden bg-zaltyko-navy">
        <GlobalTopNav
          userRole={effectiveProfile.role}
          userName={effectiveProfile.name}
          userEmail={user?.email ?? null}
          profileId={effectiveProfile.id}
        />
        <div className="flex min-h-[calc(100vh-4rem)] overflow-hidden">
          <SuperAdminSidebar />
          <div className="flex min-w-0 flex-1 flex-col bg-zaltyko-navy/70">
            <main className="flex-1 overflow-y-auto overflow-x-hidden bg-zaltyko-navy/90 px-4 py-6 text-white sm:px-6 sm:py-8">
              <div className="mx-auto w-full max-w-6xl">
                <AutoBreadcrumb />
                {children}
              </div>
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
