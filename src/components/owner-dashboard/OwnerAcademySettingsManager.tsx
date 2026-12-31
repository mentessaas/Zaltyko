"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubNotice } from "@/components/club/ClubNotice";
import { ClubButton } from "@/components/club/controls";
import { StageHeader } from "@/components/club/EmptyStage";
import { fieldClass } from "@/components/club/schedule/fields";
import { useSend } from "@/components/club/use-send";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { OwnerAcademyLocation, OwnerAcademySettings } from "@/modules/organizations/application/owner-academy-settings";

const SETTINGS_ENDPOINT = "/api/v1/owner/academy-settings";
/** What another site costs, with VAT: `SAAS_LOCATION_PRICE_EUR_CENTS` is the same without it. */
const SITE_PRICE = "20 € al mes";

function Alert({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="font-semibold text-club-due">
      {children}
    </p>
  ) : null;
}

function LogoSettings({ organizationId, name, onSaved }: { organizationId: string; name: string; onSaved: (text: string) => void }) {
  const endpoint = `${SETTINGS_ENDPOINT}/logo`;
  const [logo, setLogo] = useState<{ logoUrl: string | null; available: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setLogo(await clubRequest(`${endpoint}?${new URLSearchParams({ organizationId })}`));
    } catch {
      setFailed(true);
    }
  }, [endpoint, organizationId]);
  useEffect(() => void load(), [load]);

  async function change(init: RequestInit, text: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { logoUrl } = await clubRequest<{ logoUrl: string | null }>(endpoint, init);
      setLogo({ logoUrl, available: true });
      onSaved(text);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
      // The same picture again after a refusal is also a choice.
      if (picker.current) picker.current.value = "";
    }
  }
  function upload(file: File) {
    const body = new FormData();
    body.set("organizationId", organizationId);
    body.set("file", file);
    void change({ method: "POST", body }, "Logo guardado. Ya sale en los diplomas.");
  }
  const remove = () =>
    void change(
      { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId }) },
      "Logo quitado. En los diplomas sale solo el nombre del club."
    );

  return (
    <section aria-labelledby="academy-logo-title" className="grid content-start justify-items-start gap-3">
      <h2 id="academy-logo-title" className="text-2xl font-bold">
        Tu logo
      </h2>
      {failed ? (
        <>
          <Alert>No hemos podido mirar tu logo.</Alert>
          <ClubButton tone="soft" onClick={() => void load()}>
            Volver a intentarlo
          </ClubButton>
        </>
      ) : !logo ? (
        <p role="status" className="text-club-soft">
          Un momento…
        </p>
      ) : !logo.available && !logo.logoUrl ? (
        <p className="text-club-soft">Todavía no se puede poner. Lo estamos preparando.</p>
      ) : (
        <>
          {logo.logoUrl ? (
            // Always on white: a dark logo would be lost at night.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo.logoUrl}
              alt={`Logo de ${name}`}
              className="h-24 max-w-56 rounded-[18px] border border-club-line bg-club-paper object-contain p-3"
            />
          ) : (
            <p className="text-club-soft">Saldrá en los diplomas de nivel de tus gimnastas.</p>
          )}
          <p className="flex flex-wrap items-center gap-2">
            <label
              aria-disabled={busy}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-[14px] bg-club-fill px-5 font-bold focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-club-go hover:bg-club-fill-2 aria-disabled:opacity-55"
            >
              {busy ? "Guardando…" : logo.logoUrl ? "Cambiar el logo" : "Subir el logo"}
              <input
                ref={picker}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                aria-describedby="academy-logo-help"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) upload(file);
                }}
                className="sr-only"
              />
            </label>
            {logo.logoUrl ? (
              <ClubButton tone="ghost" className="font-medium text-club-soft" disabled={busy} onClick={remove}>
                Quitar
              </ClubButton>
            ) : null}
          </p>
          <p id="academy-logo-help" className="text-club-soft">
            Una imagen PNG, JPG o WebP de menos de 1 MB.
          </p>
        </>
      )}
      <Alert>{error}</Alert>
    </section>
  );
}

function headingOf(sites: readonly OwnerAcademyLocation[]): string {
  if (sites.length === 1) return `Tu club entrena en ${sites[0]!.name}`;
  return `Tu club entrena en ${sites.length} sedes`;
}

/**
 * Where the club trains, its logo and, below, the automatic fees (`children`). The names of the club are changed in Club, and
 * the country, the currency and the time are the ones of the day it was created.
 */
export function OwnerAcademySettingsManager({
  organizationId,
  clubHref = null,
  children,
}: {
  organizationId: string;
  clubHref?: string | null;
  children?: ReactNode;
}) {
  const [settings, setSettings] = useState<OwnerAcademySettings | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<"add" | OwnerAcademyLocation | null>(null);
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [said, setSaid] = useState("");
  const { busy, again, held, error, setError, send } = useSend();

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const read = await clubRequest<OwnerAcademySettings>(`${SETTINGS_ENDPOINT}?${new URLSearchParams({ organizationId })}`);
      setSettings(read);
      setTimezone((current) => current || read.timezoneOptions[0] || "");
    } catch (cause) {
      setLoadError(errorText(cause));
    }
  }, [organizationId]);
  useEffect(() => void load(), [load]);

  const saved = (text: string) => {
    setOpen(null);
    setSaid(text);
    void load();
  };
  const ask = (what: "add" | OwnerAcademyLocation) => {
    setSaid("");
    setError("");
    setOpen(what);
  };
  const close = () => {
    if (!held) setOpen(null);
  };

  if (!settings) {
    return (
      <>
        <StageHeader of="club" title="Ajustes del club" />
        {loadError ? (
          <div className="mt-5 grid justify-items-start gap-3">
            <Alert>{loadError}</Alert>
            <ClubButton tone="soft" onClick={() => void load()}>
              Volver a intentarlo
            </ClubButton>
          </div>
        ) : (
          <p role="status" className="mt-5 text-club-soft">
            Un momento…
          </p>
        )}
      </>
    );
  }

  const { organization, locationCapacity: capacity, timezoneOptions } = settings;
  const active = settings.locations.filter(({ isActive }) => isActive);
  const closed = settings.locations.filter(({ isActive }) => !isActive);
  /** With only one, the heading has already said it. */
  const listed = settings.locations.length > 1;
  const zones = new Set(active.map((site) => site.timezone));
  const planHref = `/owner/subscription?${new URLSearchParams({ organizationId })}`;

  function add(event: FormEvent) {
    event.preventDefault();
    const site = name.trim();
    void send<{ id: string }>(
      { url: `${SETTINGS_ENDPOINT}/locations`, body: { organizationId, name: site, timezone }, name: "settings-site" },
      () => {
        setName("");
        saved(`${site} ya es una sede del club. Sus grupos se crean en Club.`);
      },
      () => load()
    );
  }
  const shut = (site: OwnerAcademyLocation) =>
    void send<{ deactivated: boolean }>(
      { url: `${SETTINGS_ENDPOINT}/locations`, method: "DELETE", body: { organizationId, locationId: site.id }, name: "settings-site" },
      () => saved(`${site.name} está cerrada.`),
      () => load()
    );

  return (
    <>
      <ClubNotice onClose={() => setSaid("")}>{said}</ClubNotice>
      <StageHeader of="club" title={active.length ? headingOf(active) : "Ajustes del club"}>
        {capacity.canAddLocation ? (
          <>
            <p className="mt-2 max-w-[42ch] text-lg leading-snug">¿Entrenas también en otro sitio? Cada sede lleva sus grupos y su horario.</p>
            <ClubButton className="mt-4" onClick={() => ask("add")}>
              Añadir otra sede
            </ClubButton>
          </>
        ) : (
          <>
            <p className="mt-2 max-w-[42ch] text-lg leading-snug">
              {capacity.blockedReason === "read_only"
                ? "Tu club pasa de lo que incluye su plan. Hay que arreglarlo antes de añadir otra sede."
                : "Tu plan es para una sede. Con Club puedes tener más."}
            </p>
            <ClubButton asChild className="mt-4">
              <Link href={planHref}>Ver el plan</Link>
            </ClubButton>
          </>
        )}
      </StageHeader>
      {loadError ? (
        <div className="mt-5">
          <Alert>{loadError}</Alert>
        </div>
      ) : null}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="academy-locations-title">
          <h2 id="academy-locations-title" className="mb-1 text-2xl font-bold">
            {listed ? "Tus sedes" : "Tu club"}
          </h2>
          <ul className={listed ? undefined : "hidden"}>
            {active.map((site) => (
              <li key={site.id} className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-1 border-t border-club-line py-2.5 first:border-0">
                <p className="min-w-0 flex-1">
                  <b className="block break-words text-[17px] font-semibold leading-snug">{site.name}</b>
                  {/* Only when it tells one from another. */}
                  {zones.size > 1 ? <span className="block text-club-soft">Con la hora de {cityOf(site.timezone)}</span> : null}
                </p>
                {active.length > 1 ? (
                  <ClubButton
                    tone="ghost"
                    className="font-medium text-club-soft"
                    aria-label={`Cerrar la sede ${site.name}`}
                    onClick={() => ask(site)}
                  >
                    Cerrar
                  </ClubButton>
                ) : null}
              </li>
            ))}
            {closed.map((site) => (
              <li key={site.id} className="flex min-h-[60px] items-center border-t border-club-line py-2.5 text-club-soft first:border-0">
                <p className="min-w-0 break-words">
                  <b className="font-semibold">{site.name}</b>, cerrada
                </p>
              </li>
            ))}
          </ul>
          {settings.locationsTruncated ? <p className="mt-3 text-club-soft">Salen las {settings.locations.length} primeras.</p> : null}
          <p className={listed ? "mt-3 text-club-soft" : "text-club-soft"}>
            El país ({organization.countryLabel}) y la moneda ({currencyName(organization.defaultCurrency)}) son los de cuando se creó el club. Aquí no se
            cambian.
          </p>
          {clubHref ? (
            <ClubButton asChild tone="ghost" className="mt-1 px-0">
              <Link href={clubHref} className="underline">
                Cambiar el nombre del club
              </Link>
            </ClubButton>
          ) : null}
        </section>
        <LogoSettings organizationId={organizationId} name={organization.name} onSaved={setSaid} />
      </div>
      {children}

      <ClubDialog open={open === "add"} onClose={close} label="Añadir otra sede" className="m-auto max-h-[calc(100dvh-24px)]">
        <form onSubmit={add} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
          <h2 className="text-[28px] font-bold">Otra sede</h2>
          <label className="grid gap-1.5 font-semibold">
            Cómo se llama
            <input
              autoFocus
              required
              minLength={2}
              maxLength={120}
              autoComplete="off"
              disabled={held}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={fieldClass}
            />
          </label>
          {timezoneOptions.length > 1 ? (
            <label className="grid gap-1.5 font-semibold">
              Qué hora es allí
              <select value={timezone} disabled={held} onChange={(event) => setTimezone(event.target.value)} className={fieldClass}>
                {timezoneOptions.map((zone) => (
                  <option key={zone} value={zone}>
                    La de {cityOf(zone)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p>
            La primera sede va incluida en Club. Cada una más cuesta <b className="font-semibold">{SITE_PRICE}</b>, con IVA.
          </p>
          <Alert>{error}</Alert>
          <p className="flex flex-wrap gap-2">
            <ClubButton type="submit" disabled={busy}>
              {busy ? "Guardando…" : again ? "Volver a intentarlo" : "Añadir la sede"}
            </ClubButton>
            <ClubButton tone="ghost" disabled={held} onClick={close}>
              Cancelar
            </ClubButton>
          </p>
        </form>
      </ClubDialog>
      <ClubDialog
        open={open !== null && open !== "add"}
        onClose={close}
        label="Cerrar una sede"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {open && open !== "add" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
            <h2 className="break-words text-[28px] font-bold">¿Cerrar {open.name}?</h2>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>Lo que se apuntó allí se guarda.</li>
              <li>Deja de contar para el precio de Club.</li>
              <li>Desde aquí no se puede volver a abrir.</li>
            </ul>
            <Alert>{error}</Alert>
            <p className="flex flex-wrap gap-2">
              <ClubButton tone="danger" disabled={busy} onClick={() => shut(open)}>
                {busy ? "Cerrando…" : again ? "Volver a intentarlo" : "Sí, cerrarla"}
              </ClubButton>
              <ClubButton tone="ghost" disabled={held} onClick={close}>
                Cancelar
              </ClubButton>
            </p>
          </div>
        ) : null}
      </ClubDialog>
    </>
  );
}

/** "Atlantic/Canary" → "Canary": the server only gives the names of the zones; the ones of Spain and Mexico in Spanish. */
const CITIES: Record<string, string> = {
  "Atlantic/Canary": "Canarias",
  "Africa/Ceuta": "Ceuta",
  "Europe/Madrid": "Madrid",
  "America/Mexico_City": "Ciudad de México",
  "America/Cancun": "Cancún",
  "America/Mazatlan": "Mazatlán",
  "America/Merida": "Mérida",
  "America/New_York": "Nueva York",
  "America/Los_Angeles": "Los Ángeles",
  "America/Ciudad_Juarez": "Ciudad Juárez",
  "America/Bogota": "Bogotá",
};
const cityOf = (zone: string) => CITIES[zone] ?? zone.split("/").pop()!.replaceAll("_", " ");
const currencyName = (code: string) => new Intl.DisplayNames("es", { type: "currency" }).of(code) ?? code;
