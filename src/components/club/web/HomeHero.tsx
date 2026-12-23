"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { webLook } from "./looks";
import { webWidth } from "./WebFrame";
import { StartButton } from "./WebPieces";

/**
 * Five gymnasts and three elements, never the same one twice in a row. The pictures are in public/gimnasta. `stays` is
 * what the element lasts (3.6, 2.4 and 3.8 s) and a moment standing: enough to read the words, and nobody waits.
 */
const TURNS = [
  { picture: "pirueta-violeta", look: webLook("violeta", "wave"), stays: 4500 },
  { picture: "rueda-mandarina", look: webLook("mandarina", "sun"), stays: 3900 },
  { picture: "mortal-granate", look: webLook("granate", "gems"), stays: 4700 },
  { picture: "pirueta-frambuesa", look: webLook("frambuesa", "v"), stays: 4500 },
  { picture: "mortal-esmeralda", look: webLook("esmeralda", "diag"), stays: 4700 },
] as const;
/**
 * What each turn says. The first is the heading of the page and never stops
 * being it: the others are written in the page from the start, one over the
 * other, so that nothing moves and search engines and screen readers have all.
 */
const NAME = "El software de tu academia de gimnasia";
const SAYS = [
  [NAME, "Grupos, clases, listas y cuotas en un solo sitio. Tu equipo pasa lista desde el móvil."],
  ["Pasa lista en tres toques", "Tocas a la gimnasta que falta y guardas. También sin cobertura en el pabellón."],
  [
    "Quién debe, cuánto y desde cuándo",
    "Preparas las cuotas de todas las familias a la vez y apuntas quién ha pagado.",
  ],
  ["Tu Excel, convertido en club", "Pegas tu lista y salen las gimnastas, los grupos y la primera lista."],
  ["Sabes quién puede subir de nivel", "Cada nivel con sus elementos. Cuando los tiene todos, pasa y sale su diploma."],
] as const;
const STILL = `/gimnasta/${TURNS[0].picture}-quieta.webp`;

/**
 * A gymnast in the air and what this is. The still picture is there from the
 * first moment; the moving ones come when the page has finished loading, one at
 * a time, and never for who asks for less movement or less data.
 */
export function HomeHero() {
  const [turn, setTurn] = useState<{ at: number; src: string }>({ at: 0, src: STILL });
  const [moves, setMoves] = useState(false);
  const [paused, setPaused] = useState(false);
  const pictures = useRef(new Map<number, Promise<Blob>>());
  const shownAt = useRef(0);
  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || saving) return;
    const start = () => setMoves(true);
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  useEffect(() => {
    if (!moves || paused) return;
    const first = turn.src === STILL;
    const at = first ? 0 : (turn.at + 1) % TURNS.length;
    let gone = false;
    let timer = 0;
    // Each one is brought once, while the one before is still moving.
    const picture =
      pictures.current.get(at) ??
      fetch(`/gimnasta/${TURNS[at]!.picture}.webp`).then((answer) => {
        if (!answer.ok) throw new Error("no picture");
        return answer.blob();
      });
    pictures.current.set(at, picture);
    picture.catch(() => pictures.current.delete(at));
    const show = async () => {
      if (gone) return;
      if (document.hidden) {
        timer = window.setTimeout(show, 1000);
        return;
      }
      let src = "";
      try {
        // An address of its own: she starts from the beginning every time.
        src = URL.createObjectURL(await picture);
        const ready = new Image();
        ready.src = src;
        await ready.decode();
      } catch {
        // The one that is there stays, standing.
        if (src) URL.revokeObjectURL(src);
        return;
      }
      if (gone) return URL.revokeObjectURL(src);
      shownAt.current = performance.now();
      // Her clothes and the wall change with her, never before.
      setTurn({ at, src });
    };
    const left = first ? 0 : shownAt.current + TURNS[turn.at]!.stays - performance.now();
    timer = window.setTimeout(show, Math.max(0, left));
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [turn, moves, paused]);
  useEffect(() => () => void (turn.src.startsWith("blob:") && URL.revokeObjectURL(turn.src)), [turn.src]);

  const { look } = TURNS[turn.at]!;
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
          src={turn.src}
          alt=""
          width={776}
          height={656}
          fetchPriority="high"
          className="mx-auto h-[270px] w-auto max-w-none sm:h-[340px] lg:absolute lg:bottom-16 lg:right-0 lg:h-[min(80%,580px,calc((100vw-660px)*0.845))]"
        />
        <div className="relative max-w-[620px]">
          <div className="grid">
            {SAYS.map(([title, text], index) => {
              const Title = index ? "p" : "h1";
              return (
                <div
                  key={title}
                  className={cn(
                    "self-end transition-opacity duration-300 [grid-area:1/1] motion-reduce:transition-none",
                    index !== turn.at && "pointer-events-none opacity-0"
                  )}
                >
                  {index ? (
                    <p aria-hidden="true" className="mb-2 text-lg font-semibold">
                      {NAME}
                    </p>
                  ) : null}
                  <Title
                    id={index ? undefined : "hero-title"}
                    className="text-balance font-club-display text-[clamp(44px,6.6vw,88px)] font-extrabold !leading-[0.96] !tracking-[-0.03em]"
                  >
                    {title}
                  </Title>
                  <p className="mt-4 max-w-[36ch] text-lg leading-snug sm:text-xl">{text}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <StartButton origin="inicio" onSunny />
            <ClubButton asChild tone="ghost" className="min-h-14 px-4 text-lg">
              <Link href="/demo?origen=inicio">Probar la demo</Link>
            </ClubButton>
          </div>
          <p className="mt-3 text-[15px] font-medium">Gratis hasta 30 gimnastas. Sin tarjeta.</p>
        </div>
        {moves ? (
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            className="absolute right-4 top-[76px] grid h-11 w-11 place-items-center rounded-full bg-[#ffffff80] sm:right-7 lg:bottom-4 lg:top-auto"
          >
            <span className="sr-only">{paused ? "Seguir con los movimientos" : "Parar los movimientos"}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
              <path d={paused ? "M8 5v14l11-7z" : "M7 5h4v14H7zM13 5h4v14h-4z"} />
            </svg>
          </button>
        ) : null}
      </div>
    </section>
  );
}
