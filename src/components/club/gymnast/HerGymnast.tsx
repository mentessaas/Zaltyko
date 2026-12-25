"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import type { GymnastAvatar, Move, Pose } from "@/lib/gymnast-avatar/gymnast";
import { cn } from "@/lib/utils";

import { theGymnast } from "./words";
import { type AnyLook, clothOf, loadAvatarFiles, whoWears } from "./useGymnast";

const MOVES: Move[] = ["mortal", "rueda", "pirueta"];
const GESTURES: Pose[] = ["aplaude", "saluda", "celebra"];
/** She greets and stands still: under five seconds, so there is nothing to stop. */
const GREETING = 3200;
const SETTLING = 900;

/**
 * Her, small, on a profile. She greets once and then stands still, without
 * spending battery; a tap makes her do an element, or a gesture if she is a
 * coach. While she comes, or if this browser cannot show her, what is inside
 * stays: the leotard of her group.
 */
export function HerGymnast({ look, leotard, name, className, children }: {
  look: AnyLook;
  leotard: Leotard;
  /** Whose she is. Without it she is the one of whoever is looking. */
  name?: string;
  className?: string;
  children: ReactNode;
}) {
  const place = useRef<HTMLSpanElement>(null);
  const her = useRef<GymnastAvatar | null>(null);
  const wears = useRef({ look, leotard });
  /** Draws until this moment, and as long as she is moving. */
  const wake = useRef<(milliseconds: number) => void>(() => undefined);
  const next = useRef(0);
  const who = whoWears(leotard);
  const [here, setHere] = useState(false);

  useEffect(() => {
    let gone = false;
    let raf = 0;
    let last = 0;
    let until = 0;
    let resting = 0;
    let watch: ResizeObserver | undefined;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void Promise.all([import("@/lib/gymnast-avatar/gymnast"), loadAvatarFiles(who)])
      .then(([{ createAvatar }, files]) => {
        if (gone || !place.current) return;
        const avatar = createAvatar(files, { calm, who });
        her.current = avatar;
        avatar.wear(wears.current.look, clothOf(wears.current.leotard));
        avatar.canvas.setAttribute("aria-hidden", "true");
        place.current.append(avatar.canvas);
        const frame = (now: number) => {
          avatar.draw(Math.min(0.1, (now - last) / 1000));
          last = now;
          if (avatar.busy) until = Math.max(until, now + SETTLING);
          raf = now < until ? requestAnimationFrame(frame) : 0;
        };
        wake.current = (milliseconds) => {
          until = Math.max(until, performance.now() + milliseconds);
          if (raf) return;
          last = performance.now();
          raf = requestAnimationFrame(frame);
        };
        avatar.pose("saluda");
        resting = window.setTimeout(() => {
          avatar.pose("quieta");
          avatar.rest(true);
        }, GREETING);
        watch = new ResizeObserver(() => wake.current(50));
        watch.observe(place.current);
        wake.current(GREETING + SETTLING);
        setHere(true);
      })
      // The leotard is still there.
      .catch(() => undefined);
    return () => {
      gone = true;
      window.clearTimeout(resting);
      cancelAnimationFrame(raf);
      watch?.disconnect();
      wake.current = () => undefined;
      her.current?.dispose();
      her.current = null;
      setHere(false);
    };
  }, [who]);
  useEffect(() => {
    wears.current = { look, leotard };
    her.current?.wear(look, clothOf(leotard));
    wake.current(SETTLING);
  }, [look, leotard]);

  return (
    <button
      type="button"
      disabled={!here}
      aria-label={
        name
          ? `${theGymnast(leotard)} de ${name}. Pulsa para que haga un elemento.`
          : "Tu avatar. Pulsa para que haga un gesto."
      }
      onClick={() => {
        if (!her.current || her.current.busy) return;
        const turn = next.current++;
        if (who === "adult") her.current.gesture(GESTURES[turn % GESTURES.length]!);
        else her.current.play(MOVES[turn % MOVES.length]!);
        wake.current(SETTLING);
      }}
      className={cn("relative grid shrink-0 place-items-center overflow-clip rounded-[22px] bg-[color-mix(in_srgb,var(--group-light),#fff_38%)]", className)}
    >
      <span ref={place} className="absolute inset-0 [&>canvas]:h-full [&>canvas]:w-full" />
      {here ? null : children}
    </button>
  );
}
