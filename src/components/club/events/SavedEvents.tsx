import type { SavedSummary } from "@/modules/club-events/application/follow";
import { SAVED_EVENTS_PATH } from "@/modules/club-events/domain/club-event-link";

import { EmptyStage, StageHeader } from "../EmptyStage";
import { EventCard } from "./EventHead";
import { dayText } from "./words";

/** What a card of a followed event says of itself. */
export const savedCard = (event: SavedSummary) => ({
  href: `${SAVED_EVENTS_PATH}/${event.id}`,
  state: event.changed && !event.over ? "Ha cambiado" : null,
  detail: event.taking
    ? `Lo organiza ${event.organiser}. Se apunta hasta el ${dayText(event.poster!.closesOn)}`
    : `Lo organiza ${event.organiser}`,
});

/** The events that a person follows, from the nearest. Those that can no longer be read say whom to ask. */
export function SavedEvents({ events }: { events: SavedSummary[] }) {
  const readable = events.filter(({ poster }) => poster);
  const cut = events.filter(({ poster, over }) => !poster && !over);
  const isPast = ({ over, status }: SavedSummary) =>
    over || status === "cancelled";
  const next = readable.filter((event) => !isPast(event));
  const past = readable.filter(isPast);
  if (!events.length) {
    return (
      <EmptyStage of="horario" as="h1" title="No has guardado ningún evento">
        <p>
          Abre el enlace que te pasen de un amistoso o una competición y pulsa
          «Guardar el evento». Aquí verás si cambia el día, la hora o el lugar.
        </p>
      </EmptyStage>
    );
  }
  return (
    <>
      <div className="mb-4 lg:mb-6">
        <StageHeader of="horario" title="Eventos guardados">
          <p className="mt-2 max-w-[34ch] text-lg leading-snug">
            Solo los ves tú. Quien los organiza no sabe que los sigues.
          </p>
        </StageHeader>
      </div>
      {next.length ? <Cards events={next} /> : null}
      {cut.length ? (
        <ul className="mt-4 grid gap-2">
          {cut.map(({ id, organiser }) => (
            <li key={id} className="rounded-[22px] bg-club-fill p-5">
              <a
                href={`${SAVED_EVENTS_PATH}/${id}`}
                className="break-words text-lg font-semibold underline underline-offset-4"
              >
                Un evento de {organiser}
              </a>
              <p>
                El enlace que tenías ya no sirve. Si sigue en pie, pídeles el nuevo.
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {past.length ? (
        <section aria-labelledby="saved-past" className="mt-12">
          <h2 id="saved-past" className="mb-4 text-2xl font-bold">
            Los que ya han pasado o se han cancelado
          </h2>
          <Cards events={past} />
        </section>
      ) : null}
    </>
  );
}

const Cards = ({ events }: { events: SavedSummary[] }) => (
  <ul className="grid gap-3 sm:grid-cols-2 lg:gap-4">
    {events.map((event) => (
      <li key={event.id} className="grid min-w-0">
        <EventCard {...savedCard(event)} event={{ ...event, ...event.poster! }} />
      </li>
    ))}
  </ul>
);
