import type { Metadata } from "next";
import Link from "next/link";

import { StageHeader } from "@/components/club/EmptyStage";
import { whenText } from "@/components/club/events/words";
import { EVENT_KINDS } from "@/modules/club-events/domain/club-event";
import { OPEN_EVENT_PATH, SEEN_BY } from "@/modules/club-events/domain/open-event";
import { listForReview } from "@/modules/club-events/application/open";
import { listPagesForReview } from "@/modules/club-page/application/club-page";
import { CLUB_PAGE_PATH, WHOM } from "@/modules/club-page/domain/club-page";

import { requireAdminViewer } from "../viewer";
import { Review } from "./Review";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Eventos y fichas | Zaltyko por dentro", robots: { index: false, follow: false } };

/** What others can see and nobody has looked at, first (ADR-0042). */
export default async function AdminPublicPages() {
  await requireAdminViewer();
  const [events, pages] = await Promise.all([listForReview(), listPagesForReview()]);
  return (
    <>
      <StageHeader of="horario" title="Eventos y fichas" />
      <section aria-labelledby="admin-events" className="mt-8">
        <h2 id="admin-events" className="text-2xl font-bold">
          Eventos por venir
        </h2>
        {events.length ? null : <p className="mt-2 text-club-soft">Ninguno por ahora.</p>}
        <ul className="mt-2">
          {events.map((event) => {
            const pending = !event.reviewed && !event.checked;
            return (
              <li key={event.id} className="border-t border-club-line py-4 first:border-0">
                <p className="break-words text-lg font-semibold">
                  {event.hidden ? event.title : <Link href={`${OPEN_EVENT_PATH}/${event.id}`} className="underline underline-offset-4">{event.title}</Link>}
                </p>
                <p className="break-words text-club-soft">
                  {EVENT_KINDS[event.kind]}. {whenText(event)}. {event.organiser}
                  {event.checked ? ", club comprobado" : event.organizationId ? ", club sin comprobar" : ", entrenadora"}. Lo ve: {SEEN_BY[event.seenBy][0].toLowerCase()}.
                  {event.hidden ? " Retirado." : pending ? " Sin mirar." : ""}
                </p>
                <Review what="event" id={event.id} name={event.title} hidden={event.hidden} pending={pending} />
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="admin-pages" className="mt-12">
        <h2 id="admin-pages" className="text-2xl font-bold">
          Fichas de clubes
        </h2>
        {pages.length ? null : <p className="mt-2 text-club-soft">Ninguna por ahora.</p>}
        <ul className="mt-2">
          {pages.map((page) => (
            <li key={page.id} className="border-t border-club-line py-4 first:border-0">
              <p className="break-words text-lg font-semibold">
                {page.hidden ? page.name : <Link href={`${CLUB_PAGE_PATH}/${page.slug}`} className="underline underline-offset-4">{page.name}</Link>}
              </p>
              <p className="break-words text-club-soft">
                {page.city}, {page.checked ? "club comprobado" : "club sin comprobar"}. La encuentra: {WHOM[page.foundBy].toLowerCase()}.{page.hidden ? " Retirada." : ""}
              </p>
              {page.about ? <p className="mt-1 max-w-[62ch] break-words">{page.about}</p> : null}
              <Review what="club" id={page.id} name={page.name} hidden={page.hidden} pending={false} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
