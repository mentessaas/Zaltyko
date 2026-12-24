"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import { drawCard } from "@/lib/gymnast-avatar/card";
import type { GymnastLook } from "@/lib/gymnast-avatar/look";

import { ClubButton } from "../controls";
import type { Stage } from "./useGymnast";

const ADDRESS = "zaltyko.com/crea-tu-gimnasta";
type Card = { file: File; source: string };

/** The picture to share: made here, and only somebody's tap takes it out of the phone. */
export function useShareCard(stage: Stage) {
  const [card, setCard] = useState<Card | null>(null);
  const { picture } = stage;
  useEffect(() => () => void (card && URL.revokeObjectURL(card.source)), [card]);
  const make = useCallback(
    (look: GymnastLook, leotard: Leotard, done: (made: boolean) => void) =>
      picture(look, leotard, 1060, { pose: "celebra" }, (source) => {
        drawCard(source, leotard, ADDRESS)
          .then((blob) => {
            setCard({ file: new File([blob], "mi-gimnasta.png", { type: "image/png" }), source: URL.createObjectURL(blob) });
            done(true);
          })
          .catch(() => done(false));
      }),
    [picture]
  );
  return { card, make, clear: useCallback(() => setCard(null), []) };
}

export const CARD_FAILED = "No hemos podido hacer la imagen. Inténtalo otra vez.";

export function ShareCard({ card, onKept, onFailed }: { card: Card; onKept?: () => void; onFailed: (why: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "center" });
  }, [card]);
  const canShare = Boolean(typeof navigator !== "undefined" && navigator.canShare?.({ files: [card.file] }));
  const share = async () => {
    try {
      await navigator.share({ files: [card.file], text: `Esta es mi gimnasta. Haz la tuya en https://${ADDRESS}` });
      onKept?.();
    } catch (error) {
      // Closing the sheet of the phone is a change of mind, not a failure.
      if ((error as Error).name !== "AbortError") onFailed("Tu móvil no ha podido compartirla. Guárdala y mándala desde tus fotos.");
    }
  };

  return (
    <div ref={box} tabIndex={-1} role="group" aria-label="Tu gimnasta, lista para compartir" className="grid gap-4 rounded-[28px] bg-club-fill p-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:items-center sm:p-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.source} alt="Tarjeta con tu gimnasta celebrando" width={1080} height={1350} className="block h-auto w-full rounded-[18px]" />
      <div className="grid gap-3">
        <h2 className="text-2xl font-bold">Lista para enseñarla</h2>
        <p>Mándala al grupo de tu club. No lleva tu nombre.</p>
        {canShare ? (
          <ClubButton className="min-h-14 text-lg" onClick={share}>
            Compartir
          </ClubButton>
        ) : null}
        <ClubButton asChild tone={canShare ? "onGroup" : "go"} className="min-h-14">
          <a href={card.source} download="mi-gimnasta.png" onClick={onKept}>
            Guardar la imagen
          </a>
        </ClubButton>
        <p className="text-[15px] text-club-soft">Si tienes menos de 14 años, compártela con tu madre o tu padre.</p>
      </div>
    </div>
  );
}
