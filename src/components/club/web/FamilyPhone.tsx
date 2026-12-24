"use client";

import { type ReactNode, useState } from "react";

import { Segmented } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { LevelPiece, MINI } from "./pieces";

type Tab = "hoy" | "asistencia" | "nivel" | "cuotas";
const rows = (items: readonly (readonly [string, string])[]) => (
  <ul>
    {items.map(([what, how]) => (
      <li
        key={what}
        className="flex min-h-[52px] items-center justify-between gap-3 border-t border-club-line first:border-0"
      >
        <span className="font-semibold">{what}</span>
        <span className="text-club-soft">{how}</span>
      </li>
    ))}
  </ul>
);
const TABS: Record<Tab, { label: string; title: string; detail: string; body: ReactNode }> = {
  hoy: {
    label: "Hoy",
    title: "Lucía entrena hoy a las 17:45",
    detail: "Rítmica mini con Nerea, hasta las 18:45.",
    body: rows([
      ["Hoy, martes", "17:45"],
      ["Jueves", "17:45"],
      ["Martes que viene", "17:45"],
    ]),
  },
  asistencia: {
    label: "Asistencia",
    title: "Ha venido a 7 de las últimas 8",
    detail: "La lista se la pasa su entrenadora.",
    body: rows([
      ["Jueves 17", "Vino"],
      ["Martes 15", "Vino"],
      ["Jueves 10", "Avisó"],
      ["Martes 8", "Vino"],
    ]),
  },
  nivel: {
    label: "Nivel",
    title: "Le falta la rondada para subir",
    detail: "Cuando suba, su diploma sale aquí.",
    body: <LevelPiece />,
  },
  cuotas: {
    label: "Cuotas",
    title: "Está todo pagado. Gracias.",
    detail: "Se paga al club, como siempre.",
    body: rows([
      ["Diciembre", "Pagada"],
      ["Noviembre", "Pagada"],
      ["Octubre", "Pagada"],
    ]),
  },
};

/** What a family sees of its gymnast, to look around in it. */
export function FamilyPhone() {
  const [tab, setTab] = useState<Tab>("hoy");
  const { title, detail, body } = TABS[tab];
  return (
    <div className="mx-auto w-full max-w-[430px]">
      <Segmented<Tab>
        label="Qué mira la familia"
        options={(Object.keys(TABS) as Tab[]).map((value) => ({ value, label: TABS[value].label }))}
        value={tab}
        onChange={setTab}
        className="mb-3 max-w-full"
      />
      <div className="overflow-clip rounded-[38px] border-[8px] border-[#161a3a] bg-club-bg">
        <div style={groupVars(MINI)} className="relative isolate overflow-clip bg-group p-5 text-club-paper">
          <Cloth look={MINI} />
          {/* It stays while its words change: that is what gets read aloud. */}
          <div aria-live="polite" className="relative">
            <div key={tab} className="club-turn flex min-h-[150px] items-center gap-4">
              <span className="shrink-0 rounded-[18px] bg-club-paper p-2.5">
                <Leotard look={MINI} name="Lucía Vega" className="w-14" />
              </span>
              <div>
                <p className="font-club-display text-[26px] font-bold leading-[1.05]">{title}</p>
                <p className="mt-2 leading-snug">{detail}</p>
              </div>
            </div>
          </div>
        </div>
        <div key={`${tab}-body`} className="club-turn min-h-[236px] px-5 py-3">
          {body}
        </div>
      </div>
    </div>
  );
}
