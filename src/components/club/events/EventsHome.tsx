"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { cn } from "@/lib/utils";
import type { JoinedSummary } from "@/modules/club-events/application/joined";
import type { SavedSummary } from "@/modules/club-events/application/follow";
import type { OpenSummary } from "@/modules/club-events/application/open";
import type { OrganisedSummary } from "@/modules/club-events/application/organiser";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { EventCard, NextEvent, type EventCardProps } from "./EventHead";
import type { EventDiscipline } from "@/modules/club-events/domain/competition";

import { EventForm } from "./EventForm";
import { ShownEvents } from "./MyEvents";
import { savedCard } from "./SavedEvents";
import { clubs, gymnasts } from "./words";

export interface EventsHomeProps {
  organizationId: string;
  mayWrite: boolean;
  /** Zaltyko has looked at who runs this club: only then it may open an event. */
  checked: boolean;
  today: string;
  currency: string;
  country: string | null;
  disciplines: EventDiscipline[];
  organised: OrganisedSummary[];
  joined: JoinedSummary[];
  /** What whoever looks at it follows, and the club does not go to. */
  saved?: SavedSummary[];
  /** What other clubs and coaches show; null, the open events are off. */
  shown?: OpenSummary[] | null;
}

const HELLO =
  "mailto:hola@zaltyko.com?subject=Queremos%20organizar%20un%20evento";

/** Events of the club: the ones it organises and the ones it goes to. The next ones first, and what is over apart. */
export function EventsHome({
  organizationId,
  mayWrite,
  checked,
  today,
  currency,
  country,
  disciplines,
  organised,
  joined,
  saved = [],
  shown = null,
}: EventsHomeProps) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const query = new URLSearchParams({ organizationId });
  const all = [
    ...organised.map((event) => ({
      event,
      href: `/owner/eventos/${event.id}?${query}`,
      state:
        event.waiting && !event.over && event.status !== "cancelled"
          ? `${gymnasts(event.waiting)} por mirar`
          : null,
      detail: event.clubs
        ? `Lo organiza tu club. ${clubs(event.clubs)}, ${event.inside ? `${gymnasts(event.inside)} dentro` : "nadie dentro todavía"}`
        : "Lo organiza tu club. Todavía no se ha apuntado nadie",
    })),
    ...joined.map((event) => ({
      event,
      href: `/owner/eventos/apuntado/${event.id}?${query}`,
      state: null,
      detail: `Lo organiza ${event.organiser}. ${event.entries ? `Llevas ${gymnasts(event.entries)}` : "Todavía no llevas a nadie"}`,
    })),
    ...saved.flatMap((event) =>
      event.poster
        ? [
            {
              event: { ...event, ...event.poster },
              ...savedCard(event),
              detail: `Lo has guardado. ${savedCard(event).detail}`,
            },
          ]
        : []
    ),
  ];
  const isPast = ({ event }: (typeof all)[number]) =>
    event.over || event.status === "cancelled";
  const next = all
    .filter((one) => !isPast(one))
    .sort((a, b) => (a.event.startsOn < b.event.startsOn ? -1 : 1));
  const past = all
    .filter(isPast)
    .sort((a, b) => (a.event.startsOn > b.event.startsOn ? -1 : 1));
  const create =
    mayWrite && (checked || shown) ? (
      <ClubButton onClick={() => setCreating(true)}>Crear un evento</ClubButton>
    ) : null;
  const ask =
    mayWrite && !checked && !shown ? (
      <ClubButton asChild tone={all.length ? "soft" : "go"}>
        <a href={HELLO}>Escribir a Zaltyko</a>
      </ClubButton>
    ) : null;

  return (
    <>
      {next.length ? (
        <>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-7">
            <h1 className="text-[31px] font-bold lg:text-[40px]">
              {next.length === 1
                ? "Un evento por delante"
                : `${next.length} eventos por delante`}
            </h1>
            {create}
          </div>
          <Cards items={next} first />
        </>
      ) : (
        <EmptyStage
          of="horario"
          as="h1"
          title={
            past.length ? "Sin eventos por delante" : "Invita a otros clubes"
          }
          actions={create ?? ask}
        >
          {create ? (
            <p>
              Crea un amistoso, una exhibición o un campus y pasa un enlace.
              Cada club apunta a sus gimnastas y a ti te llega la lista hecha.
            </p>
          ) : mayWrite ? (
            <p>
              Para organizar uno, primero comprobamos tu club: otros te van a
              mandar nombres de menores. Escríbenos y lo miramos. Para ir al de
              otro club, abre el enlace que te pasen.
            </p>
          ) : (
            <p>
              Cuando la dirección cree uno, o apunte al club al de otro, lo
              verás aquí.
            </p>
          )}
        </EmptyStage>
      )}
      {next.length && ask ? (
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] bg-club-fill p-5">
          <p className="min-w-0 flex-1 basis-72">
            Para organizar un evento tuyo, primero comprobamos el club: otros
            os van a mandar nombres de menores.
          </p>
          {ask}
        </div>
      ) : null}
      <ShownEvents events={shown ?? []} />
      {past.length ? (
        <section aria-labelledby="events-past" className="mt-12">
          <h2 id="events-past" className="mb-4 text-2xl font-bold">
            Los que ya han pasado
          </h2>
          <Cards items={past} />
        </section>
      ) : null}
      {creating ? (
        <EventForm
          organizationId={organizationId}
          country={country}
          disciplines={disciplines}
          currency={currency}
          today={today}
          event={null}
          opens={Boolean(shown)}
          onClose={() => setCreating(false)}
          onSaved={(id) => router.push(`/owner/eventos/${id}?${query}`)}
        />
      ) : null}
    </>
  );
}

const Cards = ({
  items,
  first = false,
}: {
  items: {
    href: string;
    event: EventCardProps["event"];
    state: string | null;
    detail: string;
  }[];
  /** The next one is large. */
  first?: boolean;
}) => (
  <ul className="grid gap-3 sm:grid-cols-2 lg:gap-4">
    {items.map((item, index) => (
      <li
        key={item.href}
        className={cn("grid min-w-0", first && !index && "sm:col-span-2")}
      >
        {first && !index ? <NextEvent {...item} /> : <EventCard {...item} />}
      </li>
    ))}
  </ul>
);
