"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";
import { FIRST_LOOK, type GymnastLook } from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";

import { ClubButton, LeotardPicker } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { webWidth } from "../web/WebFrame";
import { belowHer, GymnastStage } from "./GymnastStage";
import { FIRST_LEOTARD, forgetKept, keep, readKept } from "./kept";
import { anyLook, LookOptions, Part } from "./LookOptions";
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

/** A girl makes her gymnast: no account, no name, and nothing about her leaves the phone. */
export function MakeGymnast({ title, lede }: { title: string; lede: string }) {
  const [look, setLook] = useState<GymnastLook>(FIRST_LOOK);
  const [leotard, setLeotard] = useState(FIRST_LEOTARD);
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
    if (!kept) return;
    setLook(kept.look);
    setLeotard(kept.leotard);
  }, []);

  const change = (next: { look?: GymnastLook; leotard?: Leotard }, close = false) => {
    const now = { look: next.look ?? look, leotard: next.leotard ?? leotard };
    setLook(now.look);
    setLeotard(now.leotard);
    clear();
    setSaid("");
    setNear(close);
    once("empezada");
    keep(now.look, now.leotard);
  };
  const finish = () =>
    make(look, leotard, (made) => {
      setSaid(made ? "" : CARD_FAILED);
      if (!made) return;
      once("empezada");
      once("terminada");
    });
  const forget = () => {
    forgetKept();
    setLook(FIRST_LOOK);
    setLeotard(FIRST_LEOTARD);
    clear();
    setSaid("Borrada de este móvil.");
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
            !card && "sticky"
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
          <LookOptions stage={stage} look={look} leotard={leotard} onChange={(next) => change({ look: next }, true)} />
          <Part title="El maillot de tu club">
            <LeotardPicker look={leotard} onChange={(next) => change({ leotard: next })} />
          </Part>

          <div className="flex flex-wrap gap-2">
            <ClubButton
              tone="soft"
              className="min-h-14"
              disabled={!here}
              onClick={() =>
                change({ look: anyLook(), leotard: { ...leotard, color: any(LEOTARD_COLORS), cut: any(LEOTARD_CUTS) } }, true)
              }
            >
              Sorpréndeme
            </ClubButton>
            <ClubButton className="min-h-14 flex-1 px-6 text-lg" disabled={!here} onClick={finish}>
              ¡Ya está!
            </ClubButton>
          </div>

          {card ? <ShareCard card={card} onKept={() => once("guardada")} onFailed={setSaid} /> : null}
          <p role="status" className="empty:sr-only">
            {said}
          </p>
          <p className="text-[15px] text-club-soft">
            No te pedimos nombre ni correo. Tu gimnasta se guarda solo en este móvil.{" "}
            <button type="button" onClick={forget} className="min-h-11 font-semibold underline underline-offset-4">
              Borrarla
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
