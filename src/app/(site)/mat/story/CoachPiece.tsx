"use client";

import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import { coachSessions } from "./story-state";
import { SessionRow } from "./ClubBoard";
import { AppHead, TabletFrame } from "./devices";

const ACCESS = [
  ["Calendario", true],
  ["Asistencia", true],
  ["Cobros", false],
  ["Plan", false],
  ["Ajustes", false],
] as const;

export function CoachPiece(): JSX.Element {
  const { state, dispatch } = useStory();
  const sessions = coachSessions(state, "Marta");
  const coachView = state.role === "coach";
  const shown = coachView
    ? [...sessions.own, ...sessions.rest]
    : [...state.sessions];
  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead title="Ver como" sub="Ejemplo con datos ficticios" />
      <div
        role="group"
        aria-label="Ver como"
        className="mx-[18px] my-4 grid grid-cols-2 overflow-hidden rounded-md border-2 border-mat"
      >
        <button
          type="button"
          aria-pressed={!coachView}
          onClick={() => dispatch({ type: "set_role", role: "direction" })}
          className={cn(
            "min-h-[46px] bg-white text-sm font-extrabold text-mat",
            !coachView && "bg-mat text-white"
          )}
        >
          Dirección
        </button>
        <button
          type="button"
          aria-pressed={coachView}
          onClick={() => dispatch({ type: "set_role", role: "coach" })}
          className={cn(
            "min-h-[46px] bg-white text-sm font-extrabold text-mat",
            coachView && "bg-mat text-white"
          )}
        >
          Marta, entrenadora
        </button>
      </div>
      <ul>
        {!coachView && (
          <li className="bg-chalk px-[18px] py-2 text-xs font-extrabold uppercase tracking-wide text-ramp-600">
            Hoy en el club
          </li>
        )}
        {coachView && (
          <li className="bg-chalk px-[18px] py-2 text-xs font-extrabold uppercase tracking-wide text-ramp-600">
            Tus sesiones
          </li>
        )}
        {(coachView ? sessions.own : shown).map((session) => (
          <SessionRow key={session.id} session={session} />
        ))}
        {coachView && (
          <li className="bg-chalk px-[18px] py-2 text-xs font-extrabold uppercase tracking-wide text-ramp-600">
            Resto de la sede
          </li>
        )}
        {coachView &&
          sessions.rest.map((session) => (
            <SessionRow key={session.id} session={session} />
          ))}
      </ul>
      <div
        aria-live="polite"
        className="flex flex-wrap gap-2 bg-white px-[18px] py-[14px]"
      >
        {ACCESS.map(([label, visible]) => (
          <span
            key={label}
            className={cn(
              "rounded-sm bg-mat-wash px-2.5 py-1.5 text-xs font-bold text-mat-deep",
              coachView &&
                !visible &&
                "bg-chalk-dust text-ramp-500 line-through"
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </TabletFrame>
  );
}
