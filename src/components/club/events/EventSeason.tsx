"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { SeasonChoice } from "@/modules/club-events/application/season";

import { ClubButton } from "../controls";
import { Piece } from "./EventHead";
import { dayText } from "./words";

const TITLE = "En el macrociclo";

/** One group: where its plan has the event, and the one thing that can be done with it. */
function what({ main, has, same }: SeasonChoice, day: string) {
  if (has?.date === day) {
    return {
      says: has.main ? "Es su competición principal." : "Ya está en su plan.",
      press: null,
      asMain: false,
    };
  }
  if (same) {
    return {
      says: `Ese día ya tiene ${same}. Si es este evento, queda con este nombre.`,
      press: "Es el mismo",
      asMain: day === main.date,
    };
  }
  if (has) {
    // The day has moved, and the plan still counts with the one before.
    const past = !has.main && day > main.date;
    return {
      says: `Su plan lo tiene el ${dayText(has.date)}, y ahora es el ${dayText(day)}${past ? `, después de ${main.name}` : ""}.`,
      press: past ? "Que sea la principal" : "Cambiar el día",
      asMain: past,
    };
  }
  if (day > main.date) {
    return {
      says: `Va después de su competición principal, ${main.name}, que es el ${dayText(main.date)}.`,
      press: "Que sea la principal",
      asMain: true,
    };
  }
  return {
    says: `Va antes de ${main.name}, el ${dayText(main.date)}.`,
    press: "Añadir",
    asMain: false,
  };
}

/** The event in the macrocycle of each group of whoever looks at it (ADR-0041). The plan is counted again with that day. */
export function EventSeason({
  eventId,
  day,
  choices,
  prepare = null,
}: {
  eventId: string;
  /** The first day of the event. */
  day: string;
  choices: SeasonChoice[];
  /** Where a macrocycle is made, for who has none yet. */
  prepare?: string | null;
}) {
  const router = useRouter();
  const [reading, startReading] = useTransition();
  const [sending, setSending] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const several = new Set(choices.map(({ club }) => club)).size > 1;
  const put = async (
    { organizationId, locationId, groupId, group }: SeasonChoice,
    main: boolean
  ) => {
    if (sending) return;
    setSending(groupId);
    setSaid("");
    setError("");
    try {
      await clubRequest(`/api/v1/owner/groups/${groupId}/season/event`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, locationId, eventId, main }),
      });
      setSaid(`Hecho: el plan de ${group} ya se cuenta con este día.`);
      startReading(() => router.refresh());
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSending(null);
    }
  };

  if (!choices.length) {
    return prepare ? (
      <Piece title={TITLE}>
        <p className="mt-2 max-w-[56ch]">
        Ningún grupo tiene un macrociclo que llegue hasta este día. Se prepara en{" "}
        <Link
          href={prepare}
          className="font-semibold underline underline-offset-4"
        >
          Club
        </Link>
        , dentro de cada grupo, y después podrás poner aquí este evento.
        </p>
      </Piece>
    ) : null;
  }
  return (
    <Piece title={TITLE} className="print:hidden">
      <ul className="mt-4 grid gap-2">
        {choices.map((choice) => {
          const { says, press, asMain } = what(choice, day);
          const { organizationId, locationId, groupId, group, club } = choice;
          return (
            <li
              key={groupId}
              className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-[18px] bg-club-fill p-4"
            >
              <div className="min-w-0 flex-1 basis-60">
                <p className="break-words text-lg font-semibold">
                  {group}
                  {several ? (
                    <span className="font-normal text-club-soft">, {club}</span>
                  ) : null}
                </p>
                <p className="break-words">{says}</p>
              </div>
              {press ? (
                <ClubButton
                  tone="soft"
                  className="max-w-full shrink bg-club-bg"
                  aria-label={`${press}: ${group}`}
                  disabled={Boolean(sending) || reading}
                  onClick={() => void put(choice, asMain)}
                >
                  {sending === groupId ? "Un momento…" : press}
                </ClubButton>
              ) : (
                <ClubButton asChild tone="ghost">
                  <Link
                    href={`/owner/attendance/temporada?${new URLSearchParams({ organizationId, locationId, groupId })}`}
                  >
                    Ver el plan
                  </Link>
                </ClubButton>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className="mt-3 font-semibold empty:hidden">
        {said}
      </p>
      <p role="alert" className="mt-3 font-semibold text-club-due empty:hidden">
        {error}
      </p>
    </Piece>
  );
}
