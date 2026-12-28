"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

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
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { fieldClass } from "../schedule/fields";
import { Sheet, WebFrame, webWidth } from "../web/WebFrame";
import { webLook } from "../web/looks";
import { EventHead, PosterFacts } from "./EventHead";
import { dayText, EVENT_LOOKS } from "./words";

type State =
  | { at: "looking" }
  | { at: "gone" }
  | { at: "failed"; why: string }
  | { at: "poster"; poster: EventPoster; taking: boolean };
const LOGIN = `/auth/login?${new URLSearchParams({ next: EVENT_LINK_PATH })}`;

/** Whoever has the link sees the poster, and whoever runs a club enters it. Nothing here says who else goes. */
export function EventDoor({
  signedIn,
  clubs,
}: {
  signedIn: boolean;
  clubs: { id: string; name: string }[];
}) {
  const router = useRouter();
  const link = useRef<string | null | undefined>(undefined);
  const [state, setState] = useState<State>({ at: "looking" });
  const [attempt, setAttempt] = useState(0);
  const [clubId, setClubId] = useState(clubs[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const which = useId();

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
    clubRequest<{ poster: EventPoster; taking: boolean }>(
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

  const join = async () => {
    if (busy || !link.current) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await clubRequest<{ id: string }>(
        "/api/v1/owner/joined-events",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ organizationId: clubId, token: link.current }),
        }
      );
      router.push(
        `/owner/eventos/apuntado/${id}?${new URLSearchParams({ organizationId: clubId })}`
      );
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
        className={cn(
          webWidth,
          "min-h-[80vh] pb-14 pt-[84px] lg:pb-20 lg:pt-28"
        )}
      >
        {state.at === "looking" ? (
          <p role="status" className="py-24 text-center text-lg">
            Buscando el evento…
          </p>
        ) : null}
        {state.at === "gone" ? (
          <EmptyStage of="horario" as="h1" title="Este enlace no funciona">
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
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:mt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-4">
              <Sheet className="lg:order-last">
                <section
                  aria-labelledby="door-join"
                  className="grid gap-4 p-5 sm:p-7"
                >
                  {!state.taking ? (
                    <>
                      <h2 id="door-join" className="text-2xl font-bold">
                        Ya no se puede apuntar nadie
                      </h2>
                      <p>
                        El plazo terminó el {dayText(state.poster.closesOn)} o
                        se ha cerrado antes. Habla con {state.poster.organiser}.
                      </p>
                    </>
                  ) : !signedIn ? (
                    <>
                      <h2 id="door-join" className="text-2xl font-bold">
                        ¿Va tu club?
                      </h2>
                      <p>
                        Entra con tu cuenta y elige gimnastas de tu lista, sin
                        escribir nada otra vez.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <ClubButton asChild>
                          <Link href={LOGIN} prefetch={false}>
                            Entrar
                          </Link>
                        </ClubButton>
                        <ClubButton asChild tone="ghost">
                          <Link href="/auth/register" prefetch={false}>
                            Mi club no tiene Zaltyko
                          </Link>
                        </ClubButton>
                      </div>
                      <p className="text-[15px] text-club-soft">
                        Crear el club es gratis. Cuando esté listo, vuelve a
                        abrir este enlace.
                      </p>
                    </>
                  ) : clubs.length ? (
                    <>
                      <h2 id="door-join" className="text-2xl font-bold">
                        {clubs.length === 1
                          ? `¿Va ${clubs[0]!.name}?`
                          : "¿Qué club va?"}
                      </h2>
                      {clubs.length > 1 ? (
                        <div className="grid gap-1">
                          <label htmlFor={which} className="font-semibold">
                            Club
                          </label>
                          <select
                            id={which}
                            value={clubId}
                            onChange={(changed) =>
                              setClubId(changed.target.value)
                            }
                            className={fieldClass}
                          >
                            {clubs.map(({ id, name }) => (
                              <option key={id} value={id}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                      <p>
                        {state.poster.organiser} verá que vais. Después eliges
                        qué gimnastas y ves lo que se manda antes de mandarlo.
                      </p>
                      <ClubButton
                        className="justify-self-start"
                        disabled={busy}
                        onClick={() => void join()}
                      >
                        {busy ? "Un momento…" : "Apuntar al club"}
                      </ClubButton>
                      <p
                        role="alert"
                        className="font-semibold text-club-due empty:hidden"
                      >
                        {error}
                      </p>
                    </>
                  ) : (
                    <>
                      <h2 id="door-join" className="text-2xl font-bold">
                        Lo apunta la dirección
                      </h2>
                      <p>
                        Con tu cuenta puedes ver el evento. Para que vaya tu
                        club, pasa este enlace a quien lo dirige o lleva la
                        administración.
                      </p>
                    </>
                  )}
                </section>
              </Sheet>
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
