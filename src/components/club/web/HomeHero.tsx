"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { webLook } from "./looks";
import { webWidth } from "./WebFrame";
import { StartButton } from "./WebPieces";

/** The same layout, in the leotard of three groups. The pictures are in public/gimnasta. */
const DRESSED = [
  { color: "violeta", look: webLook("violeta", "wave") },
  { color: "esmeralda", look: webLook("esmeralda", "diag") },
  { color: "frambuesa", look: webLook("frambuesa", "v") },
] as const;
/** Two rounds of a picture that lasts 84 frames of 42 ms and rests 1.1 s. */
const STAY = 2 * (84 * 42 + 1100);

/**
 * A gymnast in the air and what this is. The still picture is there from the
 * first moment; the moving one comes when the page has finished loading, and
 * never for who asks for less movement or less data.
 */
export function HomeHero() {
  const [at, setAt] = useState(0);
  const [moves, setMoves] = useState(false);
  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || saving) return;
    const start = () => setMoves(true);
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  useEffect(() => {
    if (!moves) return;
    let gone = false;
    const next = (at + 1) % DRESSED.length;
    const timer = window.setTimeout(() => {
      // Her clothes and the wall change together: only once the picture is here.
      const picture = new Image();
      picture.onload = () => {
        if (!gone && !document.hidden) setAt(next);
      };
      picture.src = `/gimnasta/pirueta-${DRESSED[next]!.color}.webp`;
    }, STAY);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [at, moves]);

  const { color, look } = DRESSED[at]!;
  return (
    <section
      aria-labelledby="hero-title"
      style={groupVars(look)}
      className="club-sunny relative isolate overflow-clip transition-colors duration-500"
    >
      <Cloth look={look} />
      <div
        className={cn(
          webWidth,
          "relative flex flex-col pb-12 pt-[76px] lg:min-h-[min(760px,100svh)] lg:justify-end lg:pb-20 lg:pt-32"
        )}
      >
        {/* As tall as fits beside the words (620px and the margins): in the air her arms reach both sides of the picture. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- an animated picture: the optimizer would freeze it. */}
        <img
          src={`/gimnasta/pirueta-${color}${moves ? "" : "-quieta"}.webp`}
          alt=""
          width={778}
          height={694}
          fetchPriority="high"
          className="mx-auto h-[270px] w-auto max-w-none sm:h-[340px] lg:absolute lg:bottom-6 lg:right-0 lg:h-[min(88%,600px,calc((100vw-660px)*0.892))]"
        />
        <div className="relative max-w-[620px]">
          <h1
            id="hero-title"
            className="text-balance text-[clamp(44px,6.6vw,88px)] font-extrabold !leading-[0.96] !tracking-[-0.03em]"
          >
            El software de tu academia de gimnasia
          </h1>
          <p className="mt-4 max-w-[36ch] text-lg leading-snug sm:text-xl">
            Grupos, clases, listas y cuotas en un solo sitio. Tu equipo pasa lista desde el móvil.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <StartButton origin="inicio" onSunny />
            <ClubButton asChild tone="ghost" className="min-h-14 px-4 text-lg">
              <Link href="/demo?origen=inicio">Probar la demo</Link>
            </ClubButton>
          </div>
          <p className="mt-3 text-[15px] font-medium">Gratis hasta 30 gimnastas. Sin tarjeta.</p>
        </div>
      </div>
    </section>
  );
}
