"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { money } from "@/components/club/gymnasts/facts";
import { PRODUCT_PLAN_BY_CODE } from "@/lib/plans/catalog";
import { formatEuroCentsExact } from "@/modules/saas-billing/domain/spanish-vat";
import { quotePlan } from "./plan-quote";
import { AppHead, TabletFrame } from "./devices";

/** `club`: the price written as in the redesigned pages, «29 € al mes». */
type PlanCalculatorProps = { interval: "month" | "year"; club?: boolean };

export function PlanCalculator({ interval, club = false }: PlanCalculatorProps): JSX.Element {
  const [gymnasts, setGymnasts] = useState(45);
  const [team, setTeam] = useState(3);
  const [sites, setSites] = useState(1);
  const quote = quotePlan({ gymnasts, team, sites, interval });
  const free = PRODUCT_PLAN_BY_CODE.free;
  const price = (cents: number) =>
    club ? money(cents, "EUR") : formatEuroCentsExact(cents);

  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead
        compact
        title="Tu club"
        sub="Cálculo orientativo con los precios públicos"
      />
      <div className="flex flex-col gap-5 bg-white px-[22px] py-5">
        <RangeControl
          id="calculator-gymnasts"
          label="Gimnastas"
          value={gymnasts}
          min={0}
          max={200}
          onChange={setGymnasts}
        />
        <RangeControl
          id="calculator-team"
          label="Personas en el equipo"
          value={team}
          min={1}
          max={15}
          onChange={setTeam}
        />
        <RangeControl
          id="calculator-sites"
          label="Sedes"
          value={sites}
          min={1}
          max={5}
          onChange={setSites}
        />
        <div
          aria-live="polite"
          className="border-t-[3px] border-mat-night pt-4"
        >
          {quote.plan === "free" ? (
            <>
              <p className="floor-label text-mat">Te basta Gratis</p>
              <p className="mt-2 font-display text-[4rem] font-black leading-[0.9] tabular text-mat-deep [font-stretch:64%]">
                0 €
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ramp-600">
                Hasta {free.athleteLimit} gimnastas, dirección y{" "}
                {free.teamMemberLimit! - 1} persona del equipo, una sede.
              </p>
            </>
          ) : (
            <>
              <p className="floor-label text-mat">Te toca Club</p>
              <p className="mt-2 font-display text-[clamp(2.5rem,10vw,4rem)] font-black leading-[0.9] tabular text-mat-deep [font-stretch:64%]">
                {price(quote.totalCents)}
                <small className="ml-1 text-[0.3em] font-bold text-ramp-600">
                  {club ? "al " : "/"}
                  {interval === "month" ? "mes" : "año"}
                </small>
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ramp-600">
                {quote.reasons.map((reason) => (
                  <li key={reason} className="flex gap-2">
                    <Check
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0 text-mat"
                    />
                    <span>{reason}</span>
                  </li>
                ))}
                {quote.extraSites > 0 ? (
                  <li className="border-t border-chalk-line pt-2">
                    Club {price(quote.clubCents)} +{" "}
                    {quote.extraSites}{" "}
                    {quote.extraSites === 1 ? "sede" : "sedes"} más{" "}
                    {price(quote.extraSitesCents)}
                  </li>
                ) : null}
              </ul>
            </>
          )}
          <p className="mt-4 text-[0.8125rem] text-ramp-600">
            Precios con IVA incluido para Península y Baleares. Prueba Club
            durante 30 días, sin tarjeta.
          </p>
        </div>
      </div>
    </TabletFrame>
  );
}

function RangeControl({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}): JSX.Element {
  return (
    <div>
      <label
        htmlFor={id}
        className="flex items-baseline justify-between gap-3 font-bold"
      >
        <span>{label}</span>
        <span className="font-display text-[1.75rem] font-black leading-none tabular text-mat [font-stretch:64%]">
          {value}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-valuetext={`${value} ${label.toLocaleLowerCase("es-ES")}`}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="h-11 w-full accent-mat"
      />
    </div>
  );
}
