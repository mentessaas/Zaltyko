"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { SavedSummary } from "@/modules/club-events/application/follow";
import type { OpenSummary } from "@/modules/club-events/application/open";
import { OPEN_EVENT_PATH } from "@/modules/club-events/domain/open-event";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { CoachEventForm } from "./CoachEventForm";
import { EventCard, NextEvent, type EventCardProps } from "./EventHead";
import { savedCard } from "./SavedEvents";

type Card = EventCardProps & { id: string };
export const openCard = (event: OpenSummary, detail = `Lo organiza ${event.organiser}`): Card => ({ id: event.id, href: `${OPEN_EVENT_PATH}/${event.id}`, event, detail });

export function ShownEvents({ events, title = "De otros clubes y entrenadoras" }: { events: OpenSummary[]; title?: string }) {
  if (!events.length) return null;
  return (
    <section aria-labelledby="events-shown" className="mt-12">
      <h2 id="events-shown" className="mb-4 text-2xl font-bold">
        {title}
      </h2>
      <Cards cards={events.map((event) => openCard(event))} />
    </section>
  );
}

const Cards = ({ cards }: { cards: Card[] }) => (
  <ul className="grid gap-3 sm:grid-cols-2 lg:gap-4">
    {cards.map(({ id, ...card }) => (
      <li key={id} className="grid min-w-0">
        <EventCard {...card} />
      </li>
    ))}
  </ul>
);

/** The events of a person: the ones she goes to, the ones she keeps, the ones she opened as a coach, and what others show. */
export function MyEvents({
  going,
  own,
  saved,
  shown,
  coach,
  today,
}: {
  going: OpenSummary[];
  own: OpenSummary[];
  saved: SavedSummary[];
  shown: OpenSummary[];
  /** She may open one; null, she may not. */
  coach: { currency: string } | null;
  today: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const mine = new Set([...going, ...own].map(({ id }) => id));
  const all: Card[] = [
    ...own.map((event) => openCard(event, "Lo organizas tú")),
    ...going.map((event) => openCard(event, `Vas a ir. Lo organiza ${event.organiser}`)),
    ...saved.flatMap((event) => (event.poster && !mine.has(event.id) ? [{ id: event.id, ...savedCard(event), event: { ...event, ...event.poster }, detail: `Guardado. ${savedCard(event).detail}` }] : [])),
  ];
  const isPast = ({ event }: Card) => event.over || event.status === "cancelled";
  const next = all.filter((card) => !isPast(card)).sort((a, b) => (a.event.startsOn < b.event.startsOn ? -1 : 1));
  const past = all.filter(isPast).sort((a, b) => (a.event.startsOn > b.event.startsOn ? -1 : 1));
  const cut = saved.filter(({ poster, over }) => !poster && !over);
  const create = coach ? <ClubButton onClick={() => setCreating(true)}>Crear un evento</ClubButton> : null;
  return (
    <>
      {next.length ? (
        <>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-7">
            <h1 className="text-[31px] font-bold lg:text-[40px]">{next.length === 1 ? "Un evento por delante" : `${next.length} eventos por delante`}</h1>
            {create}
          </div>
          <NextEvent {...next[0]!} />
          {next.length > 1 ? (
            <div className="mt-3 lg:mt-4">
              <Cards cards={next.slice(1)} />
            </div>
          ) : null}
        </>
      ) : (
        <EmptyStage of="horario" as="h1" title="Sin eventos por delante" actions={create ?? undefined}>
          <p>{coach ? "Crea un curso o una exhibición, o apúntate a uno de los de abajo. Los que guardes salen aquí." : "Cuando vayas a uno o lo guardes, lo verás aquí. Quien organiza no sabe quién lo guarda."}</p>
        </EmptyStage>
      )}
      {cut.length ? (
        <ul className="mt-4 grid gap-2">
          {cut.map(({ id, organiser }) => (
            <li key={id} className="rounded-[22px] bg-club-fill p-5">
              <b className="break-words text-lg font-semibold">Un evento de {organiser}</b>
              <p>Ya no puedes verlo. Si sigue en pie, pide el enlace nuevo.</p>
            </li>
          ))}
        </ul>
      ) : null}
      <ShownEvents events={shown.filter(({ id }) => !all.some((card) => card.id === id))} title="Para apuntarte" />
      {past.length ? (
        <section aria-labelledby="mine-past" className="mt-12">
          <h2 id="mine-past" className="mb-4 text-2xl font-bold">
            Los que ya han pasado o se han cancelado
          </h2>
          <Cards cards={past} />
        </section>
      ) : null}
      {creating && coach ? <CoachEventForm currency={coach.currency} today={today} event={null} onClose={() => setCreating(false)} onSaved={(id) => router.push(`${OPEN_EVENT_PATH}/${id}`)} /> : null}
    </>
  );
}
