"use client";

import { useEffect, useState } from "react";

type CheckStatus = "checking" | "operational" | "configured" | "attention" | "unavailable";

type HealthPayload = {
  status?: "ok" | "degraded";
  checks?: {
    database?: { status?: "ok" | "failed" };
    cronAuth?: { status?: "ok" | "missing" };
  };
  timestamp?: string;
};

type ServiceCard = {
  name: string;
  description: string;
  status: CheckStatus;
};

const statusLabel: Record<CheckStatus, string> = {
  checking: "Comprobando…",
  operational: "Funciona",
  configured: "Preparados",
  attention: "Requiere atención",
  unavailable: "No disponible",
};

const statusClasses: Record<CheckStatus, string> = {
  checking: "text-club-soft",
  operational: "text-[#08754a]",
  configured: "text-[#08754a]",
  attention: "text-club-due",
  unavailable: "text-club-due",
};

function getCards(status: CheckStatus, payload: HealthPayload | null): ServiceCard[] {
  const databaseStatus = payload?.checks?.database?.status;
  const cronStatus = payload?.checks?.cronAuth?.status;

  return [
    {
      name: "La web",
      description: "Si Zaltyko contesta",
      status,
    },
    {
      name: "Los datos",
      description: "Si se pueden leer los de tu club",
      status:
        status === "checking"
          ? "checking"
          : databaseStatus === "ok"
            ? "operational"
            : "unavailable",
    },
    {
      name: "Los avisos automáticos",
      description: "Si están preparados para salir solos",
      status:
        status === "checking"
          ? "checking"
          : cronStatus === "ok"
            ? "configured"
            : "attention",
    },
  ];
}

export default function StatusLivePanel() {
  const [status, setStatus] = useState<CheckStatus>("checking");
  const [payload, setPayload] = useState<HealthPayload | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | { data?: HealthPayload }
          | null;
        const health = body?.data ?? null;
        setPayload(health);
        setStatus(response.ok && health?.status === "ok" ? "operational" : "attention");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus("unavailable");
          setPayload(null);
        }
      });

    return () => controller.abort();
  }, []);

  const cards = getCards(status, payload);
  const checkedAt = payload?.timestamp
    ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(payload.timestamp)
      )
    : null;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3" role="region" aria-label="Estado de los servicios">
        {cards.map((card) => (
          <div key={card.name} className="rounded-[18px] bg-club-fill p-4 text-left">
            <p className="font-club-display text-xl font-bold leading-tight">{card.name}</p>
            <p className="mt-1 text-club-soft">{card.description}</p>
            <p className={`mt-3 font-semibold ${statusClasses[card.status]}`} aria-live="polite">
              {statusLabel[card.status]}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-club-soft" aria-live="polite">
        {checkedAt ? `Última comprobación: ${checkedAt}` : "Comprobación en curso…"}
      </p>
    </div>
  );
}
