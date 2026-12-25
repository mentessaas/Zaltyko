"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import type { AvatarFiles, GymnastAvatar, Who } from "@/lib/gymnast-avatar/gymnast";
import type { CoachLook, GymnastLook } from "@/lib/gymnast-avatar/look";

export type AnyLook = GymnastLook | CoachLook;

export type Picture = Parameters<GymnastAvatar["picture"]>[2];

export async function loadAvatarFiles(who: Who): Promise<AvatarFiles> {
  const get = async (file: string) => {
    const answer = await fetch(`/gimnasta/${file}`, { credentials: "omit" });
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    return answer;
  };
  if (who !== "child") return { body: await get(who === "man" ? "hombre.bin" : "adulto.bin").then((answer) => answer.arrayBuffer()) };
  const [body, moves] = await Promise.all([
    get("cuerpo.bin").then((answer) => answer.arrayBuffer()),
    get("movimientos.json").then((answer) => answer.json()),
  ]);
  return { body, moves };
}

export const clothOf = ({ color, cut, shape }: Leotard) => ({ base: color.base, light: color.light, cut: cut.id, shape });
/** Whoever trains them is a grown-up, a woman or a man. */
export const whoIs = (look: AnyLook): Who => ("body" in look ? (look.body === "hombre" ? "man" : "woman") : "child");
export type Stage = ReturnType<typeof useGymnast>;

/** After a choice her face stays near for a while, and then she is seen whole. */
export function useCloseUp(look: AnyLook) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!near) return;
    const timer = window.setTimeout(() => setNear(false), 5000);
    return () => window.clearTimeout(timer);
  }, [near, look]);
  return [near, setNear] as const;
}

/** Her on a page. Everything about her stays in the browser. */
export function useGymnast(look: AnyLook, leotard: Leotard) {
  const who = whoIs(look);
  const place = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"coming" | "here" | "cannot" | "lost">("coming");
  const [busy, setBusy] = useState(false);
  /** Whoever asks for less movement gets her still: there is nothing to stop. */
  const [calm, setCalm] = useState(false);
  const gymnast = useRef<GymnastAvatar | null>(null);
  const wearing = useRef({ look, leotard });
  const queue = useRef<Array<() => void>>([]);
  const taken = useRef(new Map<string, string>());

  useEffect(() => {
    let gone = false;
    let raf = 0;
    let last = 0;
    setState("coming");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCalm(calm);
    let arrived = false;
    void Promise.all([import("@/lib/gymnast-avatar/gymnast"), loadAvatarFiles(who)])
      .then(([{ createAvatar }, files]) => {
        arrived = true;
        if (gone || !place.current) return;
        const her = createAvatar(files, { calm, who });
        gymnast.current = her;
        her.wear(wearing.current.look, clothOf(wearing.current.leotard));
        place.current.append(her.canvas);
        her.canvas.setAttribute("role", "img");
        her.canvas.setAttribute("aria-label", who === "child" ? "Tu gimnasta en 3D" : "Tu avatar en 3D");
        her.canvas.addEventListener("pointerdown", (event) => her.canvas.setPointerCapture(event.pointerId));
        her.canvas.addEventListener("pointermove", (event) => {
          if (her.canvas.hasPointerCapture(event.pointerId)) her.turn(event.movementX * 0.011);
        });
        her.pose("saluda");
        window.setTimeout(() => !gone && her.pose("quieta"), 3200);
        const frame = (now: number) => {
          raf = requestAnimationFrame(frame);
          // The little pictures are taken between two moments of her, one each time.
          if (!her.busy) queue.current.shift()?.();
          her.draw(Math.min(0.1, (now - last) / 1000));
          last = now;
          setBusy(her.busy);
        };
        last = performance.now();
        raf = requestAnimationFrame(frame);
        setState("here");
      })
      .catch(() => !gone && setState(arrived ? "cannot" : "lost"));
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      gymnast.current?.dispose();
      gymnast.current = null;
      queue.current = [];
      taken.current.clear();
    };
  }, [who]);

  useEffect(() => {
    wearing.current = { look, leotard };
    gymnast.current?.wear(look, clothOf(leotard));
  }, [look, leotard]);

  /** A still picture of her with something else on. It is given when there is time for it, or before the others if `now`. */
  const picture = useCallback((worn: AnyLook, cloth: Leotard, size: number, how: Picture, use: (source: string) => void, now = false) => {
    const key = JSON.stringify([worn, cloth.color.id, cloth.cut.id, cloth.shape, size, how]);
    const had = taken.current.get(key);
    if (had) return use(had);
    queue.current[now ? "unshift" : "push"](() => {
      const her = gymnast.current;
      if (!her) return;
      her.wear(worn, clothOf(cloth));
      const source = her.picture(size, size, how);
      her.wear(wearing.current.look, clothOf(wearing.current.leotard));
      if (taken.current.size > 120) taken.current.clear();
      taken.current.set(key, source);
      use(source);
    });
  }, []);
  const forgetPictures = useCallback(() => void (queue.current = []), []);

  return { who, place, state, busy, calm, gymnast, picture, forgetPictures };
}
