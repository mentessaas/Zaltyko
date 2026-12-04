import Link from "next/link";
import { Check } from "lucide-react";

import { HERO_LEAD } from "@/lib/launch/essential-public-catalog";
import { tapeButtonClass } from "@/app/(site)/mat/PublicPage";
import { RollCallPhone, FloorCount } from "./story/RollCall";

export default function MatHero() {
  return (
    <section
      aria-labelledby="hero-title"
      data-story-label="HOY"
      data-story-time="17:30"
      className="mat-field relative overflow-hidden pt-16"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 bottom-3 top-[4.75rem] border-[3px] border-white/80 sm:inset-x-6 sm:bottom-6 sm:top-[5.5rem]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-6 left-1/2 top-[5.5rem] hidden w-px bg-white/15 lg:block"
      />
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] relative grid items-center gap-10 py-[clamp(48px,5.6vw,80px)] pb-[clamp(64px,6.6vw,96px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div>
          <h1
            id="hero-title"
            className="font-display text-[clamp(3.1rem,7.4vw,7rem)] font-black uppercase leading-[0.88] tracking-[-0.012em] text-white [font-stretch:64%] [text-wrap:balance]"
          >
            La tarde entera del club,{" "}
            <span className="tape-strip">en un solo sitio.</span>
          </h1>
          <p className="mt-[30px] max-w-[33rem] text-xl leading-relaxed text-white/90">
            {HERO_LEAD} Con cuotas, niveles y familias. El software de tu
            academia de gimnasia artística o rítmica.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/auth/register?role=owner" className={tapeButtonClass}>
              Crear academia gratis
            </Link>
            <span className="font-semibold text-white">
              <Link
                href="/demo?origen=inicio"
                className="inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-[5px]"
              >
                Ver demo
              </Link>{" "}
              sin registrarte
            </span>
          </div>
          <ul className="mt-[22px] flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] font-semibold text-white/85">
            {[
              "Gratis hasta 30 gimnastas",
              "Sin tarjeta",
              "Abierto a cualquier país",
            ].map((item) => (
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
        <div className="flex min-w-0 flex-col items-stretch gap-5 sm:flex-row sm:items-center sm:justify-center sm:gap-[clamp(16px,3vw,40px)] lg:justify-end">
          <div className="min-w-0">
            <FloorCount />
          </div>
          <div className="min-w-0">
            <RollCallPhone />
          </div>
        </div>
      </div>
    </section>
  );
}
