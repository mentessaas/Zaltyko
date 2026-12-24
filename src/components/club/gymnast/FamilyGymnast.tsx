"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { FIRST_LOOK, type GymnastLook } from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { groupVars } from "../Leotard";
import { belowHer, GymnastStage } from "./GymnastStage";
import { readKept } from "./kept";
import { anyLook, LookOptions } from "./LookOptions";
import { CARD_FAILED, ShareCard, useShareCard } from "./ShareCard";
import { useCloseUp, useGymnast } from "./useGymnast";

interface FamilyGymnastProps {
  athleteId: string;
  /** Her first name. */
  name: string;
  /** The one of her group: it is not chosen here. */
  leotard: Leotard;
  saved: GymnastLook | null;
  shownToClub: boolean;
}

/** A girl makes the gymnast of her profile, in the account of her family. */
export function FamilyGymnast({ athleteId, name, leotard, saved, shownToClub }: FamilyGymnastProps) {
  const router = useRouter();
  const [look, setLook] = useState<GymnastLook>(saved ?? FIRST_LOOK);
  const [show, setShow] = useState(shownToClub);
  const [doing, setDoing] = useState<"save" | "remove" | null>(null);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState("");
  const stage = useGymnast(look, leotard);
  const [near, setNear] = useCloseUp(look);
  const { card, make, clear } = useShareCard(stage);
  const profile = `/familia/gimnastas/${athleteId}`;

  // The one she made on the public page with this phone is a good beginning.
  useEffect(() => {
    const kept = saved ? null : readKept();
    if (kept) setLook(kept.look);
  }, [saved]);

  const change = (next: GymnastLook) => {
    setLook(next);
    setNear(true);
    setSaid("");
    clear();
  };
  const send = async (what: "save" | "remove") => {
    setDoing(what);
    setSaid("");
    try {
      await clubRequest(`/api/v1/family/gymnasts/${athleteId}/avatar`, {
        ...(what === "save"
          ? { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ look, showToClub: show }) }
          : { method: "DELETE" }),
      });
      router.push(profile);
      router.refresh();
    } catch (error) {
      setSaid(errorText(error));
      setDoing(null);
    }
  };

  return (
    <div style={groupVars(leotard)} className="grid gap-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10">
      <div className={cn("top-0 z-10 -mx-4 lg:sticky lg:top-6 lg:mx-0", !card && "sticky")}>
        <GymnastStage stage={stage} leotard={leotard} near={near} onNear={setNear} className="rounded-t-[28px]" />
      </div>

      <div className={cn("grid min-w-0 gap-7", belowHer)}>
        <LookOptions stage={stage} look={look} leotard={leotard} onChange={change} />
        <p>El maillot es el de su grupo. Si cambia de grupo, cambia solo.</p>

        <div className="flex items-start gap-3.5 rounded-[22px] bg-club-fill p-4">
          <input
            id="show-to-club"
            type="checkbox"
            checked={show}
            onChange={(event) => setShow(event.target.checked)}
            aria-describedby="show-to-club-why"
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          <div>
            <label htmlFor="show-to-club" className="block cursor-pointer text-lg font-semibold">
              Que la vea también su club
            </label>
            <p id="show-to-club-why" className="text-club-soft">
              Saldrá en su ficha, para su entrenadora y la dirección. Puedes quitarlo cuando quieras.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <ClubButton className="min-h-14 flex-1 px-6 text-lg" disabled={doing !== null} onClick={() => send("save")}>
            {doing === "save" ? "Guardando…" : "Guardarla"}
          </ClubButton>
          <ClubButton tone="soft" className="min-h-14" onClick={() => change(anyLook())}>
            Sorpréndeme
          </ClubButton>
        </div>
        <p role="status" className="font-semibold empty:sr-only">
          {said}
        </p>

        {card ? (
          <ShareCard card={card} onFailed={setSaid} />
        ) : (
          <ClubButton
            tone="soft"
            className="min-h-14 justify-self-start"
            disabled={stage.state !== "here"}
            onClick={() => make(look, leotard, (made) => setSaid(made ? "" : CARD_FAILED))}
          >
            Hacer una imagen para compartir
          </ClubButton>
        )}

        <div className="text-[15px] text-club-soft">
          <p>
            En la cuenta de tu familia guardamos el peinado, el color de pelo, la piel, las gafas y el lazo de la gimnasta
            de {name}. Nada más, y ninguna foto.
          </p>
          {saved ? (
            sure ? (
              <p role="group" aria-label="Borrarla" className="mt-3 flex flex-wrap items-center gap-2 text-base text-club-ink">
                <span className="mr-2 font-semibold">¿La borramos?</span>
                <ClubButton tone="soft" disabled={doing !== null} onClick={() => send("remove")}>
                  {doing === "remove" ? "Borrando…" : "Sí, borrarla"}
                </ClubButton>
                <ClubButton tone="soft" autoFocus onClick={() => setSure(false)}>
                  No
                </ClubButton>
              </p>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="min-h-11 font-semibold underline underline-offset-4">
                Borrarla
              </button>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
