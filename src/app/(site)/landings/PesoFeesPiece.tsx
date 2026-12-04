"use client";

import { useMemo, useState } from "react";
import {
  AppHead,
  PhoneFrame,
  PhoneTabbar,
} from "@/app/(site)/mat/story/devices";

const FAMILIES = [
  { name: "Familia Hernández", amount: 850 },
  { name: "Familia García", amount: 850 },
  { name: "Familia López", amount: 1200 },
  { name: "Familia Ramírez", amount: 850 },
] as const;
const MONEY = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function PesoFeesPiece(): JSX.Element {
  const [paid, setPaid] = useState<Set<string>>(
    () => new Set(["Familia García"])
  );
  const pending = useMemo(
    () =>
      FAMILIES.filter((family) => !paid.has(family.name)).reduce(
        (sum, family) => sum + family.amount,
        0
      ),
    [paid]
  );
  const toggle = (name: string) =>
    setPaid((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  return (
    <PhoneFrame className="w-full max-w-[304px]">
      <div
        aria-hidden="true"
        className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-mat-night"
      />
      <AppHead
        title="Cuotas"
        right={
          <span
            aria-live="polite"
            className="text-right text-xs font-bold leading-tight"
          >
            Pendiente
            <span className="block text-sm tabular">
              {MONEY.format(pending)}
            </span>
          </span>
        }
        sub="Diciembre · ejemplo con datos ficticios en pesos"
      />
      <ul className="bg-white">
        {FAMILIES.map((family) => {
          const isPaid = paid.has(family.name);
          return (
            <li
              key={family.name}
              className="border-b border-chalk-line px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{family.name}</span>
                <span className="font-display text-xl font-black tabular text-mat [font-stretch:64%]">
                  {MONEY.format(family.amount)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex min-h-7 items-center rounded-sm px-2 text-xs font-extrabold uppercase ${isPaid ? "bg-mat-wash text-mat" : "bg-ochre-wash text-ochre-ink"}`}
                >
                  {isPaid ? "Pagada" : "Pendiente"}
                </span>
                <button
                  type="button"
                  aria-pressed={isPaid}
                  onClick={() => toggle(family.name)}
                  className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-mat underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
                >
                  {isPaid ? "Deshacer" : "Marcar pagada"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="px-4 py-3 text-xs leading-relaxed text-ramp-500">
        Registras tú los pagos que recibes. Zaltyko no cobra a las familias.
      </p>
      <PhoneTabbar items={["Hoy", "Lista", "Cuotas", "Más"]} active="Cuotas" />
    </PhoneFrame>
  );
}
