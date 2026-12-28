import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { ClubShell } from "@/components/club/ClubShell";
import { createClient } from "@/lib/supabase/server";
import {
  areClubEventsAvailable,
  resolveEventActor,
  type EventActor,
} from "@/modules/club-events/application/shared";
import {
  resolveOwnerScope,
  type OwnerScope,
} from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/** The name of an event is not in the title of the tab: it is the same for all of them. */
export const EVENTS_METADATA: Metadata = {
  title: "Eventos | Zaltyko",
  description: "Los eventos entre clubes.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional() });
const isId = (value: string) => z.guid().safeParse(value).success;

export type EventSearch = Promise<
  Record<string, string | string[] | undefined>
>;

/** The three pages of the events ask the same: signed in, a club that is open, every site of it, and the events on. */
export async function eventPage(input: {
  search: EventSearch;
  id?: string;
  render: (actor: EventActor, scope: OwnerScope) => Promise<ReactNode>;
}) {
  if (!(await areClubEventsAvailable())) notFound();
  if (input.id !== undefined && !isId(input.id)) notFound();
  const query = querySchema.safeParse(await input.search);
  if (!query.success) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  let scope: OwnerScope;
  let page: ReactNode;
  try {
    scope = await resolveOwnerScope({
      userId: user.id,
      organizationId: query.data.organizationId,
    });
    page = await input.render(
      await resolveEventActor({
        userId: user.id,
        organizationId: scope.organization.id,
      }),
      scope
    );
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId)
        redirect("/owner/setup");
      if (
        [
          "FORBIDDEN",
          "LOCATION_SCOPE_DENIED",
          "INVALID_RELATION",
          "NOT_FOUND",
        ].includes(error.code)
      )
        notFound();
    }
    throw error;
  }
  return (
    <ClubShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={null}
    >
      {page}
    </ClubShell>
  );
}
