"use client";

import { useEffect, useState } from "react";
import { AppHead, TabletFrame } from "@/app/(site)/mat/story/devices";

const SITES = {
  ES: [
    {
      id: "malaga",
      name: "Málaga",
      zone: "Europe/Madrid",
      zoneLabel: "Península",
    },
    {
      id: "laspalmas",
      name: "Las Palmas",
      zone: "Atlantic/Canary",
      zoneLabel: "Canarias",
    },
  ],
  MX: [
    {
      id: "tijuana",
      name: "Tijuana",
      zone: "America/Tijuana",
      zoneLabel: "Pacífico",
    },
    {
      id: "hermosillo",
      name: "Hermosillo",
      zone: "America/Hermosillo",
      zoneLabel: "Sonora",
    },
    {
      id: "cdmx",
      name: "Ciudad de México",
      zone: "America/Mexico_City",
      zoneLabel: "Centro",
    },
    {
      id: "cancun",
      name: "Cancún",
      zone: "America/Cancun",
      zoneLabel: "Sureste",
    },
  ],
} as const;

export function TimezonePiece({
  country,
}: {
  country: "ES" | "MX";
}): JSX.Element {
  const sites = SITES[country];
  const [selectedId, setSelectedId] = useState<string>(sites[0].id);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const selected = sites.find((site) => site.id === selectedId) ?? sites[0];
  return (
    <TabletFrame className="w-full max-w-[520px]">
      <AppHead title="Sedes" sub="Ejemplo con datos ficticios" />
      <ul className="bg-white">
        {sites.map((site) => {
          const time = now
            ? new Intl.DateTimeFormat("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: site.zone,
              }).format(now)
            : "--:--";
          return (
            <li key={site.id} className="border-b border-chalk-line">
              <button
                type="button"
                aria-pressed={selectedId === site.id}
                onClick={() => setSelectedId(site.id)}
                className="flex min-h-[72px] w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-mat-wash focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
              >
                <span>
                  <span className="block font-bold">{site.name}</span>
                  <small className="mt-1 block text-ramp-500">
                    {site.zoneLabel} · {site.zone}
                  </small>
                </span>
                <time
                  suppressHydrationWarning
                  className="font-display text-3xl font-black tabular text-mat [font-stretch:64%]"
                >
                  {time}
                </time>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="bg-chalk px-5 py-4">
        <h3 className="font-display text-2xl font-black uppercase [font-stretch:64%]">
          Hoy en {selected.name}
        </h3>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <li className="font-bold">17:30 · Escuela</li>
          <li className="font-bold">19:00 · Competición</li>
        </ul>
        <small className="mt-2 block text-ramp-500">
          hora local de la sede
        </small>
      </div>
    </TabletFrame>
  );
}
