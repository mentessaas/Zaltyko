"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { Cloth, groupVars, Leotard } from "../Leotard";
import { webLook } from "./looks";
import { BASE1, BASE3, MINI } from "./pieces";

const at = (hours: number, minutes = 0) => hours * 60 + minutes;
const clock = (minute: number) => `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, "0")}`;
const [OPENS, SHUTS] = [at(16), at(21)];
const CLASSES = [
  { from: at(16, 15), to: at(17, 15), name: "Base 1", where: "Tapiz grande, con Marta", look: BASE1 },
  { from: at(16, 30), to: at(18), name: "Masculina base", where: "Aparatos, con Iván", look: webLook("cielo", "band") },
  { from: at(17, 30), to: at(19), name: "Base 3", where: "Tapiz grande, con Marta", look: BASE3 },
  { from: at(17, 45), to: at(18, 45), name: "Rítmica mini", where: "Sala de rítmica, con Nerea", look: MINI },
  {
    from: at(19),
    to: at(20, 30),
    name: "Rítmica conjunto",
    where: "Sala de rítmica, con Nerea",
    look: webLook("mandarina", "sun"),
  },
  {
    from: at(19, 15),
    to: at(20, 45),
    name: "Nivel 5",
    where: "Tapiz grande, con Iván",
    look: webLook("granate", "gems"),
  },
];

/** An afternoon of a club. The hour goes by with the page, until somebody takes the clock. */
export function AfternoonClock({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(at(17, 50));
  const list = useRef<HTMLOListElement>(null);
  const taken = useRef(false);
  const id = useId();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const read = () => {
      if (taken.current) return;
      const { top, height } = list.current!.getBoundingClientRect();
      const gone = (window.innerHeight * 0.75 - top) / (height + window.innerHeight * 0.12);
      setNow(Math.round((OPENS + (SHUTS - OPENS) * Math.min(Math.max(gone, 0), 1)) / 5) * 5);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  const training = CLASSES.filter(({ from, to }) => from <= now && now < to).length;

  return (
    <div className="grid gap-x-16 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-[auto_1fr]">
      {children}
      {/* On a phone the clock stays over the classes while they go by. */}
      <div className="sticky top-0 z-10 -mx-4 bg-[var(--dress-ground,var(--club-bg))] px-4 pb-2 pt-4 sm:-mx-7 sm:px-7 lg:static lg:m-0 lg:bg-transparent lg:p-0">
        <p className="float-left mr-4 font-club-display text-[56px] lg:float-none lg:mt-7 lg:text-[clamp(72px,9vw,120px)] font-extrabold tabular-nums leading-none tracking-[-0.04em]">
          {clock(now)}
        </p>
        <p className="pt-4 text-lg lg:pt-2">
          {training === 0
            ? now < CLASSES[0]!.from
              ? "Abriendo el gimnasio"
              : "Hasta mañana"
            : `${training} ${training === 1 ? "grupo" : "grupos"} en el tapiz`}
        </p>
        <label htmlFor={id} className="clear-both block font-semibold max-lg:sr-only lg:mt-5">
          Mueve la hora
        </label>
        <input
          id={id}
          type="range"
          min={OPENS}
          max={SHUTS}
          step={5}
          value={now}
          aria-valuetext={clock(now)}
          onChange={(event) => {
            taken.current = true;
            setNow(Number(event.target.value));
          }}
          className="clear-both block h-11 w-full cursor-pointer lg:max-w-[420px]"
        />
      </div>
      <ol ref={list} className="grid gap-2 max-lg:mt-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {CLASSES.map(({ from, to, name, where, look }) => {
          const state = now < from ? "later" : now < to ? "now" : "over";
          return (
            <li
              key={name}
              style={groupVars(look)}
              className={cn(
                "relative isolate grid min-h-[74px] grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 overflow-clip rounded-[20px] px-5 py-2.5",
                "transition-[background-color,color,transform] duration-300 motion-reduce:transition-none",
                state === "now" ? "club-edge bg-group text-club-paper lg:-translate-x-5" : "bg-club-fill"
              )}
            >
              {state === "now" ? <Cloth look={look} /> : null}
              <span className="relative font-semibold">{clock(from)}</span>
              <span className="relative min-w-0 leading-tight">
                <b className="block font-club-display text-xl font-bold leading-tight">{name}</b>
                <span className={cn("text-[15px]", state !== "now" && "text-club-soft")}>
                  {state === "now" ? "En el tapiz ahora" : state === "over" ? "Lista guardada" : where}
                </span>
              </span>
              <span className="relative rounded-xl bg-club-paper p-1">
                <Leotard look={look} className="w-8" />
              </span>
              {state === "now" ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1.5 origin-left bg-[var(--group-light)]"
                  style={{ transform: `scaleX(${(now - from) / (to - from)})` }}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
