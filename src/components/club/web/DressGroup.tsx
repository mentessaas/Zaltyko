"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton, LeotardPicker, Segmented } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { webLook } from "./looks";
import type { ClipName } from "./story/gymnast-types";
import { Performer } from "./story/Performer";
import { TAN, turnOf } from "./story/who";
import { webWidth } from "./WebFrame";

const ELEMENTS: readonly { value: ClipName; label: string; action: string }[] = [
  { value: "rueda", label: "Rueda", action: "Otra rueda" },
  { value: "mortal", label: "Mortal", action: "Otro mortal" },
  { value: "pirueta", label: "Pirueta", action: "Otra pirueta" },
];

/** The leotard of a group, chosen as in the app and worn by a gymnast there and then. */
export function DressGroup() {
  const [look, setLook] = useState(webLook("turquesa", "half"));
  const [clip, setClip] = useState<ClipName>("rueda");
  const [name, setName] = useState("Base 2");
  const turn = useMemo(() => turnOf({ clip, look }, TAN), [clip, look]);
  return (
    <section
      aria-labelledby="home-dress"
      style={groupVars(look)}
      className="club-sunny relative isolate overflow-clip transition-colors duration-300"
    >
      <Cloth look={look} />
      <div
        className={cn(
          webWidth,
          "relative grid gap-x-14 gap-y-6 py-14 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:grid-rows-[auto_auto_1fr] lg:py-24"
        )}
      >
        <div className="min-w-0">
          <h2 id="home-dress" className="text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]">
            Viste a tu grupo
          </h2>
          <p className="mt-4 max-w-[44ch] text-xl leading-snug">
            Cada grupo lleva su maillot en el horario, en las listas y en el móvil de las familias. Lo reconoces antes
            de leerlo.
          </p>
        </div>
        {/* On a phone she is right over the colours: choosing one is seen on her. */}
        <div className="grid min-w-0 gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Performer
            turn={turn}
            action={ELEMENTS.find(({ value }) => value === clip)!.action}
            className="mx-auto w-full max-w-[660px]"
          >
            <Leotard look={look} className="w-[38%]" />
          </Performer>
          {/* The cloth of this one is the light one at night too, and so are its buttons. */}
          <div className="mx-auto [--club-bg:#ffffff] [--club-fill:#ffffff] [--club-ink:#161a3a]">
            <Segmented label="Qué elemento hace" options={ELEMENTS} value={clip} onChange={setClip} />
          </div>
        </div>
        <div className="grid content-start gap-5 rounded-[28px] bg-club-bg p-5 text-club-ink [--club-focus:var(--club-ink)] sm:p-6 lg:row-span-2 lg:self-start [&_.grid-cols-4]:!grid-cols-4">
          <LeotardPicker look={look} onChange={setLook} />
          <label className="grid gap-2 font-semibold">
            Nombre del grupo
            <input
              value={name}
              maxLength={22}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              className="w-full px-4"
            />
          </label>
        </div>
        <div className="lg:col-start-2">
          <p className="mb-2 font-semibold">Así sale en tu horario</p>
          <p className="club-edge relative isolate grid min-h-[72px] grid-cols-[62px_minmax(0,1fr)_auto] items-center gap-x-3 overflow-clip rounded-[20px] bg-group px-5 py-2.5 text-club-paper transition-colors duration-300">
            <Cloth look={look} />
            <span className="relative font-semibold">17:30</span>
            <b className="relative truncate font-club-display text-xl font-bold leading-tight">
              {name.trim() || "Tu grupo"}
            </b>
            <span className="relative text-[15px]">con Marta</span>
          </p>
          <p className="mt-4">
            <ClubButton asChild className="min-h-14 bg-[#161a3a] px-6 text-lg text-white">
              <Link href="/auth/register?role=owner&origen=maillot">Crear mi club gratis</Link>
            </ClubButton>
          </p>
        </div>
      </div>
    </section>
  );
}
