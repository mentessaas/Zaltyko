"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import {
  isOperationalCurrency,
  useOwnerBootstrap,
  type BootstrapRequest,
} from "@/components/owner-dashboard/use-owner-bootstrap";
import type { OwnerSetupContractualConsent } from "@/components/owner-dashboard/OwnerSetupForm";
import {
  ADMINISTRATIVE_MARKET_REGISTRY,
  isFullAdministrativeMarket,
  OPERATIONAL_CURRENCIES,
  OPERATIONAL_CURRENCY_LABELS,
  resolveAdministrativeMarket,
  type OperationalCurrency,
} from "@/modules/organizations/domain/administrative-market-capabilities";
import { COMPLEMENTARY_ACTIVITY_LABELS } from "@/modules/organizations/domain/academy-offerings";
import { COUNTRY_OPTIONS } from "@/modules/organizations/domain/country-catalog";
import { countryFromClock } from "@/modules/organizations/domain/country-from-clock";
import { currencyOfCountry } from "@/modules/organizations/domain/currencies";

import { ClubButton } from "../controls";
import { fieldClass, toggled } from "../schedule/fields";
import { SetupFrame } from "./SetupFrame";

const SPORTS = [
  { id: "artistic", name: "Artística" },
  { id: "rhythmic", name: "Rítmica" },
] as const;
const MORE = Object.entries(COMPLEMENTARY_ACTIVITY_LABELS).map(([id, name]) => ({ id, name }));
const FULL = Object.values(ADMINISTRATIVE_MARKET_REGISTRY);
const OTHERS = COUNTRY_OPTIONS.filter(({ code }) => !isFullAdministrativeMarket(code));
const chip =
  "min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg disabled:opacity-55";

interface ClubStepProps {
  /** Null when the terms could not be checked: nothing is created without them. */
  consent: OwnerSetupContractualConsent | null;
  ownerUserId: string;
}

/** A name and what they train. The rest has an answer already and can be changed. */
export function ClubStep({ consent, ownerUserId }: ClubStepProps) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [trains, setTrains] = useState<string[]>([]);
  const [country, setCountry] = useState("ES");
  const [currency, setCurrency] = useState<OperationalCurrency | "">("");
  const [timezone, setTimezone] = useState<string>(ADMINISTRATIVE_MARKET_REGISTRY.ES.defaultTimezone ?? "");
  const [site, setSite] = useState("Sede principal");
  const [accepted, setAccepted] = useState(false);
  /** Her own answer, or the one of an earlier try, is never written over. */
  const answered = useRef(false);
  const { pending, error, setError, activeRetryRequest, restorePending, persistenceNotice, retry, create } =
    useOwnerBootstrap({
      ownerUserId,
      onReset: (kept) => {
        if (!kept) return;
        answered.current = true;
        setName(kept.organizationName);
        setTrains([kept.primaryDiscipline, ...kept.additionalDisciplines, ...kept.complementaryActivities]);
        setCountry(kept.countryCode);
        setCurrency(kept.defaultCurrency ?? "");
        setTimezone(kept.timezone ?? resolveAdministrativeMarket(kept.countryCode)?.defaultTimezone ?? "");
        setSite(kept.locationName);
        setAccepted(Boolean(kept.contractualAcceptance));
      },
      onCreated: (organizationId) =>
        router.replace(`/owner/setup?${new URLSearchParams({ organizationId, paso: "lista" })}`),
    });
  // Whoever is not in Spain begins with her country chosen, by the clock of her phone.
  useEffect(() => {
    if (restorePending || answered.current) return;
    answered.current = true;
    const here = countryFromClock(Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (!here) return;
    setCountry(here.code);
    setTimezone(here.timezone);
    setCurrency(currencyOfCountry(here.code) ?? "");
  }, [restorePending]);
  const market = resolveAdministrativeMarket(country);
  const locked = pending || restorePending || activeRetryRequest !== null;
  const general = market?.tier === "general";
  const asksMore = general || (market?.timezones.length ?? 0) > 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || restorePending) return;
    if (activeRetryRequest) return retry();
    if (!consent) return setError("No hemos podido comprobar las condiciones. Recarga la página.");
    // The first one she touched is what the club trains first.
    const sports = trains.filter((item) => SPORTS.some((sport) => sport.id === item));
    if (!sports.length) return setError("Elige si en tu club se entrena artística, rítmica o las dos.");
    if (!market) return setError("Elige el país.");
    const zone = timezone || market.defaultTimezone;
    if (!zone || !market.timezones.includes(zone)) return setError("Elige la zona horaria.");
    const money = market.defaultCurrency ?? (currency || null);
    if (!money || !market.currencies.includes(money)) return setError("Elige la moneda de las cuotas.");
    if (consent.requiresAcceptance && !accepted) return setError("Acepta las condiciones para seguir.");
    const body: BootstrapRequest = {
      organizationName: name.trim(),
      locationName: site.trim(),
      primaryDiscipline: sports[0]!,
      additionalDisciplines: sports.slice(1),
      complementaryActivities: trains.filter((item) => MORE.some((other) => other.id === item)),
      countryCode: country,
      // As the older form: only what is not already the answer of the country.
      ...(country === "MX" || general
        ? { defaultCurrency: money, timezone: zone }
        : zone === market.defaultTimezone
          ? {}
          : { timezone: zone }),
      ...(consent.requiresAcceptance
        ? { contractualAcceptance: { accepted: true as const, policyVersion: consent.policyVersion } }
        : {}),
    };
    await create(body);
  }

  const choices = (items: ReadonlyArray<{ id: string; name: string }>) =>
    items.map((item) => (
      <button
        key={item.id}
        type="button"
        disabled={locked}
        aria-pressed={trains.includes(item.id)}
        onClick={() => {
          setError(null);
          setTrains((all) => toggled(all, item.id));
        }}
        className={chip}
      >
        {item.name}
      </button>
    ));

  return (
    <SetupFrame step={0} title="Tu club, en marcha esta tarde">
      <p className="mb-6 text-lg leading-snug text-club-soft">Tres pasos y pasas la primera lista.</p>
      <form onSubmit={submit} aria-busy={pending} className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <label className="grid gap-1.5 font-semibold">
          Cómo se llama tu club
          <input
            required
            minLength={2}
            maxLength={120}
            autoComplete="organization"
            placeholder="Club Gimnasia Ronda"
            disabled={locked}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={fieldClass}
          />
        </label>
        <div className="grid gap-1.5">
          <span id={`${id}-trains`} className="font-semibold">
            Qué entrenan en tu club
          </span>
          <div role="group" aria-labelledby={`${id}-trains`} className="flex flex-wrap gap-1.5">
            {choices(SPORTS)}
          </div>
          <details open={trains.some((item) => MORE.some((other) => other.id === item)) || undefined}>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
              También hacemos otras cosas
            </summary>
            <div role="group" aria-label="Otras actividades" className="flex flex-wrap gap-1.5 pt-1">
              {choices(MORE)}
            </div>
          </details>
        </div>
        <details open={country !== "ES" || undefined} className="group rounded-[18px] bg-club-fill px-4">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span>
              En {market?.label ?? "otro país"}
              {site.trim() ? `, en «${site.trim()}»` : ""}
            </span>
            <span className="font-semibold underline underline-offset-4 group-open:hidden">Cambiar</span>
          </summary>
          <div className="grid gap-4 pb-5 [&_input]:bg-club-bg [&_select]:bg-club-bg">
            <label className="grid gap-1.5 font-semibold">
              País
              <select
                disabled={locked}
                value={country}
                onChange={(event) => {
                  setError(null);
                  setCountry(event.target.value);
                  setCurrency(currencyOfCountry(event.target.value) ?? "");
                  setTimezone(resolveAdministrativeMarket(event.target.value)?.defaultTimezone ?? "");
                }}
                className={fieldClass}
              >
                {FULL.map(({ countryCode, label }) => (
                  <option key={countryCode} value={countryCode}>
                    {label}
                  </option>
                ))}
                <optgroup label="Otros países">
                  {OTHERS.map(({ code, name: label }) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="grid gap-1.5 font-semibold">
              Dónde entrenan
              <input
                required
                minLength={2}
                maxLength={120}
                disabled={locked}
                value={site}
                onChange={(event) => setSite(event.target.value)}
                className={fieldClass}
              />
            </label>
            {asksMore ? (
              <label className="grid gap-1.5 font-semibold">
                Zona horaria
                <select
                  disabled={locked}
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  className={fieldClass}
                >
                  {timezone ? null : <option value="">Elige una</option>}
                  {market?.timezones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.split("/").slice(1).join(", ").replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {general ? (
              <label className="grid gap-1.5 font-semibold">
                Moneda de las cuotas
                <select
                  disabled={locked}
                  value={currency}
                  onChange={(event) => setCurrency(isOperationalCurrency(event.target.value) ? event.target.value : "")}
                  className={fieldClass}
                >
                  <option value="">Elige una</option>
                  {OPERATIONAL_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {OPERATIONAL_CURRENCY_LABELS[code]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {country === "MX" ? (
              <p>
                En México puedes llevar gimnastas, clases y cuotas. Todavía no se puede contratar el plan de pago, y
                Zaltyko no emite comprobantes fiscales ni tiene funciones de la federación mexicana.
              </p>
            ) : general ? (
              <p>
                Puedes llevar gimnastas, clases y cuotas. Contratar el plan de pago y las funciones propias de tu país
                todavía no están disponibles.
              </p>
            ) : null}
          </div>
        </details>
        {consent?.requiresAcceptance ? (
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={accepted}
              disabled={locked}
              onChange={(event) => {
                setError(null);
                setAccepted(event.target.checked);
              }}
              className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
            />
            <span>
              Acepto los{" "}
              <a href="/terminos" target="_blank" rel="noreferrer" className="font-semibold underline">
                términos y condiciones
              </a>{" "}
              y el{" "}
              <a href="/contrato-datos" target="_blank" rel="noreferrer" className="font-semibold underline">
                contrato de datos
              </a>
              , y he leído la{" "}
              <a href="/politica-privacidad" target="_blank" rel="noreferrer" className="font-semibold underline">
                política de privacidad
              </a>
              .
            </span>
          </label>
        ) : null}
        {error || !consent ? (
          <p role="alert" className="font-semibold text-club-due">
            {error ?? "No hemos podido comprobar las condiciones. Recarga la página para seguir."}
          </p>
        ) : null}
        {persistenceNotice ? <p role="status">{persistenceNotice}</p> : null}
        <ClubButton type="submit" disabled={pending || restorePending || !consent} className="justify-self-start">
          {pending ? "Creando tu club…" : activeRetryRequest ? "Probar otra vez" : "Seguir"}
        </ClubButton>
      </form>
    </SetupFrame>
  );
}
