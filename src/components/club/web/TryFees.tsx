"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { BASE1, BASE3, MINI } from "./pieces";

const OWED = [
  { who: "Pilar Vidal", girls: "Alma y Noa", owes: 90, look: BASE3 },
  { who: "Marcos Rey", girls: "Aitana", owes: 38, look: BASE1 },
  { who: "Nuria Sanz", girls: "Claudia", owes: 45, look: MINI },
];

/** Who owes what, to write down a payment and see how much is left. */
export function TryFees() {
  const [paid, setPaid] = useState<readonly string[]>([]);
  const left = OWED.filter(({ who }) => !paid.includes(who)).reduce((sum, { owes }) => sum + owes, 0);
  return (
    <div className="club rounded-[28px] p-5 shadow-[0_0_0_1px_var(--club-line)] sm:p-7">
      <p role="status" className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-lg font-semibold">{left ? "Falta por pagar" : "No debe nadie"}</span>
        <b className="font-club-display text-[52px] font-extrabold tabular-nums leading-none tracking-[-0.03em]">
          {left} €
        </b>
      </p>
      <ul className="mt-4">
        {OWED.map(({ who, girls, owes, look }) => {
          const done = paid.includes(who);
          return (
            <li key={who} className="flex min-h-[74px] items-center gap-3 border-t border-club-line">
              <Leotard look={look} className="w-9" />
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block font-semibold">{who}</b>
                <span className="text-[15px] text-club-soft">{girls}</span>
              </span>
              <b
                className={cn(
                  "font-club-display text-lg font-bold",
                  done ? "text-club-soft line-through" : "text-club-due"
                )}
              >
                {owes} €
              </b>
              <ClubButton
                tone="soft"
                className="min-w-[112px] px-3"
                onClick={() => setPaid((all) => (done ? all.filter((one) => one !== who) : [...all, who]))}
              >
                {done ? "Deshacer" : "Ha pagado"}
                <span className="sr-only">{done ? `, el pago de ${who}` : `, ${who}`}</span>
              </ClubButton>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
