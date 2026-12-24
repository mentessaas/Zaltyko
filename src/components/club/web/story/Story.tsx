"use client";

import Link from "next/link";
import { type ComponentType, type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../../controls";
import { Cloth, groupVars } from "../../Leotard";
import { webWidth } from "../WebFrame";
import { StartButton } from "../WebPieces";
import { BLEED, type Gymnast, OPENING } from "./gymnast-types";
import { turnByHand } from "./hands";
import { useAsked } from "./useAsked";
import { stillOf, turnOf, type Who } from "./who";

/** A gymnast with her element and her leotard, what the scene says and the piece of the app that does it. */
export interface StoryScene extends Who {
  id: string;
  /** Its name in the bar of scenes. */
  short: string;
  title: string;
  text: string;
  Piece?: ComponentType<{ step: number }>;
  /** The side she is seen from, in degrees. */
  yaw?: number;
  /** How many steps its piece takes to be finished. */
  steps?: number;
}

interface StoryProps {
  /** What the whole of it is about, for who hears the page. */
  label: string;
  /** At least two. They have to be the same ones on every render. */
  scenes: readonly StoryScene[];
  /** Where a registration or a visit to the demo comes from. */
  origin: string;
  /** Under the words of the first scene, that has no piece. */
  note: ReactNode;
}

/** Of each scene, the part in which she moves. In the rest, the curtain of the next one comes up. */
const PLAY = 0.7;
/** Word by word the question of web.css: a browser that does not understand it says no in both. */
const PINNED = "(scripting: enabled) and (prefers-reduced-motion: no-preference) and (min-height: 500px)";
const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
const bleed = `-${BLEED * 100}%`;

/**
 * A page that begins as a story: the page stays still while somebody scrolls, and
 * what moves is her. The scroll is the clock, so nothing runs on its own. With
 * less movement, or without scripts, the same scenes come one under another.
 */
export function Story({ label, scenes, origin, note }: StoryProps) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const spin = useRef<() => void>(() => {});
  const goTo = useRef<(scene: number) => void>(() => {});
  // Until it moves, every piece is finished: that is what search engines and the still version show.
  const [now, setNow] = useState<{ scene: number; step: number } | null>(null);
  const [alive, setAlive] = useState(false);
  const pinned = useAsked(PINNED);

  useEffect(() => {
    if (!pinned) return;
    const turns = scenes.map((scene) => turnOf(scene));
    const sideOf = (scene: number) => scenes[scene]!.yaw ?? 0;
    const opening = OPENING[scenes[0]!.clip];
    const LAST = scenes.length - 1;
    const END = LAST + PLAY;
    const [story, floor, picture] = [section.current!, stage.current!, place.current!];
    const hers = picture.parentElement!;
    const layers = [...floor.querySelectorAll<HTMLElement>("[data-scene]")];
    const walls = layers.map((layer) => layer.querySelector<HTMLElement>("[data-wall]")!);
    const cloths = walls.map((wall) => wall.querySelector<SVGElement>(".club-cloth")!);
    const fills = [...floor.querySelectorAll<HTMLElement>("[data-fill]")];
    let gymnast: Gymnast | null = null;
    let gone = false;
    let raf = 0;
    let last = 0;
    let size = { width: 1, height: 1, scene: 1, x: 0, y: 0, wide: 1 };
    let goal = 0;
    let at = 0;
    let told = "";
    const yaw = { hover: 0, drag: 0, shown: 0, spinFrom: -Infinity };

    const read = () => {
      goal = clamp(-story.getBoundingClientRect().top / size.scene, 0, END);
      wake();
    };
    const words = layers.map((layer) => layer.querySelector<HTMLElement>(".club-story-words")!);
    const measure = () => {
      // As tall as fits over the highest title. The first scene has the menu over it.
      const room = Math.min(...words.map(({ offsetTop }, index) => offsetTop - (index ? 0 : 56)));
      floor.style.setProperty("--room", `${room - 22}px`);
      const [frame, box] = [floor.getBoundingClientRect(), picture.getBoundingClientRect()];
      size = {
        width: frame.width,
        height: frame.height,
        scene: Math.max(1, (story.offsetHeight - frame.height) / END),
        x: box.left - frame.left,
        // Where she ends: under the menu she is lower, but the curtain comes later.
        y: hers.offsetTop + picture.offsetTop,
        wide: box.width,
      };
      read();
    };

    const paint = (time: number) => {
      const scene = Math.min(Math.floor(at), LAST);
      const played = clamp((at - scene) / PLAY);
      const curtain = clamp((at - scene - PLAY) / (1 - PLAY));
      const slope = Math.min(size.width * 0.2, 190);
      const left = (1 - curtain) * (size.height + slope);
      layers.forEach((layer, index) => {
        if (!index) return;
        const [a, b] = index <= scene ? [-slope, -slope] : index === scene + 1 ? [left, left - slope] : [1e4, 1e4];
        const under = (gap: number) => `polygon(0 ${a + gap}px, 100% ${b + gap}px, 100% 200%, 0 200%)`;
        layer.style.clipPath = under(0);
        walls[index]!.style.clipPath = under(Math.min(18, size.width * 0.03));
      });
      cloths[scene]!.style.transform = `translateY(${5 - 10 * played}%) scale(1.14)`;
      if (scene < LAST) cloths[scene + 1]!.style.transform = "translateY(5%) scale(1.14)";
      floor.style.setProperty("--menu-gone", `${clamp(at / 0.15)}`);
      fills.forEach((fill, index) => (fill.style.transform = `scaleX(${clamp(at - index)})`));

      if (gymnast) {
        const line = (x: number) => left - (slope * x) / size.width - size.y;
        gymnast.draw(
          turns[scene]!,
          scene ? played : opening + (1 - opening) * played,
          sideOf(scene) + yaw.shown + 360 * (1 - clamp((time - yaw.spinFrom) / 2200)) ** 3,
          curtain && scene < LAST
            ? {
                turn: turns[scene + 1]!,
                at: 0,
                yaw: sideOf(scene + 1) + yaw.shown,
                line: [line(size.x), line(size.x + size.wide)],
              }
            : undefined
        );
      }
      const { steps = 0 } = scenes[scene]!;
      const step = Math.floor(clamp((played - 0.1) / 0.7) * steps + 0.001);
      if (told !== `${scene} ${step}`) {
        told = `${scene} ${step}`;
        setNow({ scene, step });
      }
    };
    const frame = (time: number) => {
      // The first frame can be dated before the scroll that asked for it.
      const passed = clamp(time - last, 0, 50);
      last = time;
      const reach = (from: number, to: number, slack: number) =>
        Math.abs(to - from) < slack ? to : from + (to - from) * (1 - Math.exp(-passed / 90));
      at = reach(at, goal, 0.0005);
      yaw.shown = reach(yaw.shown, yaw.hover + yaw.drag, 0.05);
      paint(time);
      const still = at === goal && yaw.shown === yaw.hover + yaw.drag && time - yaw.spinFrom > 2200;
      raf = still ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => {
      if (raf || gone) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    spin.current = () => {
      yaw.spinFrom = performance.now();
      wake();
    };
    goTo.current = (scene) =>
      window.scrollTo({
        top: window.scrollY + story.getBoundingClientRect().top + size.scene * (scene ? scene + PLAY * 0.82 : 0),
        behavior: "smooth",
      });

    const letGo = turnByHand(hers, floor, yaw, wake);

    at = goal;
    measure();
    at = goal;
    const watch = new ResizeObserver(measure);
    watch.observe(floor);
    window.addEventListener("scroll", read, { passive: true });

    // She comes alive when the page has finished loading. Until then, and to save data, the still pictures stand for her.
    const bring = async () => {
      try {
        const { createGymnast } = await import("./gymnast");
        const made = await createGymnast(picture);
        if (gone) return made.dispose();
        gymnast = made;
        paint(performance.now());
        setAlive(true);
        if (at < 0.2) spin.current();
      } catch {
        // Without 3D the story goes on with the still pictures.
      }
    };
    const lost = () => {
      gymnast?.dispose();
      gymnast = null;
      setAlive(false);
    };
    // It does not bubble: it is heard on its way down.
    picture.addEventListener("webglcontextlost", lost, true);
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!saving) {
      if (document.readyState === "complete") void bring();
      else window.addEventListener("load", bring, { once: true });
    }
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      window.removeEventListener("scroll", read);
      window.removeEventListener("load", bring);
      letGo();
      picture.removeEventListener("webglcontextlost", lost, true);
      gymnast?.dispose();
      for (const item of [...layers, ...walls]) item.style.clipPath = "";
      for (const cloth of cloths) cloth.style.transform = "";
      setAlive(false);
      setNow(null);
    };
  }, [pinned, scenes]);

  return (
    <section
      ref={section}
      aria-label={label}
      style={{ "--scenes": scenes.length } as CSSProperties}
      className="club-story relative"
    >
      <div ref={stage} className="club-story-stage">
        {scenes.map(({ id, clip, look, title, text, Piece, steps = 0 }, index) => {
          const Title = index ? "h2" : "h1";
          const done = !now || index < now.scene ? steps : index === now.scene ? now.step : 0;
          return (
            <div key={id} data-scene={id} style={groupVars(look)} className="club-story-scene bg-group">
              <div data-wall className="club-sunny club-story-wall">
                <Cloth look={look} />
                <div className={cn(webWidth, "club-story-page")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- six kilobytes, already in its size. */}
                  <img
                    src={stillOf({ clip, look })}
                    alt=""
                    width={776}
                    height={656}
                    fetchPriority={index ? "low" : "high"}
                    className={cn("club-story-gymnast", alive && "invisible")}
                  />
                  <div className="club-story-words">
                    <Title className="club-story-title text-balance font-club-display font-extrabold">{title}</Title>
                    <p className="mt-3 max-w-[38ch] text-lg leading-snug sm:text-xl">{text}</p>
                    {Piece ? (
                      <div aria-hidden="true" className="club-story-piece">
                        <Piece step={done} />
                      </div>
                    ) : (
                      <div className="mt-3 text-[15px] font-medium">{note}</div>
                    )}
                  </div>
                  {index ? null : (
                    <div className="club-story-actions flex flex-wrap items-center gap-2">
                      <StartButton origin={origin} onSunny />
                      <ClubButton asChild tone="ghost" className="min-h-14 px-4 text-lg">
                        <Link href={`/demo?origen=${origin}`}>Probar la demo</Link>
                      </ClubButton>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        <div className={cn(webWidth, "club-story-page club-story-live pointer-events-none")}>
          <div className="club-story-gymnast pointer-events-auto cursor-grab touch-pan-y active:cursor-grabbing">
            <div
              ref={place}
              data-gymnast
              aria-hidden="true"
              className={cn("pointer-events-none absolute", !alive && "invisible")}
              style={{
                left: bleed,
                top: bleed,
                width: `${(1 + 2 * BLEED) * 100}%`,
                height: `${(1 + 2 * BLEED) * 100}%`,
              }}
            />
          </div>
          {alive ? (
            <button
              type="button"
              onClick={() => spin.current()}
              className="club-story-spin pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ffffffa6] px-4 text-[15px] font-semibold text-[#161a3a]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-5 w-5 fill-none stroke-current"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 11.5C20 9 16.4 7 12 7s-8 2-8 4.5S7.6 16 12 16h2M11.5 13l3 3-3 3" />
              </svg>
              Gírala
            </button>
          ) : null}
          <nav aria-label="Escenas" className="club-story-rail pointer-events-auto">
            {scenes.map(({ id, short }, index) => (
              <button
                key={id}
                type="button"
                aria-current={(now?.scene ?? 0) === index ? "step" : undefined}
                onClick={() => goTo.current(index)}
                className="group relative grid min-h-11 flex-1 content-center gap-1.5 text-left text-[15px] font-semibold text-[#161a3a]"
              >
                <span aria-hidden="true" className="h-1.5 overflow-clip rounded-full bg-[#161a3a33]">
                  <span data-fill className="block h-full origin-left scale-x-0 rounded-full bg-[#161a3a]" />
                </span>
                {/* On a phone only the scene that is on fits. */}
                <span
                  className={cn(
                    "whitespace-nowrap max-lg:group-[:not([aria-current])]:sr-only max-lg:absolute max-lg:top-[26px] max-lg:text-sm max-lg:leading-none",
                    index >= scenes.length / 2 ? "max-lg:right-0" : "max-lg:left-0"
                  )}
                >
                  {short}
                </span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}
