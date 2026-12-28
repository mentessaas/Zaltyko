import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { clubOf } from "@/app/entrenadora/_lib/coach-user";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { createClient } from "@/lib/supabase/server";
import { areClubEventsAvailable } from "@/modules/club-events/application/shared";
import { SAVED_EVENTS_PATH } from "@/modules/club-events/domain/club-event-link";

/** The name of an event is not in the title of the tab. */
export const SAVED_METADATA: Metadata = {
  title: "Eventos guardados | Zaltyko",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Of a person and not of a club: whoever has an account, also a family or a coach on her own (ADR-0041). */
export async function savedPage(path: string, render: (userId: string) => Promise<ReactNode>) {
  if (!(await areClubEventsAvailable())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?${new URLSearchParams({ next: `${SAVED_EVENTS_PATH}${path}` })}`);
  const [page, club] = await Promise.all([render(user.id), clubOf(user.id)]);
  return (
    <CoachShell active={null} tabs={false} email={user.email} club={club}>
      {page}
    </CoachShell>
  );
}
