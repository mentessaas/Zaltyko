import Link from "next/link";
import { Check } from "lucide-react";
import { tapeButtonClass } from "@/app/(site)/mat/PublicPage";
import { LandingStory } from "@/components/club/web/story/LandingStory";
import { webWidth } from "@/components/club/web/WebFrame";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "./landing-copy";

/** Over the piece that each page lets try, once its story is told. */
const PIECE_TITLES: Record<LandingCopy["slug"], string> = {
  "gimnasia-artistica": "Busca cualquier elemento",
  "gimnasia-ritmica": "Marca lo que le sale",
  espana: "¿Cuánto pagarías?",
  mexico: "Prueba a marcar un pago",
  "pasar-de-excel": "Así entra tu hoja",
};

export function LandingHero({
  copy,
  piece,
}: {
  copy: LandingCopy;
  piece: React.ReactNode;
}): JSX.Element {
  if (isNewUiEnabled()) {
    return (
      <>
        <LandingStory
          slug={copy.slug}
          title={copy.web?.title ?? `${copy.titleLead} ${copy.titleTape}`}
          lead={copy.web?.lead ?? copy.lead}
          ticks={copy.ticks}
        />
        <section
          aria-labelledby="landing-piece"
          className={cn(webWidth, "grid items-center gap-x-16 gap-y-9 py-14 lg:grid-cols-2 lg:py-24")}
        >
          <div>
            <h2 id="landing-piece" className="text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]">
              {PIECE_TITLES[copy.slug]}
            </h2>
            <p className="mt-4 max-w-[48ch] text-xl leading-snug text-club-soft">{copy.lead}</p>
          </div>
          <div className="flex min-w-0 justify-center lg:justify-end">{piece}</div>
        </section>
      </>
    );
  }
  return (
    <section
      aria-labelledby="landing-title"
      className="mat-field relative overflow-hidden pt-16"
    >
      <p
        aria-hidden="true"
        className="ghost-time ghost-time-night right-[-1.5vw] bottom-[-0.12em] text-[clamp(8rem,24vw,22rem)]"
      >
        {copy.ghost}
      </p>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 bottom-3 top-[4.75rem] border-[3px] border-white/80 sm:inset-x-6 sm:bottom-6 sm:top-[5.5rem]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-6 left-1/2 top-[5.5rem] hidden w-px bg-white/15 lg:block"
      />
      <div className="relative z-[1] mx-auto grid max-w-[1280px] items-center gap-10 px-[clamp(20px,4vw,56px)] py-[clamp(48px,5.6vw,80px)] pb-[clamp(64px,6.6vw,96px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0">
          <h1
            id="landing-title"
            className="font-display text-[clamp(3.1rem,7.4vw,7rem)] font-black uppercase leading-[0.88] tracking-[-0.012em] text-white [font-stretch:64%] [text-wrap:balance]"
          >
            {copy.titleLead}{" "}
            <span className="tape-strip">{copy.titleTape}</span>
          </h1>
          <p className="mt-[30px] max-w-[33rem] text-xl leading-relaxed text-white/90">
            {copy.lead}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href={`/auth/register?role=owner&origen=${copy.slug}`}
              className={tapeButtonClass}
            >
              Crear academia gratis
            </Link>
            <span className="font-semibold text-white">
              <Link
                href={`/demo?origen=${copy.slug}`}
                className="inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-[5px]"
              >
                Ver demo
              </Link>{" "}
              sin registrarte
            </span>
          </div>
          <ul className="mt-[22px] flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] font-semibold text-white/85">
            {copy.ticks.map((item) => (
              <li
                key={item}
                className="inline-flex min-h-11 items-center gap-2"
              >
                <Check
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-mat-lane"
                  strokeWidth={2.5}
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex min-w-0 items-center justify-center lg:justify-end">
          {piece}
        </div>
      </div>
    </section>
  );
}
