"use client";

import { ChalkTally } from "@/components/mat/ChalkTally";
import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import { AppHead, PhoneFrame, PhoneTabbar } from "./devices";

export function FloorCount(): JSX.Element {
  const { state } = useStory();
  const count = state.present.length;
  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-end gap-x-[18px] text-left sm:block sm:text-right">
      <p
        className="font-display text-[clamp(6rem,13vw,12.5rem)] font-black leading-[0.9] tabular text-white [font-stretch:64%]"
        aria-live="polite"
      >
        {count}
        <small className="text-[0.32em] text-mat-lane">/7</small>
      </p>
      <ChalkTally
        count={count}
        max={7}
        className="mt-2 h-[clamp(72px,9vw,124px)] sm:ml-auto text-white drop-shadow-[0_1px_0_rgba(11,20,48,0.35)]"
        label={`${count} de 7 presentes`}
      />
      <p className="col-span-2 mt-[18px] text-[0.9375rem] sm:ml-auto sm:max-w-[15rem] font-semibold leading-relaxed text-white/90">
        Pasa lista en el móvil. Cada gimnasta presente es un palote en el tapiz.
      </p>
    </div>
  );
}

export function RollCallPhone(): JSX.Element {
  const { state, dispatch } = useStory();
  return (
    <PhoneFrame className="mx-auto sm:rotate-[2.5deg]">
      <div
        aria-hidden="true"
        className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-mat-night"
      />
      <AppHead
        title="Base 3 GAF"
        right={
          <span className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
            17:30
          </span>
        }
        sub="Hoy · Pista 1 · Suelo · ejemplo con datos ficticios"
      />
      <ul aria-label="Pasar lista" className="bg-white">
        {state.roster.map((name, index) => {
          const selected = state.present.includes(index);
          return (
            <li key={name} className="border-b border-chalk-line">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => dispatch({ type: "toggle_present", index })}
                className="flex min-h-[46px] w-full items-center justify-between gap-2.5 px-[14px] text-left text-[0.9375rem] font-semibold transition-colors hover:bg-mat-wash focus-visible:ring-mat"
              >
                <span className="truncate">{name}</span>
                <span
                  className={cn(
                    "inline-flex h-[30px] min-w-[5.6rem] items-center justify-center rounded-sm border-2 px-2 text-xs font-extrabold uppercase tracking-[0.08em]",
                    selected
                      ? "border-mat bg-mat text-white"
                      : "border-ramp-400 text-ramp-600"
                  )}
                >
                  {selected ? "Presente" : "Marcar"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <PhoneTabbar items={["Hoy", "Lista", "Clases", "Más"]} active="Lista" />
    </PhoneFrame>
  );
}
