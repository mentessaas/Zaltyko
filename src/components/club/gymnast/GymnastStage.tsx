"use client";

import { useEffect, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import type { Move, Pose } from "@/lib/gymnast-avatar/gymnast";
import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { Cloth } from "../Leotard";
import type { Stage } from "./useGymnast";

const MOVES: Array<[Move, string]> = [["mortal", "Mortal"], ["rueda", "Rueda"], ["pirueta", "Pirueta"]];
const GESTURES: Array<[Pose, string]> = [["saluda", "Saludar"], ["aplaude", "Aplaudir"], ["celebra", "¡Vamos!"]];
const button = "min-h-11 rounded-full px-4 text-[15px]";
/** On a phone she stays on top while she is made. Not when there is no height for both, as with a lot of zoom. */
export const staysOnTop = "[@media(min-height:501px)]:sticky";
/** Then, what gets the focus stops below her and above the bar at the bottom. */
export const belowHer =
  "max-lg:[@media(min-height:501px)]:[&_:is(button,a,input,[role=status])]:scroll-mt-[calc(min(52svh,460px)+84px)] max-lg:[&_:is(button,a,input,[role=status])]:scroll-mb-[calc(var(--club-tabs-height,0px)+12px)]";

/** Her, as big as there is room, and what she can be asked to do. */
export function GymnastStage({ stage, leotard, near, onNear, className }: {
  stage: Stage;
  leotard: Leotard;
  /** Her face, to see what was chosen. */
  near: boolean;
  onNear: (near: boolean) => void;
  className?: string;
}) {
  const { who, place, state, busy, calm, gymnast } = stage;
  const [resting, setResting] = useState(false);
  const here = state === "here";
  useEffect(() => gymnast.current?.closeUp(near ? 0.9 : 0), [near, here, gymnast]);
  // Another body begins moving.
  useEffect(() => setResting(false), [who]);
  const does: Array<[string, () => void]> =
    who === "child"
      ? MOVES.map(([move, name]) => [name, () => gymnast.current?.play(move)])
      : GESTURES.map(([pose, name]) => [name, () => gymnast.current?.gesture(pose)]);

  return (
    <div className={cn("club-sunny relative isolate h-[min(52svh,460px)] overflow-clip rounded-b-[28px] lg:h-[min(80svh,720px)] lg:rounded-[28px]", className)}>
      <Cloth look={leotard} />
      <div ref={place} className="absolute inset-x-0 bottom-[58px] top-2 cursor-grab active:cursor-grabbing" />
      {here ? (
        <>
          {/* Low, where the menu of the site does not cover them when it comes back. */}
          <div role="group" aria-label="Cómo verlo" className="pointer-events-none absolute inset-x-2 bottom-[62px] flex items-end gap-1.5 *:pointer-events-auto lg:inset-x-3">
            <div className="mr-auto grid justify-items-start gap-1.5">
              {calm ? null : (
                <ClubButton
                  tone="onGroup"
                  className={button}
                  onClick={() => {
                    gymnast.current?.rest(!resting);
                    setResting(!resting);
                  }}
                >
                  {resting ? "Seguir" : "Parar"}
                </ClubButton>
              )}
              <ClubButton tone="onGroup" className={button} onClick={() => gymnast.current?.turn(Math.PI / 4, true)}>
                Girar
              </ClubButton>
            </div>
            <ClubButton tone="onGroup" className={button} onClick={() => onNear(!near)}>
              {near ? "Cuerpo entero" : "Ver la cara"}
            </ClubButton>
          </div>
          <div role="group" aria-label={who === "child" ? "Que haga un elemento" : "Que haga un gesto"} className="absolute inset-x-2 bottom-2.5 flex justify-center gap-1.5">
            {does.map(([name, act]) => (
              <ClubButton
                key={name}
                tone="onGroup"
                // Not `disabled`: the focus would be lost while she moves.
                aria-disabled={busy}
                className={cn(button, "aria-disabled:opacity-55")}
                onClick={() => {
                  if (busy) return;
                  onNear(false);
                  act();
                }}
              >
                {name}
              </ClubButton>
            ))}
          </div>
        </>
      ) : (
        <p role="status" className="absolute inset-0 grid place-items-center px-8 text-center text-lg font-semibold">
          {state === "coming"
            ? "Preparando el dibujo…"
            : state === "lost"
              ? "El dibujo no ha llegado. Mira si tienes conexión y vuelve a cargar la página."
              : "Este navegador no puede enseñar dibujos en 3D. Prueba con otro o desde otro móvil."}
        </p>
      )}
    </div>
  );
}
