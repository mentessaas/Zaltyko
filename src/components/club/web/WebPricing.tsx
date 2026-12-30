"use client";

import Link from "next/link";
import { useState } from "react";

import { PlanCalculator } from "@/app/(site)/mat/story/PlanCalculator";
import { PricingPageTracker } from "@/components/growth/PricingPageTracker";
import { TrackedPlanLink } from "@/components/growth/TrackedPlanLink";
import type { CommercialPlanSlug } from "@/lib/growth/contracts";
import { PUBLIC_PRODUCT_PLANS } from "@/lib/plans/catalog";
import { cn } from "@/lib/utils";
import { SAAS_LOCATION_ANNOUNCED_EUR_CENTS } from "@/modules/saas-billing/domain/saas-pricing";
import { quoteSpanishVat } from "@/modules/saas-billing/domain/spanish-vat";

import { Segmented } from "../controls";
import { money } from "../gymnasts/facts";
import { FirstClubsOffer, saleNoteBeside } from "./FirstClubsOffer";
import { pageLook } from "./looks";
import { webWidth } from "./WebFrame";
import { WebHero } from "./WebPieces";

const withVat = (cents: number) => money(quoteSpanishVat(cents).totalCents, "EUR");
type Interval = "month" | "year";
const LIMITS = [
  { label: "Gimnastas", of: (plan: (typeof PUBLIC_PRODUCT_PLANS)[number]) => plan.athleteLimit },
  { label: "Personas en el equipo", of: (plan: (typeof PUBLIC_PRODUCT_PLANS)[number]) => plan.teamMemberLimit },
];

const isLater = (feature: string) => feature.endsWith("cuando se active");
/** Pasting a list or an Excel is part of opening any club, so it is said in both plans. */
const included = (plan: (typeof PUBLIC_PRODUCT_PLANS)[number]) => [
  ...plan.features.filter((feature) => !isLater(feature)),
  ...(plan.code === "free" ? ["Tu lista pegada o tu Excel, para empezar"] : []),
];

/** Two plans, the same words as in the previous page and the same prices. */
export function WebPricing({ saleNote, placesLeft = null }: { saleNote: string | null; placesLeft?: number | null }) {
  const [interval, setInterval] = useState<Interval>("month");
  return (
    <div id="planes">
      <PricingPageTracker />
      <WebHero
        id="pricing-title"
        look={pageLook("pricing-title")}
        title="Empieza gratis. Paga cuando el club crezca."
        lede={placesLeft ? <FirstClubsOffer left={placesLeft} className="text-xl" /> : "Prueba Club 30 días sin tarjeta."}
        straight
      >
        {saleNote ? <p className="font-semibold">{saleNoteBeside(placesLeft, saleNote)}</p> : null}
      </WebHero>

      <section aria-label="Planes" className={cn(webWidth, "py-7 lg:py-20")}>
        <Segmented<Interval>
          label="Cada cuánto se paga"
          options={[
            { value: "month", label: "Al mes" },
            { value: "year", label: "Al año" },
          ]}
          value={interval}
          onChange={setInterval}
        />
        <ul className="mt-5 grid gap-3 lg:grid-cols-2">
          {PUBLIC_PRODUCT_PLANS.map((plan) => {
            const club = plan.code === "club";
            const yearly = interval === "year" && Boolean(plan.annualPriceEurCents);
            return (
              <li
                key={plan.code}
                className={cn(
                  "flex flex-col rounded-[30px] p-6 sm:p-9",
                  club ? "bg-[#161a3a] text-white [--club-focus:#fff]" : "bg-club-fill"
                )}
              >
                <h2 className="text-2xl font-bold">{plan.publicName}</h2>
                <p
                  aria-live="polite"
                  className="mt-2 font-club-display text-[64px] font-extrabold leading-none tracking-[-0.03em]"
                >
                  {plan.priceEurCents === 0 ? "0 €" : withVat(yearly ? plan.annualPriceEurCents! : plan.priceEurCents)}
                  {club ? (
                    <small className="ml-2 text-xl font-semibold tracking-normal">{yearly ? "al año" : "al mes"}</small>
                  ) : null}
                </p>
                <p className={cn("mt-3", club ? "text-[#c9cbe4]" : "text-club-soft")}>
                  {!club
                    ? "Para siempre, sin tarjeta."
                    : yearly
                      ? `Ahorras ${money(
                          quoteSpanishVat(plan.priceEurCents).totalCents * 12 -
                            quoteSpanishVat(plan.annualPriceEurCents!).totalCents,
                          "EUR"
                        )} frente a pagar mes a mes. IVA incluido.`
                      : "Sin permanencia. IVA incluido."}
                </p>
                <dl className="mt-6">
                  {LIMITS.map(({ label, of }) => (
                    <div
                      key={label}
                      className={cn(
                        "flex min-h-12 items-center justify-between gap-3 border-t",
                        club ? "border-[#ffffff26]" : "border-club-line"
                      )}
                    >
                      <dt>{label}</dt>
                      <dd className="font-bold">{of(plan) === null ? "Sin tope" : `Hasta ${of(plan)}`}</dd>
                    </div>
                  ))}
                </dl>
                <ul className={cn("grid gap-2 border-t pb-8 pt-5", club ? "border-[#ffffff26]" : "border-club-line")}>
                  {included(plan).map((feature) => (
                    <li key={feature} className="flex gap-2.5">
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="mt-0.5 h-5 w-5 shrink-0 fill-none stroke-current"
                        strokeWidth={2.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                      {feature}
                    </li>
                  ))}
                  {plan.features.filter(isLater).map((feature) => (
                    <li key={feature} className={cn("pt-2", club ? "text-[#c9cbe4]" : "text-club-soft")}>
                      <b className="block font-semibold">Más adelante</b>
                      {feature}
                    </li>
                  ))}
                </ul>
                <TrackedPlanLink
                  href={plan.ctaHref}
                  planCode={(club ? "starter" : plan.code) as CommercialPlanSlug}
                  className={cn(
                    "mt-auto inline-flex min-h-14 w-full items-center justify-center rounded-[14px] px-6 text-lg font-bold",
                    club ? "bg-club-paper text-club-paper-ink" : "bg-club-go text-club-go-ink"
                  )}
                >
                  {!club ? "Crear mi club gratis" : placesLeft ? "Empezar sin tarjeta" : "Probar 30 días sin tarjeta"}
                </TrackedPlanLink>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 max-w-[56ch] text-lg">
          {placesLeft ? "Cuando no queden plazas, Club se prueba 30 días. " : null}
          Al acabar {placesLeft ? "el tiempo gratis" : "los 30 días"} no se cobra nada solo: vuelves a Gratis y tus datos siguen ahí. Si tienes más de 30
          gimnastas, lo ves todo, pero no puedes cambiar nada hasta que archives las que sobran.
        </p>
        <p className="mt-4 max-w-[56ch] text-club-soft">
          Precios finales, con IVA, para Península y Baleares. La primera sede va incluida; cada sede más cuesta{" "}
          {money(SAAS_LOCATION_ANNOUNCED_EUR_CENTS.month, "EUR")} al mes o {money(SAAS_LOCATION_ANNOUNCED_EUR_CENTS.year, "EUR")} al año.
          México todavía no publica precio.
        </p>
      </section>

      <section
        aria-labelledby="calculator-title"
        className={cn(webWidth, "grid items-start gap-x-16 gap-y-7 pb-14 lg:grid-cols-2 lg:pb-24")}
      >
        <div>
          <h2 id="calculator-title" className="text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]">
            ¿Cuánto pagarías?
          </h2>
          <p className="mt-4 max-w-[40ch] text-xl leading-snug text-club-soft">
            Mueve los números de tu club y te decimos qué plan te toca.
          </p>
          <p className="mt-6">
            <Link
              href="/demo?origen=precios"
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Ver antes la demo
            </Link>
          </p>
        </div>
        <PlanCalculator interval={interval} club />
      </section>
    </div>
  );
}
