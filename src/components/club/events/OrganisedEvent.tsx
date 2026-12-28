"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type {
  OrganisedEvent as Organised,
  OrganiserClub,
  OrganiserEntry,
} from "@/modules/club-events/application/organiser";
import {
  DECIDE_MAX,
  EVENT_LINK_PATH,
  fits,
  NAMES_DAYS,
} from "@/modules/club-events/domain/club-event";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { money } from "../gymnasts/facts";
import { fieldClass } from "../schedule/fields";
import { OrderOfPassing, Results } from "./Competition";
import {
  amountOf,
  type EventDiscipline,
} from "@/modules/club-events/domain/competition";

import { EventForm } from "./EventForm";
import { EventCloth, EventHead, Piece, PosterFacts } from "./EventHead";
import { useEventCommand } from "./useEventCommand";
import { clubs as clubsText, dayText, gymnasts, inviteText } from "./words";

type Command = ReturnType<typeof useEventCommand>[0];
type Row = OrganiserEntry & { club: string };

const nameOf = (entry: OrganiserEntry) =>
  `${entry.givenName} ${entry.familyName}`;
const is = (status: OrganiserEntry["status"]) => (entry: OrganiserEntry) =>
  entry.status === status;

/** The event for the club that organises it: pass the link, look at who arrives, and the list for the day. */
export function OrganisedEvent({
  organizationId,
  country,
  disciplines,
  mayWrite,
  today,
  event,
  season,
}: {
  organizationId: string;
  country: string | null;
  disciplines: EventDiscipline[];
  mayWrite: boolean;
  today: string;
  event: Organised;
  /** The macrocycles of the club, when there are. */
  season?: ReactNode;
}) {
  const { poster, clubs, over, showsNames } = event;
  const router = useRouter();
  const [command, status] = useEventCommand(
    `/api/v1/owner/events/${event.id}`,
    organizationId
  );
  const [open, setOpen] = useState<"link" | "change" | null>(null);
  /** What goes on paper: only one of the three at a time. */
  const [paper, setPaper] = useState<"list" | "order" | "results">("list");
  const print = (what: typeof paper) => {
    flushSync(() => setPaper(what));
    // On a phone the page is taken after this returns: it goes back when the paper is done.
    window.addEventListener("afterprint", () => setPaper("list"), {
      once: true,
    });
    window.print();
  };
  const cancelled = event.status === "cancelled";
  const alive = !over && !cancelled;
  const may = mayWrite && alive;
  const query = new URLSearchParams({ organizationId });
  const waiting =
    showsNames && alive
      ? clubs
          .map((club) => ({
            ...club,
            entries: club.entries.filter(is("sent")),
          }))
          .filter(({ entries }) => entries.length)
      : [];
  const waitingCount = waiting.reduce(
    (sum, { entries }) => sum + entries.length,
    0
  );
  const inside = clubs.reduce(
    (sum, { entries }) => sum + entries.filter(is("accepted")).length,
    0
  );
  const came = clubs.filter(({ entries }) =>
    entries.some(is("accepted"))
  ).length;
  /** Also the ones that were crossed out: they are on the list that somebody printed. */
  const someoneIn = clubs.some(({ entries }) =>
    entries.some((entry) => entry.status !== "sent")
  );
  const state = cancelled
    ? "Cancelado"
    : over
      ? "Ya ha pasado"
      : event.status === "closed"
        ? "Inscripción cerrada"
        : null;

  const own = async () => {
    try {
      const { id } = await clubRequest<{ id: string }>(
        "/api/v1/owner/joined-events",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ organizationId, eventId: event.id }),
        }
      );
      router.push(`/owner/eventos/apuntado/${id}?${query}`);
    } catch (cause) {
      command.say(errorText(cause));
    }
  };

  const bringOwn =
    may && event.taking && !event.ownParticipationId ? (
      <ClubButton tone="soft" onClick={() => void own()}>
        Apuntar gimnastas de vuestro club
      </ClubButton>
    ) : null;

  return (
    <EventCloth kind={poster.kind}>
      <EventHead
        poster={poster}
        state={state}
        back={{ href: `/owner/eventos?${query}`, label: "Eventos" }}
      >
        {may && event.linkToken && event.taking ? (
          <ClubButton tone="onGroup" onClick={() => setOpen("link")}>
            Pasar el enlace
          </ClubButton>
        ) : null}
        {may && !event.linkToken && event.checked && event.taking ? (
          <ClubButton
            tone="onGroup"
            disabled={command.busy}
            onClick={() =>
              void command.send(
                [{ action: "new_link" }],
                "Hecho: el evento tiene un enlace nuevo."
              )
            }
          >
            Crear un enlace
          </ClubButton>
        ) : null}
        {may ? (
          <ClubButton tone="ghost" onClick={() => setOpen("change")}>
            Cambiar
          </ClubButton>
        ) : null}
      </EventHead>
      <ClubNotice
        ref={status}
        onClose={command.clear}
        above={waitingCount > 0 && may}
      >
        {command.said}
      </ClubNotice>

      {alive && !event.checked ? (
        <p className="rounded-[24px] bg-club-bg p-5 font-medium sm:p-7 print:hidden">
          Tenemos que volver a comprobar tu club. Hasta entonces el enlace no
          funciona y nadie más puede apuntarse. Escríbenos a hola@zaltyko.com y
          lo miramos.
        </p>
      ) : null}

      <div aria-busy={command.busy} className="contents">
        {waiting.length ? (
          <Waiting
            key={waiting
              .flatMap(({ entries }) =>
                entries.map(({ id, revision }) => `${id}${revision}`)
              )
              .join()}
            event={event}
            clubs={waiting}
            count={waitingCount}
            mayWrite={may}
            command={command}
          />
        ) : null}

        {!clubs.length ? (
          <Piece
            title={
              alive
                ? "Todavía no se ha apuntado nadie"
                : "No se apuntó ningún club"
            }
            className="print:hidden"
          >
            {alive ? (
              <p className="mt-2 max-w-[56ch]">
                Pasa el enlace por el grupo donde ya estáis los clubes. Cada uno
                entra con su cuenta, apunta a sus gimnastas y aquí dices quién
                entra.
              </p>
            ) : null}
            {bringOwn ? <div className="mt-4">{bringOwn}</div> : null}
          </Piece>
        ) : showsNames && waitingCount && !someoneIn ? null : showsNames ? (
          <Inside
            event={event}
            printing={paper === "list"}
            onPrint={() => print("list")}
            organizationId={organizationId}
            mayWrite={may}
            mayDownload={mayWrite}
            command={command}
          />
        ) : (
          <Piece
            title={
              cancelled
                ? "Está cancelado"
                : came
                  ? `${came === 1 ? "Vino" : "Vinieron"} ${clubsText(came)}`
                  : "No vino ningún club"
            }
            className="print:hidden"
          >
            <p className="mt-2 max-w-[56ch]">
              {cancelled
                ? "Al cancelarlo dejaste de ver los nombres que habían mandado los demás clubes."
                : event.over
                  ? `Los nombres se borran ${NAMES_DAYS} días después del evento. Se queda el número de gimnastas de cada club.`
                  : "Ahora mismo no puedes ver los nombres. Escríbenos a hola@zaltyko.com."}
            </p>
          </Piece>
        )}

        {clubs.length ? (
          <Clubs
            event={event}
            mayWrite={mayWrite && !cancelled}
            organizationId={organizationId}
            command={command}
          >
            {bringOwn}
          </Clubs>
        ) : null}
        {inside && showsNames ? (
          <>
            <OrderOfPassing
              key={`order ${poster.categories.map(({ id }) => id).join()}`}
              event={event}
              mayWrite={mayWrite}
              command={command}
              printing={paper === "order"}
              onPrint={() => print("order")}
            />
            <Results
              event={event}
              mayWrite={mayWrite}
              command={command}
              printing={paper === "results"}
              onPrint={() => print("results")}
            />
          </>
        ) : null}

        {season}

        <Piece title="Lo que ven los clubes" className="print:hidden">
          <PosterFacts poster={poster} className="mt-4 max-w-[760px]" />
          {may && !poster.logoUrl ? (
            <p className="mt-4 max-w-[60ch] text-club-soft">
              Vuestro logo sale en el cartel si lo subís en{" "}
              <Link
                href={`/owner/settings?organizationId=${organizationId}`}
                className="font-semibold underline underline-offset-4"
              >
                Ajustes
              </Link>
              .
            </p>
          ) : null}
        </Piece>
        {may ? (
          <More
            event={event}
            inside={inside}
            pastDeadline={poster.closesOn < today}
            command={command}
          />
        ) : null}
      </div>

      {open === "link" && event.linkToken ? (
        <ShareLink
          event={event}
          token={event.linkToken}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "change" ? (
        <EventForm
          organizationId={organizationId}
          country={country}
          disciplines={disciplines}
          currency={poster.currency}
          today={today}
          event={{
            id: event.id,
            revision: event.revision,
            poster,
            clubs: clubs.length,
          }}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            command.say("Guardado.");
            command.read();
          }}
        />
      ) : null}
    </EventCloth>
  );
}

/** As in the roll call: all of them are in, and she touches the ones that are not. Nothing is said until she saves. */
function Waiting({
  event,
  clubs,
  count,
  mayWrite,
  command,
}: {
  event: Organised;
  clubs: OrganiserClub[];
  count: number;
  mayWrite: boolean;
  command: Command;
}) {
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const all = clubs.flatMap(({ entries }) => entries);
  const isIn = all.filter(({ id }) => !out.has(id));
  const isOut = all.filter(({ id }) => out.has(id));
  /** The server takes so many at once. */
  const inParts = (action: "accept" | "refuse", entries: OrganiserEntry[]) =>
    Array.from(
      { length: Math.ceil(entries.length / DECIDE_MAX) },
      (_, part) => ({
        action,
        entries: entries
          .slice(part * DECIDE_MAX, (part + 1) * DECIDE_MAX)
          .map(({ id, revision }) => ({ id, revision })),
      })
    );
  const label = !isOut.length
    ? `Aceptar ${gymnasts(count)}`
    : !isIn.length
      ? `Dejar fuera ${gymnasts(count)}`
      : `Aceptar ${isIn.length} y dejar fuera ${isOut.length}`;
  /** Why it could not be done, beside the button. */
  const [error, setError] = useState<string | null>(null);
  const save = async () =>
    setError(
      await command.send(
        [...inParts("accept", isIn), ...inParts("refuse", isOut)],
        isIn.length
          ? `${gymnasts(isIn.length)} más dentro.`
          : "Hecho. Sus clubes verán que no entran.",
        true
      )
    );
  // How many fit, before she presses: of the event and of each category.
  const inside = event.clubs.flatMap(({ entries }) =>
    entries.filter(is("accepted"))
  );
  const room = [
    {
      name: "En total",
      places: event.poster.places,
      asked: isIn.length,
      taken: inside.length,
    },
    ...event.categories.map(({ id, name, places }) => ({
      name,
      places,
      asked: isIn.filter(({ categoryId }) => categoryId === id).length,
      taken: inside.filter(({ categoryId }) => categoryId === id).length,
    })),
  ].flatMap(({ name, places, asked, taken }) =>
    places && asked ? [{ name, asked, left: Math.max(0, places - taken) }] : []
  );
  return (
    <Piece title={`${gymnasts(count)} por mirar`} className="print:hidden">
      {mayWrite ? (
        <p className="mt-1 text-club-soft">
          Entran todos estos nombres. Toca el que no.
        </p>
      ) : null}
      {room.length ? (
        <ul className="mt-2">
          {room.map(({ name, asked, left }) => (
            <li
              key={name}
              className={cn(
                "font-medium",
                asked > left && "font-semibold text-club-due"
              )}
            >
              {name}: {asked} {asked === 1 ? "nombre" : "nombres"},{" "}
              {left === 1 ? "queda 1 plaza" : `quedan ${left} plazas`}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4 grid gap-6">
        {clubs.map((club) => (
          <div key={club.id}>
            <h3 className="mb-2 text-lg font-semibold">{club.name}</h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {club.entries.map((entry) => {
                const off = out.has(entry.id);
                const category = event.categories.find(
                  ({ id }) => id === entry.categoryId
                );
                const other =
                  category &&
                  entry.birthYear &&
                  !fits(category, entry.birthYear);
                return (
                  <li key={entry.id} className="grid min-w-0">
                    <button
                      type="button"
                      disabled={!mayWrite || command.busy}
                      aria-pressed={!off}
                      onClick={() =>
                        setOut((now) =>
                          now.has(entry.id)
                            ? new Set([...now].filter((id) => id !== entry.id))
                            : new Set([...now, entry.id])
                        )
                      }
                      className={cn(
                        "grid min-h-16 content-center rounded-[18px] px-4 py-2.5 text-left",
                        off ? "bg-club-fill text-club-soft" : "club-absent"
                      )}
                    >
                      <span
                        className={cn(
                          "break-words text-lg font-semibold leading-tight",
                          off && "line-through"
                        )}
                      >
                        {nameOf(entry)}
                      </span>
                      <span className="text-[15px] leading-snug">
                        {off
                          ? "No entra"
                          : [
                              entry.birthYear,
                              category?.name,
                              entry.team,
                              entry.coachName,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                        {!off && other ? (
                          <b className="block text-club-due">
                            Por su año, esta no es su categoría
                          </b>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {mayWrite ? (
        <div className="sticky bottom-[calc(var(--club-tabs-height,0px)+8px)] z-10 mt-4 grid gap-2 rounded-[20px] bg-club-bg p-2 shadow-[0_0_0_1px_var(--club-line),0_8px_24px_#0b0d2026] lg:bottom-4 lg:w-fit">
          <p
            role="alert"
            className="px-2 pt-1 font-semibold text-club-due empty:hidden"
          >
            {error}
          </p>
          <ClubButton
            className="w-full"
            disabled={command.busy}
            onClick={() => void save()}
          >
            {command.busy ? "Un momento…" : label}
          </ClubButton>
        </div>
      ) : null}
    </Piece>
  );
}

/** The list for the table, by category. It is what is printed. */
function Inside({
  event,
  printing,
  onPrint,
  organizationId,
  mayWrite,
  mayDownload,
  command,
}: {
  event: Organised;
  printing: boolean;
  onPrint: () => void;
  organizationId: string;
  mayWrite: boolean;
  mayDownload: boolean;
  command: Command;
}) {
  const [busy, setBusy] = useState(false);
  const [takingOut, setTaking] = useState<string | null>(null);
  const inSpanish = new Intl.Collator("es", { sensitivity: "base" });
  const everybody: Row[] = event.clubs
    .flatMap((club) =>
      club.entries.map((entry) => ({ ...entry, club: club.name }))
    )
    .filter(({ status, givenName }) => status !== "sent" && givenName)
    .sort(
      (a, b) =>
        inSpanish.compare(a.familyName ?? "", b.familyName ?? "") ||
        inSpanish.compare(a.givenName ?? "", b.givenName ?? "")
    );
  const inside = everybody.filter(is("accepted")).length;

  const download = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/v1/owner/events/${event.id}/list`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId }),
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(
          (
            (await response.json().catch(() => null)) as {
              detail?: string;
            } | null
          )?.detail ?? ""
        );
      const address = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = address;
      link.download = "lista-del-evento.csv";
      link.click();
      URL.revokeObjectURL(address);
      command.say(
        "Lista descargada. Lleva nombres de menores: borra el archivo cuando acabe el evento."
      );
    } catch (cause) {
      command.say(
        (cause instanceof Error &&
          !(cause instanceof TypeError) &&
          cause.message) ||
          "No se ha podido descargar. Vuelve a intentarlo."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Piece
      className={printing ? undefined : "print:hidden"}
      title={
        inside
          ? `${gymnasts(inside)} dentro${event.poster.places ? ` de ${event.poster.places} plazas` : ""}`
          : "Nadie dentro todavía"
      }
    >
      {everybody.length ? (
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <ClubButton tone="soft" onClick={onPrint}>
            Imprimir
          </ClubButton>
          {mayDownload ? (
            <ClubButton
              tone="soft"
              disabled={busy}
              onClick={() => void download()}
            >
              {busy ? "Un momento…" : "Bajar para Excel"}
            </ClubButton>
          ) : null}
        </div>
      ) : null}
      {event.categories.map((category) => {
        const rows = everybody.filter(
          ({ categoryId }) => categoryId === category.id
        );
        if (!rows.length) return null;
        const count = rows.filter(is("accepted")).length;
        return (
          <div key={category.id} className="mt-6">
            <h3 className="text-lg font-semibold">
              {category.name}, {count}
              {category.places ? ` de ${category.places}` : ""}
            </h3>
            <ul className="mt-1">
              {rows.map((entry) => {
                const gone = entry.status === "withdrawn";
                return (
                  <li
                    key={entry.id}
                    className="grid min-h-14 break-inside-avoid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-club-line py-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] print:min-h-0 print:grid-cols-[1.2fr_1fr] print:py-1"
                  >
                    <span
                      className={cn(
                        "min-w-0 break-words font-semibold",
                        gone && "text-club-soft"
                      )}
                    >
                      {gone ? <s>{nameOf(entry)}</s> : nameOf(entry)}
                      <span className="font-normal text-club-soft">
                        {gone ? " Baja" : ` ${entry.birthYear}`}
                      </span>
                    </span>
                    <span className="min-w-0 break-words text-[15px] max-sm:col-start-1 print:col-start-2">
                      {entry.club}
                      {entry.team ? `, ${entry.team}` : null}
                      {entry.coachName ? (
                        <span className="text-club-soft">
                          , con {entry.coachName}
                        </span>
                      ) : null}
                    </span>
                    {mayWrite && !gone ? (
                      <ClubButton
                        tone="ghost"
                        className="px-2 text-club-soft max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 print:hidden"
                        disabled={command.busy}
                        aria-label={`Sacar a ${nameOf(entry)}`}
                        onClick={() => setTaking(entry.id)}
                      >
                        Sacar
                      </ClubButton>
                    ) : null}
                    {takingOut === entry.id ? (
                      <div className="col-span-full print:hidden">
                        <Sure
                          title={`¿Sacar a ${nameOf(entry)}?`}
                          yes="Sí, sacar"
                          no="No, sigue dentro"
                          busy={command.busy}
                          onNo={() => setTaking(null)}
                          onYes={() =>
                            void command
                              .send(
                                [
                                  {
                                    action: "refuse",
                                    entries: [
                                      {
                                        id: entry.id,
                                        revision: entry.revision,
                                      },
                                    ],
                                  },
                                ],
                                `${nameOf(entry)} ya no está dentro.`
                              )
                              .then(() => setTaking(null))
                          }
                        >
                          Deja de estar en tu lista y su club verá que no entra.
                          Para volver a entrar, su club tiene que mandar su
                          nombre otra vez, dentro del plazo.
                        </Sure>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {everybody.length ? (
        <p className="mt-4 text-[15px] text-club-soft">
          Son nombres de menores. Úsalos solo para este evento y tira las copias
          cuando acabe. En Zaltyko se borran {NAMES_DAYS} días después.
        </p>
      ) : (
        <p className="mt-2 max-w-[56ch]">
          {event.over
            ? "Nadie llegó a entrar en la lista."
            : "Aquí sale la lista para el día, por categorías, según vayas aceptando gimnastas."}
        </p>
      )}
    </Piece>
  );
}

function Clubs({
  event,
  organizationId,
  mayWrite,
  command,
  children,
}: {
  event: Organised;
  organizationId: string;
  mayWrite: boolean;
  command: Command;
  /** Bringing its own gymnasts, when it has none yet. */
  children: ReactNode;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const { currency } = event.poster;
  // Without the teams the sum would be another: it goes with the names.
  const costs =
    event.showsNames &&
    Boolean(event.poster.priceCents || event.poster.teamPriceCents);
  return (
    <Piece title={clubsText(event.clubs.length)} className="print:hidden">
      <ul className="mt-2">
        {event.clubs.map((club) => {
          const inside = club.entries.filter(is("accepted")).length;
          return (
            <li
              key={club.id}
              className="border-b border-club-line py-3 last:border-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p className="min-w-0 flex-1 basis-56">
                  <b className="block break-words font-semibold">
                    {club.own ? `${club.name} (el vuestro)` : club.name}
                  </b>
                  <span className="text-[15px] text-club-soft">
                    {inside
                      ? `${gymnasts(inside)} dentro`
                      : club.entries.length
                        ? "Nadie dentro todavía"
                        : "Nadie en la lista"}
                    {costs && inside && !club.own
                      ? `, ${money(amountOf(club.entries.filter(is("accepted")), event.poster), currency)}${club.paid ? ", pagado" : ""}`
                      : ""}
                    {event.poster.asksJudge && event.showsNames && !club.own ? (
                      club.judge ? (
                        `. Puntúa ${club.judge}`
                      ) : (
                        <b className="font-semibold text-club-due">
                          . Falta decir quién puntúa
                        </b>
                      )
                    ) : null}
                  </span>
                </p>
                {club.own ? (
                  <ClubButton asChild tone="soft">
                    <Link
                      href={`/owner/eventos/apuntado/${club.id}?${new URLSearchParams({ organizationId })}`}
                    >
                      Ver vuestra lista
                    </Link>
                  </ClubButton>
                ) : mayWrite ? (
                  <span className="flex flex-wrap gap-1.5">
                    {costs && (inside || club.paid) ? (
                      <ClubButton
                        tone={club.paid ? "ghost" : "soft"}
                        aria-label={
                          club.paid
                            ? `Deshacer: ${club.name} no ha pagado`
                            : `Marcar que ${club.name} ha pagado`
                        }
                        disabled={command.busy}
                        className={club.paid ? "text-club-soft" : undefined}
                        onClick={() =>
                          void command.send(
                            [
                              {
                                action: club.paid ? "not_paid" : "paid",
                                clubId: club.id,
                              },
                            ],
                            club.paid
                              ? `${club.name}: pendiente de pago.`
                              : `${club.name} ha pagado.`
                          )
                        }
                      >
                        {club.paid ? "Deshacer el pago" : "Marcar pagado"}
                      </ClubButton>
                    ) : null}
                    {event.over ? null : (
                      <ClubButton
                        tone="ghost"
                        aria-label={`Quitar a ${club.name} del evento`}
                        onClick={() => setRemoving(club.id)}
                      >
                        Quitar
                      </ClubButton>
                    )}
                  </span>
                ) : null}
              </div>
              {removing === club.id ? (
                <Sure
                  title={`¿Quitar a ${club.name}?`}
                  yes="Sí, quitarlo"
                  no="No, dejarlo"
                  busy={command.busy}
                  onNo={() => setRemoving(null)}
                  onYes={() =>
                    void command
                      .send(
                        [{ action: "remove_club", clubId: club.id }],
                        `${club.name} ya no está en el evento.`
                      )
                      .then(() => setRemoving(null))
                  }
                >
                  Se borran sus gimnastas de este evento. Con el enlace podría
                  volver a entrar: si no quieres, cámbialo.
                </Sure>
              ) : null}
            </li>
          );
        })}
      </ul>
      {children ? <div className="mt-4">{children}</div> : null}
    </Piece>
  );
}

/** What is hardly ever needed, closed. */
function More({
  event,
  inside,
  pastDeadline,
  command,
}: {
  event: Organised;
  inside: number;
  /** Closing or opening it changes nothing any more: for that she moves the date. */
  pastDeadline: boolean;
  command: Command;
}) {
  const [asking, setAsking] = useState<
    "new_link" | "stop_link" | "cancel" | null
  >(null);
  const closed = event.status === "closed";
  const act = (action: string, done: string) =>
    void command.send([{ action }], done).then(() => setAsking(null));
  return (
    <details className="group rounded-[24px] bg-club-bg px-5 sm:px-7 lg:rounded-[28px] lg:px-9 print:hidden">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
        Más opciones
        <ClubIcon
          name="siguiente"
          className="text-club-soft group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-wrap gap-2 pb-5">
        {pastDeadline ? null : (
          <ClubButton
            tone="soft"
            disabled={command.busy}
            onClick={() =>
              act(
                closed ? "reopen" : "close",
                closed
                  ? "La inscripción está abierta otra vez."
                  : "Inscripción cerrada. Nadie más puede apuntar gimnastas."
              )
            }
          >
            {closed ? "Volver a abrir la inscripción" : "Cerrar la inscripción"}
          </ClubButton>
        )}
        {event.linkToken ? (
          <>
            <ClubButton tone="soft" onClick={() => setAsking("new_link")}>
              Cambiar el enlace
            </ClubButton>
            <ClubButton tone="soft" onClick={() => setAsking("stop_link")}>
              Dejarlo sin enlace
            </ClubButton>
          </>
        ) : null}
        <ClubButton tone="soft" onClick={() => setAsking("cancel")}>
          Cancelar el evento
        </ClubButton>
      </div>
      <div className="pb-5 empty:hidden">
        {asking === "new_link" ? (
          <Sure
            title="¿Cambiar el enlace?"
            yes="Sí, cambiarlo"
            no="No, dejarlo"
            busy={command.busy}
            onNo={() => setAsking(null)}
            onYes={() =>
              act(
                "new_link",
                "Hecho. El enlace de antes ya no funciona: pasa el nuevo."
              )
            }
          >
            El que has pasado deja de funcionar, también para quien haya
            guardado el evento. Los clubes que ya están apuntados siguen dentro.
          </Sure>
        ) : null}
        {asking === "stop_link" ? (
          <Sure
            title="¿Dejar el evento sin enlace?"
            yes="Sí, quitarlo"
            no="No, dejarlo"
            busy={command.busy}
            onNo={() => setAsking(null)}
            onYes={() =>
              act("stop_link", "Hecho. Nadie más puede entrar con el enlace.")
            }
          >
            No podrá entrar ningún club más, y quien haya guardado el evento
            dejará de verlo. Los que ya están siguen dentro y pueden apuntar
            gimnastas.
          </Sure>
        ) : null}
        {asking === "cancel" ? (
          <Sure
            title="¿Cancelar el evento?"
            yes="Sí, cancelarlo"
            no="No, sigue en pie"
            danger
            busy={command.busy}
            onNo={() => setAsking(null)}
            onYes={() =>
              act(
                "cancel",
                "Evento cancelado. Los clubes apuntados lo verán en su página."
              )
            }
          >
            No se puede deshacer.{" "}
            {inside ? `Dejas de ver los nombres de ${gymnasts(inside)}. ` : ""}
            Zaltyko no avisa por correo: díselo tú a los clubes.
          </Sure>
        ) : null}
      </div>
    </details>
  );
}

export function Sure({
  title,
  yes,
  no,
  danger = false,
  busy,
  onYes,
  onNo,
  children,
}: {
  title: string;
  yes: string;
  no: string;
  danger?: boolean;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    heading.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    <div
      role="group"
      aria-label={title}
      className="mt-3 grid gap-3 rounded-[18px] bg-club-fill p-4"
    >
      <p
        ref={heading}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        {title}
      </p>
      <p className="max-w-[56ch]">{children}</p>
      <div className="flex flex-wrap gap-2">
        <ClubButton
          tone={danger ? "danger" : "go"}
          disabled={busy}
          onClick={onYes}
        >
          {yes}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onNo}>
          {no}
        </ClubButton>
      </div>
    </div>
  );
}

function ShareLink({
  event,
  token,
  onClose,
}: {
  event: Organised;
  token: string;
  onClose: () => void;
}) {
  const id = useId();
  const [said, setSaid] = useState("");
  const link = `${window.location.origin}${EVENT_LINK_PATH}#${token}`;
  const [words, setWords] = useState(() => inviteText(event.poster, link));
  const title = useRef<HTMLHeadingElement>(null);
  // Not in the message: on a phone it would open the keyboard over the buttons.
  useEffect(() => title.current?.focus(), []);
  return (
    <ClubDialog open label="Pasar el enlace" onClose={onClose}>
      <div className="grid gap-4 p-5 sm:p-7">
        <h2
          ref={title}
          tabIndex={-1}
          className="text-[28px] font-bold outline-none"
        >
          Pásalo a los clubes
        </h2>
        <p>
          Sirve el mismo para todos: pégalo en el grupo donde ya estáis. Se
          pueden apuntar hasta el {dayText(event.poster.closesOn)}. Quien lo
          abra ve el cartel, nunca quién va.
        </p>
        <div className="grid gap-1">
          <label htmlFor={id} className="font-semibold">
            El mensaje
          </label>
          <textarea
            id={id}
            rows={12}
            value={words}
            onChange={(changed) => setWords(changed.target.value)}
            className={`${fieldClass} py-3`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <ClubButton asChild>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(words)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mandar por WhatsApp
            </a>
          </ClubButton>
          <ClubButton
            tone="soft"
            onClick={() =>
              void navigator.clipboard
                .writeText(words)
                .then(() => setSaid("Copiado."))
                .catch(() =>
                  setSaid("No se ha podido copiar. Márcalo y cópialo a mano.")
                )
            }
          >
            Copiar
          </ClubButton>
          <ClubButton tone="ghost" onClick={onClose}>
            Cerrar
          </ClubButton>
        </div>
        <p role="status" className="text-club-soft empty:hidden">
          {said}
        </p>
      </div>
    </ClubDialog>
  );
}
