"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  captureEventLinkFragment,
  forgetEventLink,
  takeEventLink,
} from "@/lib/auth/event-link-fragment";
import { cn } from "@/lib/utils";
import {
  ClubRequestError,
  clubRequest,
  errorText,
} from "@/lib/club-ui/request";
import {
  EVENT_LINK_PATH,
  SAVED_EVENTS_PATH,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

import type { OpenFacts } from "@/modules/club-events/application/shared";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { Sheet, WebFrame, webWidth } from "../web/WebFrame";
import { webLook } from "../web/looks";
import { EventHead, PosterFacts } from "./EventHead";
import { AskAndCalendar, JoinPiece, Section } from "./FollowPieces";
import { NotChecked } from "./OpenEvent";
import { EVENT_LOOKS } from "./words";

type State =
  | { at: "looking" }
  | { at: "gone" }
  | { at: "failed"; why: string }
  | { at: "poster"; poster: EventPoster; taking: boolean; open?: OpenFacts };
const LOGIN = `/auth/login?${new URLSearchParams({ next: EVENT_LINK_PATH })}`;

/** Whoever has the link sees the poster, follows the event or, running a club, enters it. Nothing here says who else goes. */
export function EventDoor({
  signedIn,
  clubs,
  saves = false,
}: {
  signedIn: boolean;
  clubs: { id: string; name: string }[];
  /** An event can be kept without going to it. */
  saves?: boolean;
}) {
  const router = useRouter();
  const link = useRef<string | null | undefined>(undefined);
  const [state, setState] = useState<State>({ at: "looking" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Another link pasted over this one does not load the page again.
  useEffect(() => {
    const another = () => {
      if (!window.location.hash) return;
      link.current = undefined;
      setAttempt((now) => now + 1);
    };
    window.addEventListener("hashchange", another);
    return () => window.removeEventListener("hashchange", another);
  }, []);

  useEffect(() => {
    captureEventLinkFragment();
    if (link.current === undefined) link.current = takeEventLink();
    if (!link.current) return setState({ at: "gone" });
    let active = true;
    setState({ at: "looking" });
    clubRequest<{
      poster: EventPoster;
      taking: boolean;
      open?: OpenFacts;
    }>(
      "/api/public/event-poster",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: link.current }),
      }
    ).then(
      (found) => active && setState({ at: "poster", ...found }),
      (cause) => {
        if (!active) return;
        // Only the server saying no means that the link does not work.
        if (!(cause instanceof ClubRequestError && cause.answered))
          return setState({ at: "failed", why: errorText(cause) });
        forgetEventLink();
        setState({ at: "gone" });
      }
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const save = async () => {
    if (busy || !link.current) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await clubRequest<{ id: string }>("/api/v1/events/saved", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: link.current }),
      });
      router.push(`${SAVED_EVENTS_PATH}/${id}`);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  return (
    <WebFrame
      footer={false}
      look={
        state.at === "poster"
          ? EVENT_LOOKS[state.poster.kind]
          : webLook("cielo", "band")
      }
    >
      <div
        className={cn(webWidth, "min-h-dvh pb-14 pt-[84px] lg:pb-20 lg:pt-28")}
      >
        {state.at === "looking" ? (
          <p role="status" className="py-24 text-center text-lg">
            Buscando el evento…
          </p>
        ) : null}
        {state.at === "gone" ? (
          <EmptyStage of="horario" as="h1" onCloth title="Este enlace no funciona">
            <p>
              Puede que lo hayan cambiado o que el evento ya haya pasado. Ábrelo
              otra vez desde el mensaje donde te llegó y, si sigue igual, pide
              uno nuevo a quien lo organiza.
            </p>
          </EmptyStage>
        ) : null}
        {state.at === "failed" ? (
          <EmptyStage
            of="horario"
            as="h1"
            onCloth
            title="No hemos podido abrirlo"
            actions={
              <ClubButton onClick={() => setAttempt((now) => now + 1)}>
                Probar otra vez
              </ClubButton>
            }
          >
            <p>{state.why}</p>
          </EmptyStage>
        ) : null}
        {state.at === "poster" ? (
          <>
            <EventHead
              poster={state.poster}
              state={state.taking ? null : "Inscripción cerrada"}
              by
            />
            {state.open && !state.open.checked ? (
              <div className="mt-3 lg:mt-4">
                <NotChecked byCoach={state.open.byCoach} />
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:mt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-4">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:order-last lg:gap-4">
                {state.open && (!state.open.forClubs || !state.open.checked) ? null : <Sheet>
                  <JoinPiece
                    poster={state.poster}
                    taking={state.taking}
                    account={signedIn ? null : LOGIN}
                    clubs={clubs}
                    way={() => (link.current ? { token: link.current } : null)}
                    onJoined={(id, organizationId) =>
                      router.push(
                        `/owner/eventos/apuntado/${id}?${new URLSearchParams({ organizationId })}`
                      )
                    }
                  />
                </Sheet>}
                <Sheet>
                  <Section
                    title={
                      state.open?.forPeople
                        ? "¿Vas a ir, o quieres seguirlo?"
                        : "¿Solo quieres seguirlo?"
                    }
                  >
                    {saves ? (
                      <>
                        <p>
                          Guárdalo y verás si cambia el día, la hora o el lugar.{" "}
                          {state.poster.organiser} no sabrá que lo has guardado.
                          {state.open?.forPeople
                            ? " Desde ahí también te apuntas y descargas los documentos."
                            : null}
                        </p>
                        {signedIn ? (
                          <ClubButton
                            className="justify-self-start"
                            tone={clubs.length && state.taking ? "soft" : "go"}
                            disabled={busy}
                            onClick={() => void save()}
                          >
                            {busy ? "Un momento…" : "Guardar el evento"}
                          </ClubButton>
                        ) : (
                          <ClubButton
                            asChild
                            tone="soft"
                            className="justify-self-start"
                          >
                            <Link href={LOGIN} prefetch={false}>
                              Entrar para guardarlo
                            </Link>
                          </ClubButton>
                        )}
                        <p
                          role="alert"
                          className="font-semibold text-club-due empty:hidden"
                        >
                          {error}
                        </p>
                      </>
                    ) : null}
                    <AskAndCalendar poster={state.poster} />
                  </Section>
                </Sheet>
              </div>
              <Sheet>
                <section
                  aria-labelledby="door-facts"
                  className="p-5 sm:p-7 lg:p-9"
                >
                  <h2 id="door-facts" className="mb-4 text-2xl font-bold">
                    Lo que hay que saber
                  </h2>
                  <PosterFacts poster={state.poster} />
                </section>
              </Sheet>
            </div>
          </>
        ) : null}
      </div>
    </WebFrame>
  );
}
