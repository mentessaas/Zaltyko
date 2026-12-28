import Link from "next/link";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  EVENT_KINDS,
  type EventKind,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

import { ClubIcon } from "../ClubIcon";
import { Cloth, groupVars } from "../Leotard";
import {
  categoryText,
  dayText,
  EVENT_LOOKS,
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
      className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-8 lg:rounded-[30px] lg:p-11 print:rounded-none print:bg-transparent print:p-0 print:text-[#161a3a]"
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
      <p className="text-lg font-semibold">
        {state
          ? `${EVENT_KINDS[poster.kind]}. ${state}`
          : EVENT_KINDS[poster.kind]}
      </p>
      <h1 className="mt-1.5 max-w-[20ch] text-balance break-words text-[clamp(33px,5vw,58px)] font-bold !leading-[1.04]">
        {poster.title}
      </h1>
      <p className="mt-3 max-w-[56ch] text-lg leading-snug lg:text-xl">
        {whenText(poster)}. {poster.place}.
        {by ? ` Lo organiza ${poster.organiser}.` : ""}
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
      poster.priceCents
        ? `${priceText(poster)}. Se paga a ${poster.organiser}, no por aquí.`
        : "Gratis",
    ],
    ...(poster.places
      ? [["Plazas", `${poster.places} en total`] as [string, ReactNode]]
      : []),
    [
      "Categorías",
      <List
        key="categories"
        items={poster.categories.map(
          (one) =>
            `${categoryText(one)}${one.places ? `, ${one.places} plazas` : ""}`
        )}
      />,
    ],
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

/** One event in the list, in its colours. What is over steps back. */
export function EventCard({
  href,
  event,
  detail,
  state,
  large = false,
}: {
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
  /** The next one, across the whole page. */
  large?: boolean;
}) {
  const look = EVENT_LOOKS[event.kind];
  const worn = event.over || event.status === "cancelled";
  return (
    <Link
      href={href}
      style={groupVars(look)}
      className={cn(
        "club-edge relative isolate grid content-start gap-1 overflow-clip rounded-[22px] p-5 sm:p-6",
        large &&
          "sm:min-h-[260px] sm:content-center sm:gap-2.5 lg:rounded-[30px] lg:p-11 lg:text-lg",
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
      <b
        className={cn(
          "break-words font-club-display text-[26px] font-bold leading-[1.08]",
          large && "text-[clamp(28px,4vw,50px)]"
        )}
      >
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
