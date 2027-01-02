import Link from "next/link";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  EVENT_KINDS,
  type EventKind,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

import { ClubIcon } from "../ClubIcon";
import { SUNNY } from "../EmptyStage";
import { Cloth, groupVars } from "../Leotard";
import { pageClip } from "../web/looks";
import { stillOf } from "../web/story/who";
import {
  categoryText,
  kindText,
  dayText,
  EVENT_LOOKS,
  organiserText,
  priceText,
  whenText,
} from "./words";

/** The page of an event wears its leotard to the end: the cloth behind, and each part on a white piece. */
export function EventCloth({
  kind,
  children,
}: {
  kind: EventKind;
  children: ReactNode;
}) {
  const look = EVENT_LOOKS[kind];
  return (
    <div
      style={groupVars(look)}
      className="relative isolate grid grid-cols-[minmax(0,1fr)] gap-2 rounded-[30px] p-2 sm:gap-3 sm:p-3 lg:rounded-[36px] print:block print:p-0"
    >
      <span
        aria-hidden="true"
        className="club-worn absolute inset-0 -z-10 overflow-clip rounded-[inherit] print:hidden"
      >
        <Cloth look={look} />
      </span>
      {children}
    </div>
  );
}

/** One of those pieces. */
export function Piece({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "min-w-0 rounded-[24px] bg-club-bg p-5 sm:p-7 lg:rounded-[28px] lg:p-9 print:rounded-none print:p-0 print:pt-6",
        className
      )}
    >
      <h2 id={id} className="text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The cloth of the event, with what a poster says. The same one for whoever organises, for whoever comes and for who has the link. */
export function EventHead({
  poster,
  back,
  state,
  by = false,
  children,
}: {
  poster: EventPoster;
  back?: { href: string; label: string };
  /** «Cancelado», «Ya ha pasado»: said before the name. */
  state?: string | null;
  /** Say which club organises it. */
  by?: boolean;
  children?: ReactNode;
}) {
  const look = EVENT_LOOKS[poster.kind];
  return (
    <header
      style={groupVars(look)}
      className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7 lg:rounded-[30px] lg:p-9 print:rounded-none print:bg-transparent print:p-0 print:text-[#161a3a]"
    >
      <span className="absolute inset-0 -z-10 print:hidden">
        <Cloth look={look} />
      </span>
      {back ? (
        <Link
          href={back.href}
          className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold underline-offset-4 hover:underline print:hidden"
        >
          <ClubIcon name="siguiente" className="rotate-90" />
          {back.label}
        </Link>
      ) : null}
      {poster.logoUrl ? (
        // On a light piece also at night: most logos are drawn for white paper.
        // eslint-disable-next-line @next/next/no-img-element -- A private link of minutes, already small.
        <img
          src={poster.logoUrl}
          alt={`Logo de ${poster.organiser}`}
          className="mb-4 h-16 max-w-[180px] rounded-[14px] bg-club-paper object-contain p-2 sm:h-20"
        />
      ) : null}
      <p className="text-lg font-semibold">
        {[kindText(poster), state].filter(Boolean).join(". ")}
      </p>
      <h1 className="mt-1.5 max-w-[20ch] text-balance break-words text-[clamp(33px,5vw,58px)] font-bold !leading-[1.04]">
        {poster.title}
      </h1>
      <p className="mt-3 max-w-[56ch] text-lg leading-snug lg:text-xl">
        {whenText(poster)}. {poster.place}.
        {by ? ` Lo organiza ${organiserText(poster)}.` : ""}
      </p>
      {children ? (
        <div className="mt-6 flex flex-wrap items-center gap-2 print:hidden">
          {children}
        </div>
      ) : null}
    </header>
  );
}

/** The rest of the poster: what is asked before saying yes. */
export function PosterFacts({
  poster,
  className,
}: {
  poster: EventPoster;
  className?: string;
}) {
  const facts: [string, ReactNode][] = [
    ["Apuntarse", `Hasta el ${dayText(poster.closesOn)}`],
    [
      "Precio",
      poster.priceCents || poster.teamPriceCents
        ? `${priceText(poster)}. Se paga a ${poster.organiser}, no por aquí.`
        : "Gratis",
    ],
    ...(poster.places
      ? [["Plazas", `${poster.places} en total`] as [string, ReactNode]]
      : []),
    ...(poster.clubPlaces || poster.asksJudge
      ? [
          [
            "Cada club",
            [
              poster.clubPlaces
                ? `Hasta ${poster.clubPlaces} ${poster.clubPlaces === 1 ? "gimnasta" : "gimnastas"}`
                : null,
              poster.asksJudge ? "Trae a alguien para puntuar" : null,
            ]
              .filter(Boolean)
              .join(". "),
          ] as [string, ReactNode],
        ]
      : []),
    // The course of a coach has none.
    ...(poster.categories.length
      ? [
          [
            "Categorías",
            <List
              key="categories"
              items={poster.categories.map(
                (one) =>
                  `${categoryText(one)}${one.places ? `, ${one.places} plazas` : ""}`
              )}
            />,
          ] as [string, ReactNode],
        ]
      : []),
    ...(poster.details
      ? [
          [
            "Más cosas",
            <span key="details" className="whitespace-pre-line">
              {poster.details}
            </span>,
          ] as [string, ReactNode],
        ]
      : []),
    ...(poster.contact
      ? [["Contacto", poster.contact] as [string, ReactNode]]
      : []),
  ];
  return (
    <dl className={cn("grid gap-4", className)}>
      {facts.map(([label, value]) => (
        <div
          key={label}
          className="grid min-w-0 gap-0.5 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4"
        >
          <dt className="text-club-soft">{label}</dt>
          <dd className="min-w-0 break-words font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const List = ({ items }: { items: string[] }) =>
  items.length === 1 ? (
    items[0]
  ) : (
    <ul className="grid gap-1">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );

export interface EventCardProps {
  href: string;
  event: {
    kind: EventKind;
    title: string;
    startsOn: string;
    endsOn: string;
    place: string;
    over: boolean;
    status: string;
  };
  /** What is there to know now: «3 gimnastas por mirar». */
  detail: ReactNode;
  state?: ReactNode;
}

/** The next event: the stage of the club, in the light cloth of its kind and with a gymnast. */
export function NextEvent({ href, event, detail, state }: EventCardProps) {
  const look = EVENT_LOOKS[event.kind];
  return (
    <Link
      href={href}
      style={groupVars(look)}
      className={cn(SUNNY, "block [--club-focus-offset:3px]")}
    >
      <Cloth look={look} />
      <span className="relative grid items-center gap-x-10 gap-y-3 px-6 pb-7 pt-6 sm:px-9 md:min-h-[min(50vh,430px)] md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:px-14">
        <span className="grid min-w-0 justify-items-start gap-2.5">
          <span className="text-lg font-semibold">
            {EVENT_KINDS[event.kind]}
          </span>
          <b className="text-balance break-words font-club-display text-[clamp(32px,4.4vw,58px)] font-bold leading-none">
            {event.title}
          </b>
          <span className="max-w-[42ch] text-lg leading-snug lg:text-xl">
            {whenText(event)}. {event.place}
          </span>
          {state ? (
            <span className="mt-1 rounded-lg bg-club-ink px-3 py-1.5 font-semibold text-white">
              {state}
            </span>
          ) : null}
          <span className="font-semibold">{detail}</span>
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element -- six kilobytes, already in its size. */}
        <img
          src={stillOf({ clip: pageClip(look), look })}
          alt=""
          width={776}
          height={656}
          className="mx-auto h-auto w-full max-w-[260px] max-md:order-first max-md:-my-4 md:max-w-[480px]"
        />
      </span>
    </Link>
  );
}

/** One event in the list, in its colours. What is over steps back. */
export function EventCard({ href, event, detail, state }: EventCardProps) {
  const look = EVENT_LOOKS[event.kind];
  const worn = event.over || event.status === "cancelled";
  return (
    <Link
      href={href}
      style={groupVars(look)}
      className={cn(
        "club-edge relative isolate grid content-start gap-1 overflow-clip rounded-[22px] p-5 sm:p-6",
        worn
          ? "club-worn"
          : "bg-group text-club-paper [--club-focus-offset:3px]"
      )}
    >
      <span className="absolute inset-0 -z-10">
        <Cloth look={look} />
      </span>
      <span className="font-semibold">
        {worn
          ? `${EVENT_KINDS[event.kind]}. ${event.status === "cancelled" ? "Cancelado" : "Ya ha pasado"}`
          : EVENT_KINDS[event.kind]}
      </span>
      <b className="break-words font-club-display text-[26px] font-bold leading-[1.08]">
        {event.title}
      </b>
      <span className="mt-1">
        {whenText(event)}. {event.place}
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-2 font-semibold">
        {state ? (
          <span className="rounded-lg bg-club-paper px-2.5 py-1 text-club-paper-ink">
            {state}
          </span>
        ) : null}
        {detail}
      </span>
    </Link>
  );
}
