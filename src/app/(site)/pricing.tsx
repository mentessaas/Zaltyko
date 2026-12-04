"use client";

import { useState } from "react";
import Link from "next/link";
import { PricingPageTracker } from "@/components/growth/PricingPageTracker";
import { TrackedPlanLink } from "@/components/growth/TrackedPlanLink";
import type { CommercialPlanSlug } from "@/lib/growth/contracts";
import { PUBLIC_PRODUCT_PLANS, formatPlanAmount } from "@/lib/plans/catalog";
import {
  formatEuroCentsExact,
  quoteSpanishVat,
  SPANISH_VAT_GENERAL_RATE_PERCENT,
} from "@/modules/saas-billing/domain/spanish-vat";
import { cn } from "@/lib/utils";
import { SAAS_LOCATION_PRICE_EUR_CENTS } from "@/modules/saas-billing/domain/saas-pricing";
import { PlanCalculator } from "./mat/story/PlanCalculator";

const plans = PUBLIC_PRODUCT_PLANS.map((plan) => ({
  ...plan,
  planCode: (plan.code === "club"
    ? "starter"
    : plan.code) as CommercialPlanSlug,
}));

const euroExact = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const LIMIT_ROWS: {
  label: string;
  get: (plan: (typeof plans)[number]) => string;
}[] = [
  {
    label: "Gimnastas",
    get: (plan) =>
      plan.athleteLimit === null ? "Ilimitadas" : `Hasta ${plan.athleteLimit}`,
  },
  {
    label: "Grupos",
    get: (plan) =>
      plan.groupLimit === null ? "Ilimitados" : String(plan.groupLimit),
  },
  {
    label: "Clases activas",
    get: (plan) =>
      plan.classLimit === null ? "Ilimitadas" : String(plan.classLimit),
  },
  { label: "Sedes incluidas", get: () => "1" },
  {
    label: "Personas en el equipo",
    get: (plan) =>
      plan.teamMemberLimit === null
        ? "Sin límite"
        : `Hasta ${plan.teamMemberLimit}`,
  },
];

const PROMISES = [
  {
    title: "Aislamiento por academia",
    text: "Controles de acceso por rol y separación de datos entre academias.",
  },
  {
    title: "Puesta en marcha guiada",
    text: "Un recorrido paso a paso para configurar la operación principal.",
  },
  {
    title: "Solo gimnasia",
    text: "Terminología y flujos de gimnasia artística y rítmica.",
  },
];

const PLAN_QUESTION: Record<string, string> = {
  free: "¿Empiezas a ordenar el club?",
  club: "¿El club ya va en serio?",
};

export default function PricingSection({
  paidCheckoutOpen = false,
}: {
  paidCheckoutOpen?: boolean;
} = {}): JSX.Element {
  const [interval, setBilling] = useState<"month" | "year">("month");

  return (
    <div id="planes">
      <PricingPageTracker />

      <section
        aria-labelledby="pricing-title"
        className="mat-field relative overflow-hidden"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-3 bottom-0 top-3 border-x-[3px] border-t-[3px] border-white/80 sm:inset-x-6 sm:top-6"
        />
        <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] pb-14 pt-16 sm:pb-16 sm:pt-20">
          <h1
            id="pricing-title"
            className="font-display max-w-4xl text-[clamp(2.75rem,7vw,5.5rem)] font-black uppercase leading-[0.9] text-white"
          >
            Dos planes. <span className="tape-strip">Elige por dónde vas.</span>
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-white/85">
            Empieza gratis y configura tu academia. Prueba Club durante 30 días,
            sin tarjeta.{" "}
            {paidCheckoutOpen
              ? "Después puedes elegir Club con pago mensual o anual."
              : "La contratación de pago todavía no está disponible."}{" "}
            La prueba no genera cargos automáticos. Precios finales con IVA (
            {SPANISH_VAT_GENERAL_RATE_PERCENT} %) para Península y Baleares; el
            importe mostrado ya incluye el IVA. México todavía no publica
            precio.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
            <fieldset aria-label="Periodicidad de precios">
              <legend className="sr-only">Periodicidad de precios</legend>
              <div className="relative inline-grid grid-cols-2 rounded-md bg-mat-night/40 p-1">
                <span
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute bottom-1 top-1 rounded-sm bg-white transition-transform duration-200 ease-out motion-reduce:transition-none",
                    interval === "year" && "translate-x-full"
                  )}
                  style={{ left: "4px", width: "calc(50% - 4px)" }}
                />
                {(
                  [
                    ["month", "Mensual"],
                    ["year", "Anual"],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className={cn(
                      "relative z-10 flex min-h-11 cursor-pointer items-center",
                      "justify-center rounded-sm px-3 py-2 text-center leading-tight",
                      "sm:whitespace-nowrap sm:px-4 has-[:focus-visible]:ring-2",
                      "has-[:focus-visible]:ring-white"
                    )}
                  >
                    <input
                      type="radio"
                      name="billing-interval"
                      value={value}
                      checked={interval === value}
                      onChange={() => setBilling(value)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        "text-sm font-bold transition-colors motion-reduce:transition-none",
                        interval === value ? "text-mat-deep" : "text-white"
                      )}
                    >
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-white/85">
              ¿Prefieres verlo antes de elegir?
              <Link
                href="/demo?origen=precios"
                className={cn(
                  "inline-flex min-h-11 items-center rounded-md font-bold text-white",
                  "underline decoration-2 underline-offset-4 hover:decoration-white/70",
                  "focus-visible:ring-white focus-visible:ring-offset-mat"
                )}
              >
                Ver demo
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Planes" className="chalk-field">
        <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(56px,6vw,88px)]">
          <ul className="grid gap-7 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
            {plans.map((plan) => {
              const yearly = interval === "year" && plan.annualPriceEurCents;
              const highlighted = plan.code === "club";
              return (
                <li
                  key={plan.code}
                  className={cn(
                    "flex min-w-0 flex-col border-t-[3px] border-mat-night pt-6",
                    highlighted &&
                      cn(
                        "mat-field rounded-lg border-0 px-[30px] pb-[30px] pt-7 text-white",
                        "shadow-[inset_0_0_0_3px_rgba(255,255,255,0.85),0_40px_60px_-40px_rgba(11,20,48,0.7)]"
                      )
                  )}
                >
                  <h2
                    className={cn(
                      "floor-label text-[0.8125rem] leading-[1.1rem]",
                      highlighted ? "text-mat-lane" : "text-ramp-600"
                    )}
                  >
                    {plan.publicName}
                  </h2>
                  <p className="mt-2 font-display text-[1.875rem] font-black uppercase leading-[0.95] [font-stretch:64%]">
                    {PLAN_QUESTION[plan.code]}
                  </p>
                  <div className="mt-4">
                    <p
                      aria-live="polite"
                      className={cn(
                        "font-display text-[clamp(4rem,6.4vw,6rem)] font-black leading-[0.9] tabular [font-stretch:64%]",
                        highlighted ? "text-white" : "text-mat-deep"
                      )}
                    >
                      {plan.priceEurCents === 0
                        ? "0 €"
                        : formatEuroCentsExact(
                            quoteSpanishVat(
                              yearly
                                ? plan.annualPriceEurCents!
                                : plan.priceEurCents
                            ).totalCents
                          )}
                      {plan.priceEurCents !== 0 ? (
                        <small
                          className={cn(
                            "ml-1 text-[0.2em] font-bold",
                            highlighted ? "text-mat-lane" : "text-ramp-600"
                          )}
                        >
                          /{yearly ? "año" : "mes"}
                        </small>
                      ) : null}
                    </p>
                    {plan.priceEurCents === 0 ? (
                      <p className="mt-2 text-sm text-ramp-600">
                        {plan.description}
                      </p>
                    ) : (
                      <>
                        <p
                          className={cn(
                            "tabular mt-1.5 text-xs",
                            highlighted ? "text-white/80" : "text-ramp-600"
                          )}
                        >
                          IVA ({SPANISH_VAT_GENERAL_RATE_PERCENT} %) incluido ·
                          base antes de IVA:{" "}
                          {formatPlanAmount(
                            yearly
                              ? plan.annualPriceEurCents!
                              : plan.priceEurCents
                          )}
                        </p>
                        {yearly ? (
                          <p className="mt-2 text-sm text-white/85">
                            {euroExact.format(
                              quoteSpanishVat(plan.annualPriceEurCents!)
                                .totalCents / 1200
                            )}
                            /mes equivalente · ahorras{" "}
                            {formatEuroCentsExact(
                              quoteSpanishVat(plan.priceEurCents).totalCents * 2
                            )}
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>

                  <dl
                    className={cn(
                      "mt-6 border-t-[3px]",
                      highlighted ? "border-white" : "border-mat-night"
                    )}
                  >
                    {LIMIT_ROWS.map((row) => (
                      <div
                        key={row.label}
                        className={cn(
                          "flex min-w-0 items-baseline justify-between gap-3 border-b py-2.5 text-sm",
                          highlighted ? "border-white/20" : "border-chalk-line"
                        )}
                      >
                        <dt
                          className={
                            highlighted ? "text-white/80" : "text-ramp-600"
                          }
                        >
                          {row.label}
                        </dt>
                        <dd className="tabular font-bold">{row.get(plan)}</dd>
                      </div>
                    ))}
                  </dl>

                  <ul
                    className={cn(
                      "mt-5 space-y-2.5 text-sm leading-relaxed",
                      highlighted ? "text-white/90" : "text-ramp-600"
                    )}
                  >
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2.5">
                        <span
                          aria-hidden
                          className={cn(
                            "mt-2 h-1.5 w-3 shrink-0",
                            highlighted ? "bg-white" : "bg-mat"
                          )}
                        />
                        <span className="min-w-0">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <TrackedPlanLink
                    href={plan.ctaHref}
                    planCode={plan.planCode}
                    className={cn(
                      "mt-6 inline-flex min-h-12 w-full items-center justify-center",
                      "whitespace-nowrap rounded-md px-5 text-sm font-extrabold",
                      "transition-colors motion-reduce:transition-none",
                      highlighted
                        ? "bg-white text-mat-deep hover:bg-chalk focus-visible:ring-white focus-visible:ring-offset-mat"
                        : "border-2 border-mat-night text-mat-night hover:bg-mat-night hover:text-white"
                    )}
                  >
                    {plan.cta}
                  </TrackedPlanLink>
                </li>
              );
            })}
          </ul>

          <p className="mt-5 text-sm text-ramp-600">
            {!paidCheckoutOpen
              ? "Prueba Club durante 30 días sin tarjeta. Después, 29 €/mes o 290 €/año, IVA incluido."
              : interval === "year"
                ? "Importe anual cobrado de una vez. Elige esta modalidad al contratar desde Facturación."
                : "Sin permanencia. Puedes cambiar a pago anual desde Facturación."}
          </p>
        </div>
      </section>

      <section
        aria-labelledby="calculator-title"
        className="border-y border-chalk-line bg-white"
      >
        <div
          className={cn(
            "mx-auto grid min-w-0 max-w-[1280px] items-start",
            "gap-[clamp(32px,6vw,96px)] px-[clamp(20px,4vw,56px)]",
            "py-[clamp(56px,6vw,88px)] lg:grid-cols-2"
          )}
        >
          <div className="min-w-0">
            <h2
              id="calculator-title"
              className={cn(
                "font-display text-[clamp(2.25rem,4.6vw,4.25rem)]",
                "font-black uppercase leading-[0.88] text-mat-night",
                "[font-stretch:64%] [text-wrap:balance]"
              )}
            >
              ¿Cuánto{" "}
              <span className="tape-strip tape-strip-blue">pagarías?</span>
            </h2>
            <p className="mt-6 max-w-[32rem] text-[1.125rem] leading-relaxed text-ramp-600">
              Mueve los números de tu club. Te decimos qué plan te toca y cuánto
              cuesta, con IVA incluido.
            </p>
          </div>
          <div className="min-w-0">
            <PlanCalculator interval={interval} />
          </div>
        </div>
      </section>

      <section className="chalk-field">
        <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(56px,6vw,88px)]">
          <div className="rounded-lg border border-chalk-line bg-white p-6 sm:p-8">
            <h2 className="font-display text-2xl font-extrabold uppercase text-mat-night">
              Sedes adicionales
            </h2>
            <p className="mt-2 text-ramp-600">
              La primera sede está incluida en Club. Cada sede adicional cuesta{" "}
              {formatEuroCentsExact(
                quoteSpanishVat(SAAS_LOCATION_PRICE_EUR_CENTS.month).totalCents
              )}
              /mes o{" "}
              {formatEuroCentsExact(
                quoteSpanishVat(SAAS_LOCATION_PRICE_EUR_CENTS.year).totalCents
              )}
              /año, IVA incluido. La cantidad se ajusta al número de sedes
              activas.
            </p>
            <p className="mt-2 text-sm text-ramp-600">
              Los 10 primeros clubes de Málaga pueden usar el código de fundador
              en Club mensual: 24,90 €/mes durante 12 meses.
            </p>
          </div>

          <div className="mt-16 grid gap-10 border-t-[3px] border-mat-night pt-8 md:grid-cols-3">
            {PROMISES.map((promise) => (
              <div key={promise.title} className="min-w-0">
                <h2 className="font-display text-2xl font-extrabold uppercase text-mat-night">
                  {promise.title}
                </h2>
                <p className="mt-2 leading-relaxed text-ramp-600">
                  {promise.text}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-16 flex min-w-0 flex-col gap-6 rounded-lg bg-mat-night p-8 text-white sm:p-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-3xl font-black uppercase">
                ¿Necesitas ayuda para migrar datos?
              </h2>
              <p className="mt-2 max-w-2xl text-white/80">
                Empieza por tu cuenta: importa tus gimnastas desde Excel o CSV
                con vista previa. Si necesitas traer otros datos (cuotas, pagos
                o histórico), te orientamos por email.
              </p>
            </div>
            <Link
              href="/contact?type=migracion"
              className={cn(
                "inline-flex min-h-12 shrink-0 items-center justify-center",
                "rounded-md bg-white px-6 text-sm font-extrabold text-mat-night",
                "focus-visible:ring-white focus-visible:ring-offset-mat-night"
              )}
            >
              Consultar una migración
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
