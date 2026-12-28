"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";
import type { BusinessWeekView, WeekTask } from "@/modules/business-week/domain/view";
import { monthOf } from "@/modules/group-season/domain/words-of-days";

import { ClubIcon } from "../ClubIcon";

interface ClubPulseProps {
  health: BusinessWeekView["health"];
  others: readonly WeekTask[];
  onOpen: (task: WeekTask) => void;
}

/** Closed until she wants it: how the club is, and what can wait. */
export function ClubPulse({ health, others, onOpen }: ClubPulseProps) {
  const box = useRef<HTMLDetailsElement>(null);
  const { gymnasts, fill, change, owed, months } = health;
  const facts = [
    [String(gymnasts), gymnasts === 1 ? "gimnasta" : "gimnastas"],
    ...(fill === null ? [] : [[`${fill} %`, "de las plazas"]]),
    [`${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}`, "en un mes"],
    [owed, "fuera de plazo"],
  ];
  return (
    <details ref={box} className="group mt-4 rounded-[22px] bg-club-fill px-4 py-2 sm:px-6">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="text-xl font-bold">Cómo va el club</h2>
        <ClubIcon name="siguiente" className="group-open:rotate-180" />
      </summary>
      <div className="grid gap-8 pb-4 pt-3">
        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
          {facts.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-[15px] text-club-soft">{label}</dt>
              <dd className="font-club-display text-[32px] font-bold leading-none tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {months.length > 2 ? <Moves months={months} /> : null}
        {others.length ? (
          <div>
            <h3 className="text-xl font-bold">Puede esperar</h3>
            <ul className="mt-1.5">
              {others.map((one) => (
                <li key={one.id} className="border-t border-club-line first:border-t-0">
                  <button
                    type="button"
                    className="min-h-12 w-full py-2 text-left font-semibold underline underline-offset-4"
                    onClick={() => {
                      if (box.current) box.current.open = false;
                      onOpen(one);
                    }}
                  >
                    {one.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}

/** Who came and who left each month: the last six on a phone, the year on a desktop. */
function Moves({ months }: { months: BusinessWeekView["health"]["months"] }) {
  const most = Math.max(3, ...months.flatMap(({ joined, left }) => [joined, left]));
  const bar = (n: number) => ({ height: `${(n / most) * 60}px` });
  const said = months.map(({ month, joined, left }) => `${monthOf(`${month}-01`)}: ${joined} altas y ${left} bajas`).join(". ");
  return (
    <div>
      <div role="img" aria-label={`Altas y bajas de cada mes. ${said}.`} className="flex max-w-[680px] gap-1.5 text-[15px] font-semibold tabular-nums">
        {months.map(({ month, joined, left }, n) => (
          <div key={month} className={cn("min-w-0 flex-1 text-center", months.length - n > 6 && "max-sm:hidden")}>
            <div className="flex h-[84px] flex-col justify-end">
              {joined ? joined : null}
              <span style={bar(joined)} className="mx-auto block w-full max-w-[34px] rounded-[5px] bg-club-go" />
            </div>
            <div className="py-1 font-medium text-club-soft">{monthOf(`${month}-01`).slice(0, 3)}</div>
            <div className="h-[84px]">
              <span style={bar(left)} className="mx-auto block w-full max-w-[34px] rounded-[5px] bg-club-due" />
              {left ? left : null}
            </div>
          </div>
        ))}
      </div>
      <p className="flex gap-5 text-[15px]">
        <span className="before:mr-2 before:inline-block before:h-3 before:w-3 before:rounded-[4px] before:bg-club-go">Altas</span>
        <span className="before:mr-2 before:inline-block before:h-3 before:w-3 before:rounded-[4px] before:bg-club-due">Bajas</span>
      </p>
    </div>
  );
}
