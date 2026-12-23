"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { webLook } from "./looks";

/** Invented, as everything in this list. */
const GYMNASTS = [
  "Abril Cano",
  "Blanca Rey",
  "Candela Vidal",
  "Claudia Sanz",
  "Elena Mora",
  "Irene Pons",
  "Julia Costa",
  "Lucía Vega",
  "Manuela Ortiz",
  "Martina Soler",
  "Noa Campos",
  "Valeria Díaz",
];
const LOOK = webLook("esmeralda", "diag");
const first = (name: string) => name.split(" ")[0]!;

/** Taking the list as it is taken inside: everybody is in, and she taps who is missing. */
export function TryList() {
  const [missing, setMissing] = useState<readonly string[]>([]);
  const [saved, setSaved] = useState(false);
  const title = useRef<HTMLParagraphElement>(null);
  const start = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    if (saved) title.current?.focus({ preventScroll: true });
    else start.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, [saved]);
  const here = GYMNASTS.length - missing.length;
  const swap = (value: boolean) => {
    moved.current = true;
    setSaved(value);
    if (!value) setMissing([]);
  };

  return (
    <div
      style={groupVars(LOOK)}
      className="relative isolate overflow-clip rounded-[30px] bg-group p-4 text-club-paper [--club-focus:#fff] sm:p-7"
    >
      <Cloth look={LOOK} />
      <div className="relative grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
        <div>
          <h3 className="text-[34px] font-bold">Base 3</h3>
          <p className="mt-1">De 17:30 a 19:00, tapiz grande, con Marta</p>
          <p className="mt-2 flex items-center gap-2 font-semibold">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--group-light)]" />
            En el tapiz ahora
          </p>
        </div>
        {saved ? (
          <div className="grid min-h-[236px] content-center gap-4">
            <p
              ref={title}
              tabIndex={-1}
              className="font-club-display text-[clamp(28px,4vw,44px)] font-bold leading-[1.05] outline-none"
            >
              {missing.length === 0 ? "Lista guardada. Han venido todas." : `Lista guardada. Han venido ${here}.`}
            </p>
            {missing.length ? (
              <p className="text-lg">
                {missing.length === 1 ? "Ha faltado" : "Han faltado"} {joinNames(missing.map(first))}.
              </p>
            ) : null}
            <p>
              <ClubButton asChild tone="onGroup" className="mb-2 mr-2">
                <Link href="/auth/register?role=owner&origen=lista">Crear mi club gratis</Link>
              </ClubButton>
              <ClubButton tone="ghost" className="text-club-paper" onClick={() => swap(false)}>
                Probar otra vez
              </ClubButton>
            </p>
          </div>
        ) : (
          <div ref={start}>
            <div role="group" aria-label="Quién ha venido" className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2">
              {GYMNASTS.map((name) => {
                const away = missing.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={!away}
                    onClick={() => setMissing((all) => (away ? all.filter((one) => one !== name) : [...all, name]))}
                    className={cn(
                      "grid min-h-[92px] content-center justify-items-center gap-1 rounded-2xl px-1 py-2 text-[15px] font-semibold transition-transform duration-100 active:scale-95",
                      away ? "bg-[#ffffffd9] text-club-soft" : "bg-club-paper text-club-paper-ink"
                    )}
                  >
                    <Leotard look={LOOK} name={name} empty={away} className="w-11" />
                    <span className={cn("max-w-full truncate", away && "line-through")}>{first(name)}</span>
                    <span className="sr-only">
                      {name.slice(first(name).length)}, {away ? "falta" : "ha venido"}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-lg">
                <b>{here}</b> {here === 1 ? "viene" : "vienen"}
                {missing.length
                  ? ` y ${missing.length} ${missing.length === 1 ? "falta" : "faltan"}`
                  : ". Toca a quien falte"}
              </p>
              <ClubButton tone="onGroup" onClick={() => swap(true)}>
                Guardar lista
              </ClubButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
