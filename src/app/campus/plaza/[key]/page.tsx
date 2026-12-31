import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PlacePage } from "@/components/club/camps/PlacePage";
import { Poster, SPORT_LOOKS } from "@/components/club/camps/pieces";
import { EntryShell } from "@/components/club/entry/EntryShellLazy";
import { readPlace } from "@/modules/camps/application/signups";
import { placeTitle } from "@/modules/camps/domain/camp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tu plaza en el campus",
  description: "Cómo está tu plaza y cómo dejarla.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** One place, by its key. A wrong key and a place whose data was erased give the same 404. Opening it changes nothing. */
export default async function CampPlacePage({ params }: { params: Promise<{ key: string }> }) {
  const view = await readPlace((await params).key);
  if (!view) notFound();
  const { camp } = view;
  return (
    <EntryShell title={placeTitle(view)} description={camp.club} backHref="/" backLabel="Qué es Zaltyko" look={SPORT_LOOKS[camp.sport]}>
      <div className="grid gap-5">
        {camp.status === "cancelled" || view.state === "out" ? null : <Poster club={camp.club} sport={camp.sport} sportName={camp.sportName} name={camp.name} when={camp.when} facts={`${camp.hours}. ${camp.price ?? "Gratis"}${camp.place ? `. ${camp.place}` : ""}`} heading="p" />}
        <PlacePage view={view} />
      </div>
    </EntryShell>
  );
}
