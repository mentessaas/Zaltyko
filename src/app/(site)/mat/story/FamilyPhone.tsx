"use client";

import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import { achievedCount } from "./story-state";
import type { FamilyTab } from "./story-state";
import { AppHead, PhoneFrame } from "./devices";

const TABS: readonly { id: FamilyTab; label: string }[] = [
  { id: "horario", label: "Horario" },
  { id: "avisos", label: "Avisos" },
  { id: "niveles", label: "Niveles" },
  { id: "cuotas", label: "Cuotas" },
];

export function FamilyPhone(): JSX.Element {
  const { state, dispatch } = useStory();
  const fee = state.fees.find(({ id }) => id === "serrano")!;
  const count = achievedCount(state);
  const levels = state.levelPassedOn !== null;
  const screens: Record<FamilyTab, Array<[string, string]>> = {
    horario: [
      ["Base 3 GAF", "Lunes y miércoles, 17:30 – 19:00 · Pista 1"],
      [
        "Próximas sesiones (14 días)",
        "Miércoles 9, lunes 14 y miércoles 16 de diciembre",
      ],
    ],
    avisos: [
      [
        "El viernes 12 no hay clase",
        "Sesión cancelada: competición en el pabellón",
      ],
      ["Maillot del club el sábado", "Mensaje de tu academia"],
    ],
    niveles: levels
      ? [
          ["Nivel 2 · Superado", "Ver diploma de «Nivel 2»"],
          ["Nivel 3 · Nivel actual", "0/4 obligatorios"],
        ]
      : [
          [
            "Nivel 2 · Nivel actual",
            `${count}/4 obligatorios${count === 4 ? " · Listo para pasar de nivel." : ""}`,
          ],
        ],
    cuotas: [
      [`Diciembre · ${fee.amountEur} €`, fee.paid ? "Pagada" : "Pendiente"],
      ["Noviembre · 45 €", "Pagada"],
      ["", "El pago se gestiona directamente con tu academia."],
    ],
  };
  return (
    <PhoneFrame tone="white">
      <div
        aria-hidden="true"
        className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-white/20"
      />
      <AppHead title="Vera S." sub="Familia Serrano · Club Demo Cinta Azul" />
      <div
        role="group"
        aria-label="Secciones de familia"
        className="grid grid-cols-4 border-b border-chalk-line bg-white"
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={state.familyTab === id}
            onClick={() => dispatch({ type: "set_family_tab", tab: id })}
            className={cn(
              "min-h-12 border-0 border-b-[3px] border-transparent bg-white px-1 text-[0.8125rem] font-bold text-ramp-600",
              state.familyTab === id && "border-b-mat text-mat"
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <ul aria-live="polite" className="min-h-[236px] bg-white px-4 pb-4 pt-1">
        {screens[state.familyTab].map(([title, detail], index) => (
          <li
            key={`${title}-${index}`}
            className="border-b border-chalk-line py-[15px]"
          >
            <b className="block leading-tight">{title}</b>
            <span className="text-[0.8125rem] text-ramp-500">{detail}</span>
          </li>
        ))}
      </ul>
    </PhoneFrame>
  );
}
