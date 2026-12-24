import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { Leotard } from "../../Leotard";
import { webLook } from "../looks";
import { BASE1, BASE3, MINI } from "../pieces";

/** A piece of the app that gets done while somebody scrolls. `step` goes from 0 to the steps of its scene. */
export interface PieceProps {
  step: number;
}

export const card = "rounded-[24px] bg-club-paper p-4 text-club-paper-ink shadow-[0_18px_44px_-22px_#0b0d2070] sm:p-5";
export const soft = "text-[15px] text-[#5a5f80]";
export const eases =
  "transition-[opacity,transform,background-color] duration-300 ease-out motion-reduce:transition-none";

export const Tick = () => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="h-4 w-4 fill-none stroke-current"
    strokeWidth={3}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** One thing in place of another, in the same spot: nothing around it moves. */
function Swap({ done, before, after }: { done: boolean; before: ReactNode; after: ReactNode }) {
  return (
    <span className="grid">
      {[before, after].map((content, index) => (
        <span
          key={index}
          className={cn("[grid-area:1/1]", eases, Boolean(index) !== done && "translate-y-1.5 opacity-0")}
        >
          {content}
        </span>
      ))}
    </span>
  );
}

const LIST_LOOK = webLook("mandarina", "sun");
const LIST = ["Abril", "Blanca", "Irene", "Lucía", "Noa", "Julia"];
/** Who gets tapped, in order. */
const AWAY = ["Irene", "Julia"];

export function ListScene({ step }: PieceProps) {
  const away = AWAY.slice(0, step);
  const saved = step > AWAY.length;
  return (
    <div className={card}>
      <div className="grid grid-cols-6 gap-1">
        {LIST.map((name) => {
          const missing = away.includes(name);
          return (
            <span key={name} className="relative grid justify-items-center gap-1 text-[15px] font-semibold">
              <Leotard look={LIST_LOOK} name={name} empty={missing} className="w-9 sm:w-11" />
              <span className={cn(missing && "text-[#5a5f80] line-through")}>{name}</span>
              {missing ? <span aria-hidden="true" className="club-tap" /> : null}
            </span>
          );
        })}
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <span>
          <b>{LIST.length - away.length}</b> vienen
          {away.length ? ` y ${away.length} ${away.length > 1 ? "faltan" : "falta"}` : ""}
        </span>
        <span
          className={cn(
            "relative inline-flex min-h-11 items-center gap-2 rounded-[14px] px-4 font-semibold text-white",
            eases,
            saved ? "bg-[#08754a]" : "bg-[#161a3a]"
          )}
        >
          {saved ? <Tick /> : null}
          {saved ? "Lista guardada" : "Guardar lista"}
          {saved ? <span aria-hidden="true" className="club-tap" /> : null}
        </span>
      </div>
    </div>
  );
}

interface Fee {
  who: string;
  girls: string;
  owes: number;
  look: LeotardLook;
}

/** Two families that owe; the last one is the first one that pays. */
function Fees({ step, fees, money }: PieceProps & { fees: readonly Fee[]; money: (amount: number) => string }) {
  const paid = (index: number) => step >= fees.length - index;
  const owed = fees.reduce((sum, fee, index) => sum + (paid(index) ? 0 : fee.owes), 0);
  return (
    <div className={card}>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">Falta por pagar</span>
        <b className="font-club-display text-[32px] font-extrabold leading-none tabular-nums">{money(owed)}</b>
      </p>
      <div className="mt-2">
        {fees.map(({ who, girls, owes, look }, index) => (
          <div key={who} className="flex min-h-[54px] items-center gap-3 border-t border-[#e2e2ed]">
            <Leotard look={look} className="w-8" />
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block font-semibold">{who}</b>
              <span className={soft}>{girls}</span>
            </span>
            <span className="text-right leading-tight">
              <Swap
                done={paid(index)}
                before={
                  <>
                    <b className="block font-club-display text-lg font-bold text-[#b3260f]">{money(owes)}</b>
                    <span className={soft}>Desde el 5 de diciembre</span>
                  </>
                }
                after={
                  <span className="flex min-h-11 items-center justify-end gap-1.5 font-semibold text-[#08754a]">
                    <Tick />
                    Pagada
                  </span>
                }
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const EUROS: readonly Fee[] = [
  { who: "Pilar Vidal", girls: "Alma y Noa", owes: 90, look: BASE3 },
  { who: "Marcos Rey", girls: "Aitana", owes: 38, look: BASE1 },
];
export const FeesScene = ({ step }: PieceProps) => <Fees step={step} fees={EUROS} money={(amount) => `${amount} €`} />;

const PESOS: readonly Fee[] = [
  { who: "Familia López", girls: "Renata y Sofía", owes: 1200, look: BASE3 },
  { who: "Familia Ramírez", girls: "Ximena", owes: 850, look: BASE1 },
];
export const PesosScene = ({ step }: PieceProps) => (
  <Fees step={step} fees={PESOS} money={(amount) => `$${amount.toLocaleString("en-US")}`} />
);

const PASTED = [
  ["Aina Bosch", "Mini", MINI],
  ["Gina Salvat", "Base 3", BASE3],
  ["Carlota Riera", "Mini", MINI],
  ["Iris Camps", "Base 3", BASE3],
] as const;

/** The rows of a spreadsheet, that become gymnasts with their leotard one by one. */
export function ExcelScene({ step }: PieceProps) {
  return (
    <div className={cn(card, "overflow-clip !p-0")}>
      {PASTED.map(([name, group, look], index) => {
        const inside = index < step;
        return (
          <div
            key={name}
            className={cn(
              "grid min-h-[40px] grid-cols-[34px_minmax(0,1.3fr)_minmax(0,1fr)_52px] items-stretch border-t border-[#d5d5e2] first:border-0",
              eases,
              inside ? "bg-transparent" : "bg-[#f1f1f7]",
              // Three are enough on a phone, and leave her more room.
              index === 3 && "max-sm:hidden"
            )}
          >
            <span className="grid place-items-center border-r border-[#d5d5e2] text-sm text-[#5a5f80]">
              {index + 1}
            </span>
            <span className={cn("flex items-center border-r border-[#d5d5e2] px-3", inside && "font-semibold")}>
              {name}
            </span>
            <span className="flex items-center px-3 text-[#5a5f80]">{group}</span>
            <span className={cn("grid place-items-center", eases, !inside && "-translate-x-6 scale-50 opacity-0")}>
              <Leotard look={look} className="w-7" />
            </span>
          </div>
        );
      })}
    </div>
  );
}

const ELEMENTS = ["Rueda lateral", "Vertical", "Puente", "Rondada"];

export function LevelScene({ step }: PieceProps) {
  const passed = step > ELEMENTS.length;
  return (
    <div className={cn(card, "relative overflow-clip")}>
      <p className="font-semibold">Lucía Vega, nivel 1</p>
      <div className="mt-2 grid grid-cols-2 gap-x-4">
        {ELEMENTS.map((element, index) => {
          const done = index < step;
          return (
            <span key={element} className="flex min-h-[42px] items-center gap-2.5 border-t border-[#e2e2ed]">
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-white",
                  eases,
                  done ? "bg-[#08754a]" : "bg-[#e4e4ef]"
                )}
              >
                {done ? <Tick /> : null}
              </span>
              <span className={done ? "font-semibold" : "text-[#5a5f80]"}>{element}</span>
            </span>
          );
        })}
      </div>
      <p
        className={cn(
          "absolute inset-0 flex items-center justify-center gap-6 bg-[#08754a] text-white",
          "transition-transform duration-500 [transition-timing-function:cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none",
          !passed && "invisible translate-y-full"
        )}
      >
        <span>
          <b className="block max-w-[4.2em] font-club-display text-[30px] font-extrabold leading-none">
            Pasa al nivel 2
          </b>
          <span className="mt-1.5 block text-lg leading-tight">Con su diploma</span>
        </span>
        <span className="grid w-[132px] -rotate-6 justify-items-center gap-0.5 rounded-lg bg-club-paper px-3 py-2.5 text-center text-club-paper-ink shadow-[0_0_0_4px_#b8f36b]">
          <span className="text-sm">Diploma</span>
          <Leotard look={BASE3} className="w-7" />
          <b className="font-club-display text-base leading-tight">Lucía Vega</b>
          <span className="text-sm leading-none">Nivel 1</span>
        </span>
      </p>
    </div>
  );
}
