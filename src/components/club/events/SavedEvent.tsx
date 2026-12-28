"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { SavedEvent as Saved } from "@/modules/club-events/application/follow";
import { SAVED_EVENTS_PATH } from "@/modules/club-events/domain/club-event-link";

import { ClubButton } from "../controls";
import { Changes } from "./Changes";
import { EventCloth, EventHead, PosterFacts, Piece } from "./EventHead";
import { AskAndCalendar, JoinPiece, Section } from "./FollowPieces";

const White = ({ children }: { children: ReactNode }) => (
  <div className="min-w-0 rounded-[24px] bg-club-bg lg:rounded-[28px]">
    {children}
  </div>
);

/** An event that somebody follows without going to it (ADR-0041): what has changed, and what can be done from here. */
export function SavedEvent({
  event,
  clubs,
  season,
}: {
  event: Saved;
  /** The ones that this person may enter. */
  clubs: { id: string; name: string }[];
  season?: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { poster, over } = event;
  const cancelled = event.status === "cancelled";
  const forget = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest(`/api/v1/events/saved/${event.id}`, {
        method: "DELETE",
      });
      router.push(SAVED_EVENTS_PATH);
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };
  return (
    <EventCloth kind={poster.kind}>
      <EventHead
        poster={poster}
        state={
          cancelled
            ? "Cancelado"
            : over
              ? "Ya ha pasado"
              : event.taking
                ? null
                : "Inscripción cerrada"
        }
        back={{ href: SAVED_EVENTS_PATH, label: "Eventos guardados" }}
        by
      >
        <ClubButton
          tone="onGroup"
          disabled={busy}
          onClick={() => void forget()}
        >
          {busy ? "Un momento…" : "Quitar de guardados"}
        </ClubButton>
        <p role="alert" className="font-semibold empty:hidden">
          {error}
        </p>
      </EventHead>
      <Changes
        changes={event.changes}
        cancelled={cancelled}
        currency={poster.currency}
      />
      {cancelled || over ? null : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-2 sm:gap-3 lg:grid-cols-2">
          <White>
            <Section title="¿Quieres saber más?">
              <AskAndCalendar poster={poster} />
            </Section>
          </White>
          <White>
            <JoinPiece
              poster={poster}
              taking={event.taking}
              account={null}
              clubs={clubs}
              way={() => ({ savedId: event.id })}
              kept
              onJoined={(id, organizationId) =>
                router.push(
                  `/owner/eventos/apuntado/${id}?${new URLSearchParams({ organizationId })}`
                )
              }
            />
          </White>
        </div>
      )}
      {season}
      <Piece title="Lo que hay que saber">
        <PosterFacts poster={poster} className="mt-4 max-w-[760px]" />
      </Piece>
    </EventCloth>
  );
}
