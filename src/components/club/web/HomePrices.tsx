"use client";

import Link from "next/link";
import { type ReactNode, useId, useState } from "react";

import { PUBLIC_PRODUCT_PLANS } from "@/lib/plans/catalog";
import { cn } from "@/lib/utils";
import { quoteSpanishVat } from "@/modules/saas-billing/domain/spanish-vat";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { money } from "../gymnasts/facts";
import { FirstClubsOffer, saleNoteBeside } from "./FirstClubsOffer";
import { webWidth } from "./WebFrame";

const [FREE, CLUB] = PUBLIC_PRODUCT_PLANS;
const withVat = (cents: number) => money(quoteSpanishVat(cents).totalCents, "EUR");

/** The two plans. Saying how many gymnasts there are points at one of them. */
export function HomePrices({ saleNote, placesLeft = null }: { saleNote: string | null; placesLeft?: number | null }) {
  const [gymnasts, setGymnasts] = useState(24);
  const id = useId();
  const free = gymnasts <= (FREE!.athleteLimit ?? 0);
  return (
    <section aria-labelledby="home-prices" id="precios" className={cn(webWidth, "scroll-mt-6 py-14 lg:py-24")}>
      <h2 id="home-prices" className="text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]">
        Gratis para empezar
      </h2>
      <FirstClubsOffer left={placesLeft} className="mt-4 max-w-[52ch] text-xl" />
      <div className="mt-6 flex items-end justify-between gap-6">
        <label htmlFor={id} className="pb-1 text-xl">
          ¿Cuántas gimnastas hay en tu club?
        </label>
        <p className="font-club-display text-[clamp(56px,7vw,88px)] font-extrabold tabular-nums leading-none tracking-[-0.04em]">
          {gymnasts}
        </p>
      </div>
      <input
        id={id}
        type="range"
        min={5}
        max={200}
        value={gymnasts}
        onChange={(event) => setGymnasts(Number(event.target.value))}
        className="mt-1 block h-11 w-full cursor-pointer"
      />
      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        <Plan name={FREE!.publicName} yours={free} className="bg-club-fill">
          <div>
            <p className="font-club-display text-[64px] font-extrabold leading-none tracking-[-0.03em]">0 €</p>
            <p className="mt-4 text-lg">Hasta {FREE!.athleteLimit} gimnastas y dos personas en el equipo.</p>
          </div>
          <ClubButton asChild className="min-h-14 w-full text-lg">
            <Link href="/auth/register?role=owner&origen=precios">Crear mi club</Link>
          </ClubButton>
        </Plan>
        <Plan name={CLUB!.publicName} yours={!free} className="bg-[#161a3a] text-white [--club-focus:#fff]">
          <div>
            <p className="font-club-display text-[64px] font-extrabold leading-none tracking-[-0.03em]">
              {withVat(CLUB!.priceEurCents)} <small className="text-xl font-semibold tracking-normal">al mes</small>
            </p>
            <p className="mt-4 text-lg">
              Sin tope de gimnastas y con acceso para las familias. O {withVat(CLUB!.annualPriceEurCents!)} al año. IVA
              incluido en España peninsular y Baleares.
            </p>
            {saleNote ? <p className="mt-3 text-[#c9cbe4]">{saleNoteBeside(placesLeft, saleNote)}</p> : null}
          </div>
          <ClubButton asChild tone="onGroup" className="min-h-14 w-full text-lg">
            <Link href={CLUB!.ctaHref}>{placesLeft ? "Empezar sin tarjeta" : "Probar 30 días sin tarjeta"}</Link>
          </ClubButton>
        </Plan>
      </div>
      <p className="mt-4">
        <Link
          href="/pricing"
          className="inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline"
        >
          Comparar los dos planes
          <ClubIcon name="siguiente" className="-rotate-90" />
        </Link>
      </p>
    </section>
  );
}

function Plan({
  name,
  yours,
  className,
  children,
}: {
  name: string;
  yours: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <article
      className={cn(
        "grid content-between gap-7 rounded-[30px] p-6 transition-[transform,box-shadow] duration-300 motion-reduce:transition-none sm:p-9",
        yours ? "shadow-[0_0_0_4px_var(--group-light),0_0_0_8px_var(--club-ink)]" : "lg:scale-[0.965]",
        className
      )}
    >
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h3 className="text-2xl font-bold">{name}</h3>
        <p
          role="status"
          className={cn("font-semibold", yours && "rounded-full bg-[var(--group-light)] px-4 py-1.5 text-[#161a3a]")}
        >
          {yours ? "Este es el tuyo" : ""}
        </p>
      </div>
      {children}
    </article>
  );
}
