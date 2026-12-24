"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { BLEED, type Gymnast, OPENING, type Turn } from "./gymnast-types";
import { turnByHand } from "./hands";
import { useAsked } from "./useAsked";

/** A whole element, at the pace of the previous pictures. */
const LASTS = 3200;
const bleed = `-${BLEED * 100}%`;
const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

interface PerformerProps {
  /** With another one she changes clothes and does it again. */
  turn: Turn;
  /** She begins in the air and lands as the page goes by. Without it, she does her element when she is seen. */
  withScroll?: boolean;
  /** What the button says: «Ver la rueda». */
  action: string;
  /** What is there until she comes, and always for who asks for less movement or less data. */
  children: ReactNode;
  className?: string;
}

/** A gymnast anywhere on a page. She can be turned with the finger. */
export function Performer({ turn, withScroll = false, action, children, className }: PerformerProps) {
  const box = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const wearing = useRef(turn);
  const perform = useRef<() => void>(() => {});
  const [alive, setAlive] = useState(false);
  const moving = useAsked("(prefers-reduced-motion: no-preference)");

  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saving || !moving) return;
    const [hers, picture] = [box.current!, place.current!];
    const yaw = { hover: 0, drag: 0, shown: 0 };
    let gymnast: Gymnast | null = null;
    let gone = false;
    let asked = false;
    let raf = 0;
    let last = 0;
    let began = -Infinity;
    // Standing, with her arms up, unless the page is what moves her.
    const opening = OPENING[wearing.current.clip];
    let goal = withScroll ? opening : 1;
    let at = goal;

    const frame = (time: number) => {
      const passed = Math.min(Math.max(time - last, 0), 50);
      last = time;
      const reach = (from: number, to: number, slack: number) =>
        Math.abs(to - from) < slack ? to : from + (to - from) * (1 - Math.exp(-passed / 90));
      const doing = time - began < LASTS;
      at = doing ? clamp((time - began) / LASTS) : reach(at, goal, 0.0005);
      yaw.shown = reach(yaw.shown, yaw.hover + yaw.drag, 0.05);
      gymnast?.draw(wearing.current, at, yaw.shown);
      raf = doing || at !== goal || yaw.shown !== yaw.hover + yaw.drag ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      if (raf || gone || !gymnast) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const read = () => {
      const { bottom, height } = hers.getBoundingClientRect();
      const start = bottom + window.scrollY;
      goal = opening + (1 - opening) * clamp((start - bottom) / Math.max(start - height * 0.35, 1));
      wake();
    };
    perform.current = () => {
      // Changing clothes in the middle does not start it again.
      if (performance.now() - began > LASTS) {
        began = performance.now();
        if (withScroll) goal = 1;
      }
      wake();
    };

    const bring = async () => {
      try {
        const { createGymnast } = await import("./gymnast");
        const made = await createGymnast(picture);
        if (gone) return made.dispose();
        gymnast = made;
        gymnast.draw(wearing.current, at, 0);
        setAlive(true);
        if (withScroll) read();
        else perform.current();
      } catch {
        // Without 3D, what was there stays.
      }
    };
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || asked) return;
        asked = true;
        near.disconnect();
        if (document.readyState === "complete") void bring();
        else window.addEventListener("load", bring, { once: true });
      },
      { threshold: 0.25 }
    );
    near.observe(hers);
    const lost = () => {
      gymnast?.dispose();
      gymnast = null;
      setAlive(false);
    };
    // It does not bubble: it is heard on its way down.
    picture.addEventListener("webglcontextlost", lost, true);
    const letGo = turnByHand(hers, hers, yaw, wake);
    const watch = new ResizeObserver(wake);
    watch.observe(hers);
    if (withScroll) window.addEventListener("scroll", read, { passive: true });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      near.disconnect();
      watch.disconnect();
      letGo();
      window.removeEventListener("scroll", read);
      window.removeEventListener("load", bring);
      picture.removeEventListener("webglcontextlost", lost, true);
      gymnast?.dispose();
      setAlive(false);
    };
  }, [moving, withScroll]);
  useEffect(() => {
    // By what it says: a page that is painted again sends another object with the same clothes.
    if (JSON.stringify(wearing.current) === JSON.stringify(turn)) return;
    wearing.current = turn;
    perform.current();
  }, [turn]);

  return (
    <div className={cn("relative aspect-[776/656]", className)}>
      <div ref={box} className={cn("absolute inset-0", alive && "cursor-grab touch-pan-y active:cursor-grabbing")}>
        <div aria-hidden="true" className={cn("grid h-full place-items-center", alive && "invisible")}>
          {children}
        </div>
        <div
          ref={place}
          data-gymnast
          aria-hidden="true"
          className={cn("pointer-events-none absolute", !alive && "invisible")}
          style={{ left: bleed, top: bleed, width: `${(1 + 2 * BLEED) * 100}%`, height: `${(1 + 2 * BLEED) * 100}%` }}
        />
      </div>
      {alive ? (
        <button
          type="button"
          onClick={() => perform.current()}
          className={cn(
            // On the side that she leaves free.
            turn.clip === "rueda" ? "right-0" : "left-0",
            "absolute bottom-0 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ffffffa6] px-4 text-[15px] font-semibold text-[#161a3a]"
          )}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
            <path d="M7 4.5v15l12-7.5z" />
          </svg>
          {action}
        </button>
      ) : null}
    </div>
  );
}
