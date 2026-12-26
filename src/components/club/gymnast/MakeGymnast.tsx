"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";
import { type CoachLook, firstLook, withBody } from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";

import { ClubButton, LeotardPicker } from "../controls";
import { Cloth, groupVars, Leotard as Garment } from "../Leotard";
import { webWidth } from "../web/WebFrame";
import { belowHer, GymnastStage, staysOnTop } from "./GymnastStage";
import { FIRST_MADE, forgetKept, keep, type Made, readKept } from "./kept";
import { anyCoachLook, anyLook, chosen, LookOptions, Part } from "./LookOptions";
import { Said } from "./Said";
import { CARD_FAILED, ShareCard, useShareCard } from "./ShareCard";
import { useCloseUp, useGymnast } from "./useGymnast";

type Step = "empezada" | "terminada" | "guardada";

/**
 * Three words and nothing else leave the phone: how many begin, end and keep one.
 * They are told once each time the page is opened. Remembering it for longer would
 * mean keeping something on the phone only to count.
 */
const tell = (step: Step) =>
  void fetch("/api/public/gimnasta", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ step }),
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

const PEOPLE: Array<{ name: string; shape: Leotard["shape"]; clothes: string; body?: CoachLook["body"] }> = [
  { name: "Niña", shape: "leotard", clothes: "Maillot" },
  { name: "Niño", shape: "singlet", clothes: "Pantalón corto" },
  { name: "Entrenadora", shape: "tracksuit", clothes: "Chándal", body: "mujer" },
  { name: "Entrenador", shape: "tracksuit", clothes: "Chándal", body: "hombre" },
];

/** A gymnast, or whoever trains them: no account, no name, and nothing about them leaves the phone. */
export function MakeGymnast({ title, lede }: { title: string; lede: string }) {
  const [all, setAll] = useState<Made>(FIRST_MADE);
  const { leotard } = all;
  const grownUp = leotard.shape === "tracksuit";
  const look = grownUp ? all.coach : all.look;
  const [said, setSaid] = useState("");
  const told = useRef(new Set<Step>());
  const stage = useGymnast(look, leotard);
  const [near, setNear] = useCloseUp(look);
  const { card, make, clear } = useShareCard(stage);
  const here = stage.state === "here";

  const once = useCallback((step: Step) => {
    if (told.current.has(step)) return;
    told.current.add(step);
    tell(step);
  }, []);

  useEffect(() => {
    const kept = readKept();
    if (kept) setAll(kept);
  }, []);

  const change = (next: Partial<Made>, close = false) => {
    const now = { ...all, ...next };
    setAll(now);
    clear();
    setSaid("");
    setNear(close);
    once("empezada");
    keep(now);
  };
  const become = (shape: Leotard["shape"], body?: CoachLook["body"]) =>
    change({
      leotard: { ...leotard, shape },
      ...(body ? { coach: withBody(all.coach, body) } : {}),
      // Nothing was chosen yet: each one begins with something that goes with the clothes.
      ...(shape !== "tracksuit" && [firstLook("leotard"), firstLook("singlet")].includes(all.look) ? { look: firstLook(shape) } : {}),
    });
  const finish = () =>
    make(look, leotard, (made) => {
      setSaid(made ? "" : CARD_FAILED);
      if (!made) return;
      once("empezada");
      once("terminada");
    });
  const forget = () => {
    forgetKept();
    setAll(FIRST_MADE);
    clear();
    setSaid("Borrado de este móvil.");
  };

  return (
    <div style={groupVars(leotard)}>
      {/* On a phone the wall goes on behind her, so its drawing begins there. */}
      <section
        aria-labelledby="crea-title"
        className="club-sunny relative isolate overflow-clip max-lg:[&>.club-cloth]:hidden"
      >
        <Cloth look={leotard} />
        <div className={cn(webWidth, "relative pb-4 pt-24 sm:pt-28 lg:pb-7")}>
          <h1 id="crea-title" className="max-w-[18ch] text-balance text-[clamp(40px,6vw,76px)] font-bold !leading-[0.98]">
            {title}
          </h1>
          <p className="mt-3 max-w-[46ch] text-lg">{lede}</p>
        </div>
      </section>

      <div className={cn(webWidth, "grid gap-7 pb-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-8")}>
        {/* When the menu of the site comes back, she makes room for it. */}
        <div
          className={cn(
            "top-0 z-10 -mx-4 transition-[top] duration-200 motion-reduce:transition-none sm:-mx-7 lg:sticky lg:top-6 lg:mx-0 [body:has(header.fixed)_&]:top-[72px] lg:[body:has(header.fixed)_&]:top-[84px]",
            !card && staysOnTop
          )}
        >
          <GymnastStage
            stage={stage}
            leotard={leotard}
            near={near}
            onNear={setNear}
            className="max-lg:[&>.club-cloth]:[mask-image:linear-gradient(transparent,#000_34%)]"
          />
        </div>

        <div className={cn("grid min-w-0 gap-7", belowHer)}>
          <Part title="¿Quién es?">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PEOPLE.map(({ name, shape, clothes, body }) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`${name}, ${clothes.toLowerCase()}`}
                  aria-pressed={shape === leotard.shape && (!body || body === all.coach.body)}
                  onClick={() => become(shape, body)}
                  className={cn("grid content-start justify-items-center gap-1 rounded-2xl bg-club-fill px-1.5 py-3 text-center leading-tight", chosen)}
                >
                  <Garment look={{ ...leotard, shape }} className="mb-1 w-12" />
                  <span className="text-[15px] font-semibold">{name}</span>
                  <span className="text-sm text-club-soft">{clothes}</span>
                </button>
              ))}
            </div>
          </Part>
          <LookOptions
            stage={stage}
            look={look}
            leotard={leotard}
            onChange={(next) => change("face" in next ? { coach: next } : { look: next }, true)}
          />
          <Part title={grownUp ? "El chándal de tu club" : "El maillot de tu club"}>
            <LeotardPicker look={leotard} onChange={(next) => change({ leotard: next })} />
          </Part>

          <div className="flex flex-wrap gap-2">
            <ClubButton
              tone="soft"
              className="min-h-14"
              disabled={!here}
              onClick={() =>
                change(
                  {
                    ...(grownUp ? { coach: anyCoachLook(all.coach.body) } : { look: anyLook(leotard.shape) }),
                    leotard: { ...leotard, color: any(LEOTARD_COLORS), cut: any(LEOTARD_CUTS) },
                  },
                  true
                )
              }
            >
              Sorpréndeme
            </ClubButton>
            <ClubButton className="min-h-14 flex-1 px-6 text-lg" disabled={!here} onClick={finish}>
              ¡Ya está!
            </ClubButton>
          </div>

          {card ? <ShareCard card={card} onKept={() => once("guardada")} onFailed={setSaid} /> : null}
          <Said>{said}</Said>
          <p className="text-[15px] text-club-soft">
            No te pedimos nombre ni correo. Todo se guarda solo en este móvil.{" "}
            <button type="button" onClick={forget} className="min-h-11 font-semibold underline underline-offset-4">
              Borrar
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
