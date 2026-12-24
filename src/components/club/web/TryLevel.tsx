"use client";

import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { BASE3, Check } from "./pieces";

const ELEMENTS = ["Rueda lateral", "Vertical contra la pared", "Puente desde el suelo", "Rondada"];

/** The elements of a level: with the last one, she moves up. */
export function TryLevel() {
  const [done, setDone] = useState<readonly string[]>(ELEMENTS.slice(0, 2));
  const list = useRef<HTMLUListElement>(null);
  const passed = done.length === ELEMENTS.length;
  return (
    <div className="club rounded-[28px] p-5 shadow-[0_0_0_1px_var(--club-line)] sm:p-7">
      <p role="status" className="text-lg font-semibold">
        {passed
          ? "Alma tiene todo el nivel 1"
          : `A Alma le ${ELEMENTS.length - done.length === 1 ? "falta 1 elemento" : `faltan ${ELEMENTS.length - done.length} elementos`}`}
      </p>
      <ul ref={list} className="mt-3">
        {ELEMENTS.map((element) => {
          const has = done.includes(element);
          return (
            <li key={element} className="border-t border-club-line">
              <button
                type="button"
                aria-pressed={has}
                onClick={() => setDone((all) => (has ? all.filter((one) => one !== element) : [...all, element]))}
                className="flex min-h-[58px] w-full items-center gap-3 text-left"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors duration-200",
                    has ? "bg-[#08754a] text-white" : "bg-club-fill-2 text-transparent"
                  )}
                >
                  <Check />
                </span>
                <span className={has ? "font-semibold" : "text-club-soft"}>{element}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div
        style={groupVars(BASE3)}
        className={cn(
          "relative isolate mt-3 grid min-h-[104px] items-center overflow-clip rounded-[20px] px-5 py-4 transition-colors duration-300",
          passed ? "bg-group text-club-paper [--club-focus:#fff]" : "bg-club-fill text-club-soft"
        )}
      >
        {passed ? (
          <>
            <Cloth look={BASE3} />
            <div className="club-turn relative flex flex-wrap items-center gap-4">
              <span className="rounded-2xl bg-club-paper p-2">
                <Leotard look={BASE3} name="Alma Vidal" className="w-11" />
              </span>
              <p className="min-w-0 flex-1">
                <b className="block font-club-display text-2xl font-bold leading-tight">Pasa al nivel 2</b>
                Su diploma, listo para imprimir
              </p>
              <ClubButton
                tone="ghost"
                className="text-club-paper"
                onClick={() => {
                  // This button goes away with the diploma.
                  list.current?.querySelector("button")?.focus();
                  setDone(ELEMENTS.slice(0, 2));
                }}
              >
                Otra vez
              </ClubButton>
            </div>
          </>
        ) : (
          <p>Toca lo que ya le sale. Con los cuatro, pasa de nivel.</p>
        )}
      </div>
    </div>
  );
}
