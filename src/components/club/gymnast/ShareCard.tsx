"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import { drawCard } from "@/lib/gymnast-avatar/card";

import { ClubButton } from "../controls";
import { type AnyLook, type Stage, whoWears } from "./useGymnast";

const ADDRESS = "zaltyko.com/crea-tu-gimnasta";
type Card = { file: File; source: string; grownUp: boolean };

/** The picture to share: made here, and only somebody's tap takes it out of the phone. */
export function useShareCard(stage: Stage) {
  const [card, setCard] = useState<Card | null>(null);
  const { picture } = stage;
  useEffect(() => () => void (card && URL.revokeObjectURL(card.source)), [card]);
  const make = useCallback(
    (look: AnyLook, leotard: Leotard, done: (made: boolean) => void) =>
      picture(look, leotard, 1060, { pose: "celebra" }, (source) => {
        drawCard(source, leotard, ADDRESS)
          .then((blob) => {
            setCard({ file: new File([blob], "mi-gimnasta.png", { type: "image/png" }), source: URL.createObjectURL(blob), grownUp: whoWears(leotard) === "adult" });
            done(true);
          })
          .catch(() => done(false));
      }, true),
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
      await navigator.share({ files: [card.file], text: `${card.grownUp ? "Hoy entreno yo" : "Mi gimnasta en 3D"}. Crea tu gimnasta en https://${ADDRESS}` });
      onKept?.();
    } catch (error) {
      // Closing the sheet of the phone is a change of mind, not a failure.
      if ((error as Error).name !== "AbortError") onFailed("Tu móvil no ha podido compartirla. Guárdala y mándala desde tus fotos.");
    }
  };

  return (
    <div ref={box} tabIndex={-1} role="group" aria-label="La imagen, lista para compartir" className="grid gap-4 rounded-[28px] bg-club-fill p-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:items-center sm:p-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.source} alt={card.grownUp ? "Tarjeta con tu avatar celebrando" : "Tarjeta con tu gimnasta celebrando"} width={1080} height={1350} className="block h-auto w-full rounded-[18px]" />
      <div className="grid gap-3">
        <h2 className="text-2xl font-bold">Tu imagen está lista</h2>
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
        {/* In the account of whoever coaches nobody is a child. On the public page, anybody can be. */}
        {card.grownUp && !onKept ? null : (
          <p className="text-[15px] text-club-soft">Si tienes menos de 14 años, compártela con tu madre o tu padre.</p>
        )}
      </div>
    </div>
  );
}
