"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { AppHead, PhoneFrame, PhoneTabbar } from "./devices";

const DETAILS = [
  { label: "Fecha de nacimiento", value: "12 de marzo de 2016" },
  { label: "Grupo", value: "Base 3 GAF · desde septiembre de 2026" },
  { label: "Antes", value: "Iniciación GAF · sept. 2025 – jun. 2026" },
] as const;

export function GymnastCard(): JSX.Element {
  const [archived, setArchived] = useState(false);

  return (
    <PhoneFrame>
      <div
        aria-hidden="true"
        className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-mat-night"
      />
      <AppHead title="Vera S." sub="Ficha · ejemplo con datos ficticios" />
      <ul className="bg-white px-4">
        {DETAILS.map((detail) => (
          <li key={detail.label} className="border-b border-chalk-line py-3.5">
            <b className="block">{detail.label}</b>
            <span className="text-[0.8125rem] text-ramp-500">
              {detail.value}
            </span>
          </li>
        ))}
        <li className="border-b border-chalk-line py-3.5">
          <b className="block">Responsables</b>
          <span className="text-[0.8125rem] text-ramp-500">
            Marta Serrano (madre) · paga las cuotas
            <br />
            Luis Serrano (padre)
          </span>
        </li>
      </ul>
      <div className="bg-white px-4 py-4">
        {archived ? (
          <p
            aria-live="polite"
            className="mb-3 rounded-sm border border-ochre-line bg-ochre-wash px-3 py-2 text-sm text-ochre-ink"
          >
            Ficha archivada. Su historial de grupos se conserva.
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setArchived((current) => !current)}
          className={cn(
            "inline-flex min-h-11 w-full items-center justify-center rounded-md",
            "bg-mat px-[18px] text-[0.9375rem] font-extrabold text-white",
            "hover:bg-mat-deep"
          )}
        >
          {archived ? "Recuperar ficha" : "Archivar ficha"}
        </button>
      </div>
      <PhoneTabbar
        items={["Hoy", "Lista", "Gimnastas", "Más"]}
        active="Gimnastas"
      />
    </PhoneFrame>
  );
}
