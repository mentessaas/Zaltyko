"use client";

import { useId, useState } from "react";

import { cn } from "@/lib/utils";
import type { Leotard } from "@/lib/club-ui/design";
import type {
  JoinedEvent as Joined,
  OwnEntry,
} from "@/modules/club-events/application/joined";
import { NAMES_DAYS } from "@/modules/club-events/domain/club-event";
import { amountOf, scoreText } from "@/modules/club-events/domain/competition";

import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { longDay, money } from "../gymnasts/facts";
import { fieldClass } from "../schedule/fields";
import { EventCloth, EventHead, Piece, PosterFacts } from "./EventHead";
import { Sure } from "./OrganisedEvent";
import { SendGymnasts } from "./SendGymnasts";
import { useEventCommand } from "./useEventCommand";
import {
  changedTitle,
  changedWord,
  changeText,
  dayText,
  gymnasts,
} from "./words";

/** The event for a club that goes: its own gymnasts, what has changed and the poster. It never says who else goes. */
export function JoinedEvent({
  organizationId,
  clubName,
  mayWrite,
  event,
  looks,
}: {
  organizationId: string;
  clubName: string;
  mayWrite: boolean;
  event: Joined;
  looks: Record<string, Leotard>;
}) {
  const { poster, entries, over, open, taking } = event;
  const [command, status] = useEventCommand(
    `/api/v1/owner/joined-events/${event.id}`,
    organizationId
  );
  const [sending, setSending] = useState(false);
  const cancelled = event.status === "cancelled";
  const query = new URLSearchParams({ organizationId });
  const going = entries.filter(
    ({ status }) => status === "sent" || status === "accepted"
  );
  const state = cancelled ? "Cancelado" : over ? "Ya ha pasado" : null;
  const named = entries.filter(({ name }) => name);
  /** What is paid is who is in. */
  const inside = going.filter(({ status }) => status === "accepted");
  const refused = named.filter(({ status }) => status === "refused");
  const emptied = entries.length - named.length;
  const may = mayWrite && !cancelled;
  const back = event.own
    ? {
        href: `/owner/eventos/${event.ownEventId}?${query}`,
        label: "Volver a vuestro evento",
      }
    : { href: `/owner/eventos?${query}`, label: "Eventos" };

  return (
    <EventCloth kind={poster.kind}>
      <EventHead poster={poster} state={state} back={back} by={!event.own}>
        {taking ? (
          <ClubButton tone="onGroup" onClick={() => setSending(true)}>
            {going.length ? "Apuntar a más" : "Apuntar gimnastas"}
          </ClubButton>
        ) : null}
      </EventHead>
      <ClubNotice ref={status} onClose={command.clear}>
        {command.said}
      </ClubNotice>

      <div aria-busy={command.busy} className="contents">
        {event.changes.length ? (
          <Piece
            title={cancelled ? "Se ha cancelado" : changedTitle(event.changes)}
          >
            <ul className="mt-3 grid gap-3">
              {event.changes.map(({ at, changes }) => (
                <li
                  key={at}
                  className="grid gap-0.5 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4"
                >
                  <span className="text-club-soft">{longDay(at)}</span>
                  <span className="min-w-0 break-words font-medium">
                    {changes.map((one) => (
                      <span key={one.field} className="block">
                        <Changed change={one} currency={poster.currency} />
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Piece>
        ) : null}

        <Piece
          title={
            going.length
              ? `${over ? "Llevasteis" : cancelled ? "Ibais a llevar" : "Lleváis"} ${gymnasts(event.going || going.length)}`
              : over || cancelled
                ? "No llevasteis a nadie"
                : "Todavía no lleváis a nadie"
          }
        >
          {named.length ? (
            event.categories.map((category) => {
              const rows = named.filter(
                ({ categoryId, status }) =>
                  categoryId === category.id && status !== "refused"
              );
              return rows.length ? (
                <div key={category.id} className="mt-6">
                  <h3 className="text-lg font-semibold">
                    {category.name}
                    {category.passesAt ||
                    (category.passesOn && poster.startsOn !== poster.endsOn) ? (
                      <span className="font-normal text-club-soft">
                        ,{" "}
                        {[
                          category.passesOn && poster.startsOn !== poster.endsOn
                            ? dayText(category.passesOn)
                            : null,
                          category.passesAt
                            ? `a las ${category.passesAt}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    ) : null}
                  </h3>
                  <ul className="mt-1">
                    {rows.map((entry) => (
                      <Entry
                        key={`${entry.id}${entry.revision}`}
                        entry={entry}
                        programme={category.programme}
                        organiser={poster.organiser}
                        open={open}
                        may={may}
                        over={over}
                        own={event.own}
                        command={command}
                      />
                    ))}
                  </ul>
                </div>
              ) : null;
            })
          ) : (
            <p className="mt-2 max-w-[56ch]">
              {cancelled
                ? "Si alguna familia lo tenía apuntado, avísala tú: Zaltyko no lo hace."
                : over
                  ? `Los nombres se borran ${NAMES_DAYS} días después del evento.`
                  : taking
                    ? `Elige a quién lleváis de vuestra lista. ${event.own ? "Van a la misma lista que el resto." : `${poster.organiser} dirá quién entra.`}`
                    : open
                      ? "Quien dirige el club, o lleva la administración, puede apuntar gimnastas."
                      : "Ahora no se puede apuntar a nadie más. Habla con quien lo organiza."}
            </p>
          )}
          {event.teams.length ? (
            <ul className="mt-6 rounded-[18px] bg-club-fill p-4">
              {event.teams.map(({ categoryId, team, total, place }) => (
                <li key={`${categoryId} ${team}`} className="font-medium">
                  {team},{" "}
                  {event.categories.find(({ id }) => id === categoryId)?.name}:
                  puesto {place}, con {scoreText(total)}
                </li>
              ))}
            </ul>
          ) : null}
          {refused.length ? (
            <div className="mt-6">
              <h3 className="text-lg font-semibold">No entran</h3>
              <ul className="mt-1">
                {refused.map((entry) => (
                  <Entry
                    key={`${entry.id}${entry.revision}`}
                    entry={entry}
                    programme={[]}
                    organiser={poster.organiser}
                    open={open}
                    may={may}
                    over={over}
                    own={event.own}
                    command={command}
                  />
                ))}
              </ul>
            </div>
          ) : null}
          {emptied && named.length ? (
            <p className="mt-4 text-club-soft">
              Y{" "}
              {emptied === 1
                ? "1 más, con el nombre borrado"
                : `${emptied} más, con el nombre borrado`}
              .
            </p>
          ) : null}
          {(poster.priceCents || poster.teamPriceCents) &&
          !event.own &&
          inside.length &&
          named.length ? (
            <p className="mt-4 font-medium">
              {event.paid
                ? `${poster.organiser} ha apuntado que ya habéis pagado.`
                : `Son ${money(amountOf(inside, poster), poster.currency)}. Se paga a ${poster.organiser}, no por aquí.`}
            </p>
          ) : null}
        </Piece>

        {poster.asksJudge &&
        !cancelled &&
        !event.own &&
        (!over || event.judge) ? (
          <Judge
            key={event.judge ?? ""}
            judge={event.judge}
            may={may && !over}
            command={command}
          />
        ) : null}

        <Piece title="Lo que hay que saber">
          <PosterFacts poster={poster} className="mt-4 max-w-[760px]" />
        </Piece>

        {event.own ? null : (
          <p className="max-w-[72ch] px-5 py-3 text-[15px] sm:px-7 lg:px-9">
            {poster.organiser} ve solo lo que mandáis: nombre, apellidos, año,
            categoría, equipo o conjunto, quién entrena y quién puntúa. Los
            demás clubes no ven vuestra lista ni vosotros la suya. {NAMES_DAYS}{" "}
            días después se borra.
          </p>
        )}
      </div>

      {sending ? (
        <SendGymnasts
          clubName={clubName}
          event={event}
          looks={looks}
          onClose={() => setSending(false)}
          onSend={async (body, count) => {
            const why = await command.send(
              [{ action: "send", ...body }],
              `Hecho: ${gymnasts(count)} más en la lista.`,
              true
            );
            if (!why) setSending(false);
            return why;
          }}
        />
      ) : null}
    </EventCloth>
  );
}

/** The event asks each club for somebody who scores: her name and her level, and it can be changed until the day. */
function Judge({
  judge,
  may,
  command,
}: {
  judge: string | null;
  may: boolean;
  command: ReturnType<typeof useEventCommand>[0];
}) {
  const id = useId();
  const [name, setName] = useState(judge ?? "");
  return (
    <Piece
      title={
        judge ? "Quién puntúa de vuestro club" : "Falta decir quién puntúa"
      }
    >
      {may ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(submitted) => {
            submitted.preventDefault();
            void command.send(
              [{ action: "judge", judge: name.trim() || null }],
              name.trim() ? "Guardado. Quien organiza ya lo ve." : "Guardado."
            );
          }}
        >
          <span className="grid min-w-0 flex-1 basis-64 gap-1">
            <label htmlFor={id} className="font-semibold">
              Nombre y nivel
            </label>
            <input
              id={id}
              value={name}
              maxLength={200}
              onChange={(typed) => setName(typed.target.value)}
              className={fieldClass}
            />
          </span>
          {name.trim() !== (judge ?? "") ? (
            <ClubButton type="submit" disabled={command.busy}>
              Guardar
            </ClubButton>
          ) : null}
        </form>
      ) : (
        <p className="mt-2">
          {judge ?? "Lo dice la dirección o la administración del club."}
        </p>
      )}
    </Piece>
  );
}

/** What it says now, and what they had read. */
function Changed({
  change,
  currency,
}: {
  change: Joined["changes"][number]["changes"][number];
  currency: string;
}) {
  const { now, before } = changeText(change, currency);
  const word = changedWord(change.field);
  return (
    <>
      {before === null
        ? null
        : `${word.charAt(0).toUpperCase()}${word.slice(1)}: `}
      <b className="font-semibold">{now}</b>
      {before === null ? null : (
        <span className="text-club-soft"> (antes, {before})</span>
      )}
    </>
  );
}

const STATE = {
  sent: "Sin contestar",
  accepted: "Dentro",
  refused: "No entra",
  withdrawn: "Baja",
} as const;

function Entry({
  entry,
  programme,
  organiser,
  open,
  may,
  over,
  own,
  command,
}: {
  entry: OwnEntry;
  /** What is scored in her category. */
  programme: string[];
  organiser: string;
  open: boolean;
  may: boolean;
  over: boolean;
  own: boolean;
  command: ReturnType<typeof useEventCommand>[0];
}) {
  const [asking, setAsking] = useState<"withdraw" | "forget" | null>(null);
  const act = (action: "withdraw" | "forget" | "correct", done: string) =>
    void command.send(
      [{ action, entryId: entry.id, revision: entry.revision }],
      done
    );
  const gone = entry.status === "withdrawn";
  return (
    <li className="border-b border-club-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-32">
          <b
            className={cn(
              "block break-words font-semibold",
              gone && "text-club-soft line-through"
            )}
          >
            {entry.name}
          </b>
          <span className="text-[15px] text-club-soft">
            <span
              className={cn(
                "font-semibold",
                entry.status === "accepted"
                  ? "text-club-ink"
                  : entry.status === "refused" && "text-club-due"
              )}
            >
              {STATE[entry.status]}
            </span>
            , {entry.birthYear}
            {entry.team ? `, ${entry.team}` : ""}
            {entry.coachName ? `, con ${entry.coachName}` : ""}
          </span>
        </p>
        {may ? (
          <span className="flex flex-wrap gap-1.5">
            {over || gone ? null : (
              <ClubButton
                tone="ghost"
                className="px-2.5 text-club-soft"
                disabled={command.busy}
                aria-label={`${entry.status === "refused" ? "Quitar de la lista a" : "Dar de baja a"} ${entry.name}`}
                onClick={() =>
                  entry.status === "refused"
                    ? act("withdraw", "Hecho: ya no está en la lista.")
                    : setAsking("withdraw")
                }
              >
                {entry.status === "refused" ? "Quitar" : "Dar de baja"}
              </ClubButton>
            )}
            {gone || over ? (
              <ClubButton
                tone="ghost"
                className="px-2.5 text-club-soft"
                disabled={command.busy}
                aria-label={`Borrar el nombre de ${entry.name}`}
                onClick={() => setAsking("forget")}
              >
                Borrar su nombre
              </ClubButton>
            ) : null}
          </span>
        ) : null}
      </div>
      {entry.passes ? (
        <p className="mt-1.5 font-medium">
          {entry.passes.group
            ? `Grupo ${entry.passes.group}${entry.passes.startsWith ? `, empieza en ${entry.passes.startsWith}` : ""}. Orden de salida: ${entry.passes.place}`
            : `Orden de salida: ${entry.passes.order} de ${entry.passes.of}`}
        </p>
      ) : null}
      {entry.result ? (
        <>
          <p className="font-medium">
            {entry.result.place ? `Puesto ${entry.result.place}, con ` : ""}
            {scoreText(entry.result.total)}
          </p>
          {programme.length > 1 ? (
            <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
              {entry.result.scores.map((score, line) => (
                <div key={line} className="flex gap-1.5">
                  <dt className="text-club-soft">{programme[line]}</dt>
                  <dd className="tabular-nums">
                    {score === null ? "–" : scoreText(score)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      ) : null}
      {entry.nowSays && may ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] bg-club-fill px-4 py-2.5">
          <p className="min-w-0 flex-1 basis-56">
            En su ficha pone ahora: {entry.nowSays}.
          </p>
          <ClubButton
            tone="ghost"
            className="px-0 underline"
            disabled={command.busy}
            onClick={() =>
              act(
                "correct",
                own
                  ? "Corregido."
                  : `Corregido. ${organiser} ya ve lo de ahora.`
              )
            }
          >
            Mandar lo de ahora
          </ClubButton>
        </div>
      ) : null}
      {asking === "withdraw" ? (
        <Sure
          title={`¿${entry.name} ya no va?`}
          yes="Sí, dar de baja"
          no="No, sí va"
          busy={command.busy}
          onNo={() => setAsking(null)}
          onYes={() => act("withdraw", `${entry.name} ya no va.`)}
        >
          {open
            ? "Desaparece de la lista de quien organiza."
            : "Como el plazo ha terminado, quien organiza verá su nombre tachado, por si ya había impreso la lista."}
        </Sure>
      ) : null}
      {asking === "forget" ? (
        <Sure
          title={`¿Borrar el nombre de ${entry.name}?`}
          yes="Sí, borrarlo"
          no="No, dejarlo"
          busy={command.busy}
          onNo={() => setAsking(null)}
          onYes={() => act("forget", "Nombre borrado.")}
        >
          Se borra de este evento, para vosotros y para quien organiza. No se
          puede deshacer. En su ficha de vuestro club no cambia nada.
        </Sure>
      ) : null}
    </li>
  );
}
