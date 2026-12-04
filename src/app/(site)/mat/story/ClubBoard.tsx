"use client";

import { Check } from "lucide-react";
import { ChalkTally } from "@/components/mat/ChalkTally";
import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import { missedLists, overdueFees, sessionCount } from "./story-state";
import type { StorySession } from "./story-state";
import { AppHead, TabletFrame } from "./devices";

export function SessionRow({
  session,
  action = false,
}: {
  session: StorySession;
  action?: boolean;
}): JSX.Element {
  const { state, dispatch } = useStory();
  const count = sessionCount(state, session);
  const showAction = action && session.when !== "later" && !session.recorded;
  return (
    <li
      className={cn(
        "grid grid-cols-[58px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[70px_minmax(0,1fr)_auto] border-b border-chalk-line bg-white px-[18px] py-[13px]",
        session.when === "now" && "bg-mat-wash"
      )}
    >
      <span className="font-display text-[1.625rem] font-extrabold leading-none tabular [font-stretch:64%]">
        {session.time}
      </span>
      <div className="min-w-0">
        <p className="font-semibold leading-tight">{session.group}</p>
        <p className="text-[0.8125rem] text-ramp-500">{session.place}</p>
      </div>
      <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-start gap-2.5 empty:hidden sm:col-span-1 sm:justify-end">
        {session.when === "now" && (
          <span className="inline-flex h-[26px] items-center rounded-sm bg-mat px-2 text-xs font-extrabold uppercase tracking-wide text-white">
            Ahora
          </span>
        )}
        {session.recorded && (
          <span className="flex items-center gap-2">
            <ChalkTally
              count={count}
              className="h-6"
              animate={false}
              label={`${count} presentes`}
            />
            <span className="inline-flex items-center gap-1 font-semibold tabular">
              {count}/{session.capacity}
              <Check aria-hidden="true" className="h-4 w-4 text-mat" />
            </span>
          </span>
        )}
        {session.when === "later" && (
          <span className="text-right text-[0.8125rem] text-ramp-500">
            {session.count} de {session.capacity} plazas
          </span>
        )}
        {showAction && (
          <button
            type="button"
            onClick={() =>
              dispatch({ type: "record_list", sessionId: session.id })
            }
            className="inline-flex min-h-11 items-center rounded-md border-2 border-mat bg-mat px-[14px] text-sm font-extrabold text-white transition-colors hover:bg-mat-deep"
          >
            Pasar lista
          </button>
        )}
      </div>
    </li>
  );
}

export function ClubBoard(): JSX.Element {
  const { state } = useStory();
  const missed = missedLists(state);
  const due = overdueFees(state);
  return (
    <>
      <section
        aria-labelledby="board-title"
        data-story-label="HOY"
        data-story-time="17:30"
        data-story-flow
        className="mat-field"
      >
        <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] pt-[clamp(88px,10vw,144px)]">
          <p className="floor-label mb-[18px] text-[0.8125rem] leading-[1.1rem] text-mat-lane">
            Hoy, en el club
          </p>
          <h2
            id="board-title"
            className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(3rem,8.6vw,8.5rem)]"
          >
            Ahora es <span className="tape-strip">una sola pizarra.</span>
            <ChalkTally
              count={5}
              max={5}
              className="ml-3 inline-block h-12 align-baseline text-white"
              label="5 presentes"
            />
          </h2>
          <p className="mt-6 max-w-[36rem] text-xl leading-relaxed text-white/90">
            La lista que has pasado arriba ya está aquí. Pasa la que falta y
            mira cómo cambia lo que necesita tu atención.
          </p>
          <TabletFrame className="relative z-[2] mt-14 mb-[-120px]">
            <AppHead
              compact
              title="Club Demo Cinta Azul"
              right={
                <span className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
                  17:30
                </span>
              }
              sub="Hoy en el club · ejemplo con datos ficticios"
            />
            <div className="grid min-w-0 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <ul>
                  {state.sessions.map((session) => (
                    <SessionRow key={session.id} session={session} action />
                  ))}
                </ul>
              </div>
              <div className="min-w-0 border-t border-chalk-line p-5 sm:px-[22px] lg:border-l lg:border-t-0">
                <p className="floor-label text-[0.8125rem] leading-[1.1rem] text-ramp-600">
                  Necesita tu atención
                </p>
                <ul
                  aria-live="polite"
                  className="mt-2.5 border-t-[3px] border-mat-night"
                >
                  {missed.length > 0 && (
                    <li className="flex gap-3.5 border-b border-chalk-line py-4">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-[13px] w-[13px] shrink-0 rounded-full bg-mat"
                      />
                      <div>
                        <b className="block font-bold leading-tight">
                          {missed.length}{" "}
                          {missed.length === 1
                            ? "lista sin pasar"
                            : "listas sin pasar"}
                        </b>
                        <span className="text-sm text-ramp-500">
                          Últimos 7 días · la más reciente:{" "}
                          {missed[missed.length - 1].group}
                        </span>
                      </div>
                    </li>
                  )}
                  <li className="flex gap-3.5 border-b border-chalk-line py-4">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-[13px] w-[13px] shrink-0 rounded-full bg-mat"
                    />
                    <div>
                      <b className="block font-bold leading-tight">
                        2 solicitudes de prueba nuevas
                      </b>
                      <span className="text-sm text-ramp-500">
                        Familias que piden una clase de prueba
                      </span>
                    </div>
                  </li>
                  {due.length > 0 && (
                    <li className="flex gap-3.5 border-b border-chalk-line py-4">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-[13px] w-[13px] shrink-0 rounded-full bg-signal"
                      />
                      <div>
                        <b className="block font-bold leading-tight">
                          {due.length}{" "}
                          {due.length === 1
                            ? "cuota vencida"
                            : "cuotas vencidas"}
                        </b>
                        <span className="text-sm text-ramp-500">
                          Emitidas y sin cobrar del todo
                        </span>
                      </div>
                    </li>
                  )}
                  <li className="flex gap-3.5 border-b border-chalk-line py-4">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-[13px] w-[13px] shrink-0 rounded-full bg-chalk-line"
                    />
                    <div>
                      <b className="block font-bold leading-tight">
                        1 clase completa
                      </b>
                      <span className="text-sm text-ramp-500">
                        Sin plazas libres hoy
                      </span>
                    </div>
                  </li>
                </ul>
                <p className="mt-3 text-[0.8125rem] text-ramp-500">
                  Cada cifra sale de lo que toques en esta página.
                </p>
              </div>
            </div>
          </TabletFrame>
        </div>
      </section>
      <div aria-hidden="true" className="chalk-field h-[120px]" />
    </>
  );
}
