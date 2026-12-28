import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { EventDoor } from "@/components/club/events/EventDoor";
import { createClient } from "@/lib/supabase/server";
import { areEventSavesAvailable } from "@/modules/club-events/application/follow";
import { clubsThatMayJoin } from "@/modules/club-events/application/joined";
import { areClubEventsAvailable } from "@/modules/club-events/application/shared";

export const dynamic = "force-dynamic";

/** The same for every event: a preview in a chat says nothing of it. */
export const metadata: Metadata = {
  title: "Te invitan a un evento | Zaltyko",
  description: "Abre el enlace para ver el evento y apuntar a tu club.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Where the link of an event arrives (ADR-0038). The server never sees the secret: it goes after the «#». */
export default async function EventLinkPage() {
  if (!(await areClubEventsAvailable())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <EventDoor
      signedIn={Boolean(user)}
      clubs={user ? await clubsThatMayJoin(user.id) : []}
      saves={await areEventSavesAvailable()}
    />
  );
}
