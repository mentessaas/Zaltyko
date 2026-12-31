import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CampPage } from "@/components/club/camps/CampPage";
import { Poster, SPORT_LOOKS } from "@/components/club/camps/pieces";
import { EntryShell } from "@/components/club/entry/EntryShellLazy";
import { readPublicCamp } from "@/modules/camps/application/signups";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Apúntate al campus",
  description: "Qué días es, qué hacen y cómo apuntarse.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The page that the club gives around. A wrong link and the switch off give the same 404. */
export default async function PublicCampPage({ params }: { params: Promise<{ token: string }> }) {
  const camp = await readPublicCamp((await params).token);
  if (!camp) notFound();
  return (
    <EntryShell title={camp.status === "cancelled" ? `No se hace: ${camp.name}` : camp.name} description={camp.club} backHref="/" backLabel="Qué es Zaltyko" look={SPORT_LOOKS[camp.sport]}>
      <div className="grid gap-5">
        {camp.status === "cancelled" ? <p>{camp.club} lo ha cancelado. Escríbele si tienes dudas.</p> : (
          <>
            <Poster club={camp.club} sport={camp.sport} sportName={camp.sportName} name={camp.name} when={camp.when} facts={`${camp.hours}. ${camp.price ?? "Gratis"}${camp.place ? `. ${camp.place}` : ""}`} heading="p" />
            <CampPage camp={camp} />
          </>
        )}
      </div>
    </EntryShell>
  );
}
