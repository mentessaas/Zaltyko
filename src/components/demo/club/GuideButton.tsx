"use client";

import { useState } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubIcon } from "@/components/club/ClubIcon";

import { DEMO_GUIDES, guideFile, type DemoGuideId } from "./guides";

const Play = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);

/** How this screen is used, in half a minute; `named` is for a video that is not about the screen it is in. Nothing plays until it is asked for, and the steps are also written. */
export function GuideButton({ id, named = false }: { id: DemoGuideId; named?: boolean }) {
  const [open, setOpen] = useState(false);
  const { title, seconds, steps } = DEMO_GUIDES[id];
  return (
    <>
      <button
        type="button"
        data-guide={id}
        onClick={() => setOpen(true)}
        className="mb-4 inline-flex min-h-12 items-center gap-2.5 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2"
      >
        <Play />
        {named ? `Vídeo: ${title}` : `Cómo se usa, en ${seconds} segundos`}
      </button>
      <ClubDialog open={open} label={`Cómo se usa: ${title}`} onClose={() => setOpen(false)} className="w-[min(760px,calc(100%-24px))]">
        <div className="grid gap-5 p-4 sm:grid-cols-[minmax(0,300px)_minmax(0,1fr)] sm:p-6">
          <video
            src={guideFile(id, "mp4")}
            poster={guideFile(id, "jpg")}
            controls
            autoPlay
            playsInline
            aria-label={`Vídeo: ${title}. Lo que se dice está escrito al lado.`}
            className="mx-auto aspect-[9/16] max-h-[62dvh] w-auto rounded-[22px] bg-club-fill sm:max-h-[76dvh]"
          />
          <div>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-bold leading-tight">{title}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill">
                <ClubIcon name="cerrar" />
              </button>
            </div>
            <ol className="mt-4 grid list-decimal gap-2.5 pl-5 text-[17px] leading-snug">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </ClubDialog>
    </>
  );
}
